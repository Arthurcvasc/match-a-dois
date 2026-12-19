/**
 * Lado do cliente: monta tudo o que sai do aparelho e interpreta o que chega.
 * Nada aqui fala com a rede; a UI e os testes plugam o transporte.
 */
import { b64uParaBytes, bytesAleatorios, bytesParaB64u } from "@/lib/base64";
import {
  abrir,
  chaveEnvelope,
  desempacotarJson,
  desempacotarPontos,
  empacotarJson,
  empacotarPontos,
  selar,
  TAM_CHAVE,
} from "@/lib/envelope";
import {
  p1CalcularA2,
  p1Iniciar,
  p1Intersecao,
  p2CalcularB2,
  p2Iniciar,
  p2Intersecao,
  type EstadoPSI,
} from "@/lib/psi";
import {
  elementosDasRespostas,
  percentualInteresse,
  tamanhoN,
  type Apelidos,
  type ConfigRodada,
  type Papel,
  type Respostas,
} from "@/lib/rodada";
import { MAX_APELIDO, TAM_APELIDO, TAM_CFG } from "@/lib/tamanhos";
import { CATALOGO_VERSAO } from "@/data/catalogo";

export type Credencial = { id: string; papel: Papel; token: string; chave: string };
export type CfgClaro = { v: 1; apelidos: Apelidos; config: ConfigRodada };

/** O que cada aparelho guarda (cifrado) entre enviar e ver o resultado. */
export type EstadoLocal = {
  psi: EstadoPSI;
  meuPercentual: number | null;
  B2?: string[];
};

export function novaChaveMestra(): string {
  return bytesParaB64u(bytesAleatorios(TAM_CHAVE));
}

export function chaveDe(cred: Pick<Credencial, "chave">) {
  return chaveEnvelope(b64uParaBytes(cred.chave));
}

export function limparApelido(s: string): string {
  return s.replace(/\s+/g, " ").trim().slice(0, MAX_APELIDO);
}

// ---- Convite: tudo depois do # fica só no navegador ----

export function fragmentoConvite(id: string, tokenP2: string, chave: string): string {
  return `${id}.${tokenP2}.${chave}`;
}

export function lerFragmentoConvite(hash: string): Omit<Credencial, "papel"> | null {
  const m = hash.replace(/^#/, "").match(/^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/);
  return m ? { id: m[1], token: m[2], chave: m[3] } : null;
}

// ---- Criação e entrada ----

export async function montarCriacao(chaveMestra: string, cfg: CfgClaro) {
  const k = await chaveEnvelope(b64uParaBytes(chaveMestra));
  const N = tamanhoN(cfg.config);
  const blob = await selar(k, "cfg", "-", N, empacotarJson(cfg, TAM_CFG));
  return { cfg: blob, N, validadeHoras: cfg.config.validadeHoras, catalogoVersao: CATALOGO_VERSAO };
}

export async function abrirCfg(k: CryptoKey, blob: string): Promise<CfgClaro> {
  return desempacotarJson<CfgClaro>(await abrir(k, "cfg", "-", 0, blob));
}

export async function montarEntrada(k: CryptoKey, apelido: string) {
  return { ap2: await selar(k, "ap2", "-", 0, empacotarJson({ apelido: limparApelido(apelido) }, TAM_APELIDO)) };
}

export async function abrirApelido(k: CryptoKey, blob: string): Promise<string> {
  return limparApelido(desempacotarJson<{ apelido: string }>(await abrir(k, "ap2", "-", 0, blob)).apelido);
}

// ---- Envio das respostas ----

export async function montarEnvio(
  k: CryptoKey,
  papel: Papel,
  rodadaId: string,
  config: ConfigRodada,
  respostas: Respostas,
): Promise<{ estado: EstadoLocal; corpo: { A1: string } | { B1: string } }> {
  const N = tamanhoN(config);
  const elementos = elementosDasRespostas(rodadaId, papel, respostas, config);
  const meuPercentual = config.transparencia ? percentualInteresse(respostas, config) : null;
  if (papel === "p1") {
    const { estado, A1 } = p1Iniciar(elementos, N);
    const A1blob = await selar(k, "A1", rodadaId, N, empacotarPontos(A1, meuPercentual));
    return { estado: { psi: estado, meuPercentual }, corpo: { A1: A1blob } };
  }
  const { estado, B1 } = p2Iniciar(elementos, N);
  const B1blob = await selar(k, "B1", rodadaId, N, empacotarPontos(B1, meuPercentual));
  return { estado: { psi: estado, meuPercentual }, corpo: { B1: B1blob } };
}

/** P2, assim que A1 existe: B2 = A1·b na mesma ordem. */
export async function montarB2(k: CryptoKey, rodadaId: string, estado: EstadoLocal, A1blob: string) {
  const N = estado.psi.N;
  const { pontos: A1 } = desempacotarPontos(await abrir(k, "A1", rodadaId, N, A1blob), N, true);
  const B2 = p2CalcularB2(estado.psi, A1);
  return { B2, corpo: { B2: await selar(k, "B2", rodadaId, N, empacotarPontos(B2)) } };
}

/** P1: calcula A2 (para enviar ANTES de ver) e a própria interseção. */
export async function montarA2(k: CryptoKey, rodadaId: string, estado: EstadoLocal, B1blob: string, B2blob: string) {
  const N = estado.psi.N;
  const b1 = desempacotarPontos(await abrir(k, "B1", rodadaId, N, B1blob), N, true);
  const { pontos: B2 } = desempacotarPontos(await abrir(k, "B2", rodadaId, N, B2blob), N, false);
  const A2 = p1CalcularA2(estado.psi, b1.pontos);
  return {
    corpo: { A2: await selar(k, "A2", rodadaId, N, empacotarPontos(A2)) },
    intersecao: p1Intersecao(estado.psi, A2, B2),
    percentualOutro: b1.percentual,
  };
}

/** P2: com A2 em mãos, calcula a interseção. */
export async function finalizarP2(k: CryptoKey, rodadaId: string, estado: EstadoLocal, A2blob: string, A1blob: string) {
  const N = estado.psi.N;
  if (!estado.B2) throw new Error("estado local sem B2");
  const { pontos: A2 } = desempacotarPontos(await abrir(k, "A2", rodadaId, N, A2blob), N, false);
  const a1 = desempacotarPontos(await abrir(k, "A1", rodadaId, N, A1blob), N, true);
  return { intersecao: p2Intersecao(estado.psi, A2, estado.B2), percentualOutro: a1.percentual };
}
