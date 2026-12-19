/**
 * Private Set Intersection (PSI) por Diffie-Hellman sobre ristretto255.
 *
 * P1: A1 = shuffle(H(x)·a)                       -> servidor
 * P2: B1 = shuffle(H(y)·b), B2 = A1[i]·b (mesma ordem de A1) -> servidor
 * P1: A2 = B1[j]·a -> servidor; i ∈ ∩  ⇔  B2[i] ∈ set(A2)
 * P2: j ∈ ∩  ⇔  A2[j] ∈ set(B2)
 *
 * Os escalares a e b nunca saem do aparelho. O servidor só vê pontos cegados.
 */
import { ristretto255, ristretto255_hasher } from "@noble/curves/ed25519.js";
import { sha512 } from "@noble/hashes/sha2.js";
import { bytesToNumberLE } from "@noble/curves/utils.js";
import { b64uParaBytes, bytesAleatorios, bytesParaB64u } from "./base64";

export const DST = "MATCH-A-DOIS-v1";
export const TAMANHO_PONTO = 32;

type Ponto = InstanceType<typeof ristretto255.Point>;
const Point = ristretto255.Point;
const ORDEM = Point.Fn.ORDER;
const enc = new TextEncoder();

export type Direcao = "s" | "p1>p2" | "p2>p1";
export type Camada = 1 | 2 | 3;

/** `${sessionId}|t${camada}|${itemId}|${direcao}` */
export function elemento(sessionId: string, camada: Camada, itemId: string, direcao: Direcao): string {
  if (sessionId.includes("|") || itemId.includes("|")) throw new Error("separador proibido");
  return `${sessionId}|t${camada}|${itemId}|${direcao}`;
}

export function lerElemento(el: string): { sessionId: string; camada: Camada; itemId: string; direcao: Direcao } {
  const [sessionId, t, itemId, direcao] = el.split("|");
  const camada = Number(t.slice(1)) as Camada;
  return { sessionId, camada, itemId, direcao: direcao as Direcao };
}

/** P = hashToCurve(sha512(elemento)) com DST "MATCH-A-DOIS-v1". */
export function hashParaCurva(el: string): Ponto {
  return ristretto255_hasher.hashToCurve(sha512(enc.encode(el)), { DST });
}

/** Escalar uniforme em [1, ordem): 64 bytes aleatórios reduzidos mod ordem (viés desprezível). */
export function novoEscalar(): bigint {
  for (;;) {
    const s = bytesToNumberLE(bytesAleatorios(64)) % ORDEM;
    if (s !== 0n) return s;
  }
}

export function escalarParaTexto(s: bigint): string {
  return s.toString(16);
}

export function textoParaEscalar(t: string): bigint {
  if (!/^[0-9a-f]{1,64}$/.test(t)) throw new Error("escalar inválido");
  const s = BigInt("0x" + t);
  if (s <= 0n || s >= ORDEM) throw new Error("escalar fora do intervalo");
  return s;
}

/** Ponto dummy: indistinguível de um ponto real para quem não conhece o escalar. */
export function pontoAleatorio(): Ponto {
  return ristretto255_hasher.hashToCurve(bytesAleatorios(64), { DST: DST + "-dummy" });
}

export function codificarPonto(p: Ponto): string {
  return bytesParaB64u(p.toBytes());
}

/** Decodifica e valida: 32 bytes, codificação canônica ristretto, não identidade. */
export function decodificarPonto(s: string): Ponto {
  if (typeof s !== "string") throw new Error("ponto inválido");
  const bytes = b64uParaBytes(s);
  if (bytes.length !== TAMANHO_PONTO) throw new Error("ponto com tamanho inválido");
  let p: Ponto;
  try {
    p = Point.fromBytes(bytes);
  } catch {
    throw new Error("ponto inválido");
  }
  if (p.is0()) throw new Error("ponto identidade rejeitado");
  return p;
}

export function decodificarLista(lista: unknown, n: number): Ponto[] {
  if (!Array.isArray(lista) || lista.length !== n) throw new Error("lista de pontos com tamanho inválido");
  return lista.map((s) => decodificarPonto(s as string));
}

/** Fisher–Yates com crypto.getRandomValues e amostragem por rejeição (sem viés de módulo). */
export function embaralhar<T>(arr: readonly T[]): T[] {
  const a = arr.slice();
  const buf = new Uint32Array(1);
  for (let i = a.length - 1; i > 0; i--) {
    const limite = 0x100000000 - (0x100000000 % (i + 1));
    let r: number;
    do {
      crypto.getRandomValues(buf);
      r = buf[0];
    } while (r >= limite);
    const j = r % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Completa com dummies até N e embaralha. `null` marca dummy. */
export function prepararConjunto(elementos: readonly string[], N: number): (string | null)[] {
  const unicos = new Set(elementos);
  if (unicos.size !== elementos.length) throw new Error("elementos repetidos");
  if (elementos.length > N) throw new Error("mais elementos que N");
  const lista: (string | null)[] = [...elementos];
  while (lista.length < N) lista.push(null);
  return embaralhar(lista);
}

function cegarConjunto(ordem: readonly (string | null)[], k: bigint): string[] {
  return ordem.map((el) => codificarPonto((el === null ? pontoAleatorio() : hashParaCurva(el)).multiply(k)));
}

function multiplicarLista(lista: readonly string[], k: bigint, n: number): string[] {
  return decodificarLista(lista, n).map((p) => codificarPonto(p.multiply(k)));
}

/** Estado local de cada lado (fica só no aparelho, cifrado). */
export type EstadoPSI = {
  escalar: string;
  ordem: (string | null)[];
  N: number;
};

// ---- Pessoa 1 ----

export function p1Iniciar(elementos: readonly string[], N: number): { estado: EstadoPSI; A1: string[] } {
  const a = novoEscalar();
  const ordem = prepararConjunto(elementos, N);
  return { estado: { escalar: escalarParaTexto(a), ordem, N }, A1: cegarConjunto(ordem, a) };
}

/** A2 deve ser enviado ao servidor ANTES de exibir o resultado. */
export function p1CalcularA2(estado: EstadoPSI, B1: readonly string[]): string[] {
  return multiplicarLista(B1, textoParaEscalar(estado.escalar), estado.N);
}

/** Decodifica, valida e re-codifica: a comparação é sempre entre bytes canônicos. */
function canonica(lista: readonly string[], n: number): string[] {
  return decodificarLista(lista, n).map(codificarPonto);
}

export function p1Intersecao(estado: EstadoPSI, A2: readonly string[], B2: readonly string[]): string[] {
  const conjuntoA2 = new Set(canonica(A2, estado.N));
  const saida: string[] = [];
  canonica(B2, estado.N).forEach((p, i) => {
    const el = estado.ordem[i];
    if (el !== null && conjuntoA2.has(p)) saida.push(el);
  });
  return saida;
}

// ---- Pessoa 2 ----

export function p2Iniciar(elementos: readonly string[], N: number): { estado: EstadoPSI; B1: string[] } {
  const b = novoEscalar();
  const ordem = prepararConjunto(elementos, N);
  return { estado: { escalar: escalarParaTexto(b), ordem, N }, B1: cegarConjunto(ordem, b) };
}

/** B2[i] = A1[i]·b, na mesma ordem de A1. */
export function p2CalcularB2(estado: EstadoPSI, A1: readonly string[]): string[] {
  return multiplicarLista(A1, textoParaEscalar(estado.escalar), estado.N);
}

export function p2Intersecao(estado: EstadoPSI, A2: readonly string[], B2: readonly string[]): string[] {
  const conjuntoB2 = new Set(canonica(B2, estado.N));
  const saida: string[] = [];
  canonica(A2, estado.N).forEach((p, j) => {
    const el = estado.ordem[j];
    if (el !== null && conjuntoB2.has(p)) saida.push(el);
  });
  return saida;
}
