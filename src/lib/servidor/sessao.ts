/**
 * Regras do servidor. Ele só guarda e repassa blobs cifrados de tamanho fixo,
 * impõe a ordem do protocolo e a escrita única, e apaga tudo com TTL.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Armazenamento } from "./armazenamento";
import { CATALOGO_VERSAO } from "@/data/catalogo";
import { VALIDADES, type Papel, type Validade } from "@/lib/rodada";
import { nValido, tamanhoBlob, type TipoMensagem } from "@/lib/tamanhos";

export class ErroApi extends Error {
  constructor(
    public status: number,
    public codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

import type { Status } from "./tipos";
export type { Status };

export type Meta = {
  v: 1;
  catalogoVersao: number;
  N: number;
  rodada: number;
  validadeHoras: Validade;
  criadaEm: number;
  expiraEm: number;
  cfg: string;
  anterior: string | null;
  iniciadaPor: Papel | null;
};

export const MAX_RODADAS = 20;
/** Depois que os dois abrem o resultado, os pontos somem em até 15 min. */
export const LIMPEZA_SEG = 15 * 60;

const ID_RE = /^[A-Za-z0-9_-]{22}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const k = (id: string, sufixo: string) => `s:${id}:${sufixo}`;
const ARRAYS = ["A1", "B1", "B2", "A2"] as const;
type ArrayTipo = (typeof ARRAYS)[number];

function b64u(bytes: Buffer) {
  return bytes.toString("base64url");
}
export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
function iguais(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function idValido(id: string) {
  return ID_RE.test(id);
}

function ttlRestante(meta: Meta) {
  return Math.max(1, Math.ceil((meta.expiraEm - Date.now()) / 1000));
}

function validarBlob(tipo: TipoMensagem, N: number, blob: unknown): string {
  if (typeof blob !== "string" || blob.length !== tamanhoBlob(tipo, N) || !/^[A-Za-z0-9_-]+$/.test(blob)) {
    throw new ErroApi(400, "blob_invalido", `${tipo} com tamanho ou formato inválido`);
  }
  return blob;
}

async function lerMeta(db: Armazenamento, id: string): Promise<Meta> {
  if (!idValido(id)) throw new ErroApi(404, "nao_encontrada", "Sessão não encontrada");
  const bruto = await db.get(k(id, "meta"));
  if (!bruto) throw new ErroApi(404, "nao_encontrada", "Sessão não encontrada ou expirada");
  return JSON.parse(bruto) as Meta;
}

export async function criarSessao(
  db: Armazenamento,
  entrada: { cfg: string; N: number; validadeHoras: number; catalogoVersao: number },
) {
  if (entrada.catalogoVersao !== CATALOGO_VERSAO) throw new ErroApi(400, "catalogo", "Versão de catálogo desconhecida");
  if (!nValido(entrada.N)) throw new ErroApi(400, "n_invalido", "Tamanho de conjunto inválido");
  if (!(VALIDADES as readonly number[]).includes(entrada.validadeHoras)) {
    throw new ErroApi(400, "validade", "Validade inválida");
  }
  const cfg = validarBlob("cfg", entrada.N, entrada.cfg);
  const id = b64u(randomBytes(16));
  const tokenP1 = b64u(randomBytes(32));
  const tokenP2 = b64u(randomBytes(32));
  const agora = Date.now();
  const ttl = entrada.validadeHoras * 3600;
  const meta: Meta = {
    v: 1,
    catalogoVersao: entrada.catalogoVersao,
    N: entrada.N,
    rodada: 1,
    validadeHoras: entrada.validadeHoras as Validade,
    criadaEm: agora,
    expiraEm: agora + ttl * 1000,
    cfg,
    anterior: null,
    iniciadaPor: null,
  };
  if (!(await db.set(k(id, "meta"), JSON.stringify(meta), ttl, true))) {
    throw new ErroApi(500, "colisao", "Tente de novo");
  }
  await db.set(k(id, "tok:p1"), hashToken(tokenP1), ttl);
  await db.set(k(id, "tok:p2"), hashToken(tokenP2), ttl);
  return { id, tokenP1, tokenP2, expiraEm: meta.expiraEm };
}

export async function autenticar(db: Armazenamento, id: string, token: string | null) {
  const meta = await lerMeta(db, id);
  if (!token || !TOKEN_RE.test(token)) throw new ErroApi(401, "token", "Acesso negado");
  const [h1, h2] = await db.mget([k(id, "tok:p1"), k(id, "tok:p2")]);
  const h = hashToken(token);
  let papel: Papel | null = null;
  if (h1 && iguais(h, h1)) papel = "p1";
  else if (h2 && iguais(h, h2)) papel = "p2";
  if (!papel) throw new ErroApi(401, "token", "Acesso negado");
  return { papel, meta };
}

async function presentes(db: Armazenamento, id: string) {
  const r = await db.existem(ARRAYS.map((t) => k(id, t)));
  return Object.fromEntries(ARRAYS.map((t, i) => [t, r[i]])) as Record<ArrayTipo, boolean>;
}

export async function estado(db: Armazenamento, id: string, papel: Papel, meta: Meta) {
  const [ap2, fim, prox, vistoP1, vistoP2] = await db.mget([
    k(id, "ap2"),
    k(id, "fim"),
    k(id, "prox"),
    k(id, "visto:p1"),
    k(id, "visto:p2"),
  ]);
  const env = await presentes(db, id);
  let status: Status;
  if (fim) status = "concluida";
  else if (env.A1 && env.B1) status = "cruzando";
  else if (env.A1) status = "p1_enviou";
  else if (env.B1) status = "p2_enviou";
  else if (ap2) status = "respondendo";
  else status = "aguardando_p2";
  return {
    id,
    papel,
    status,
    rodada: meta.rodada,
    N: meta.N,
    catalogoVersao: meta.catalogoVersao,
    validadeHoras: meta.validadeHoras,
    criadaEm: meta.criadaEm,
    expiraEm: meta.expiraEm,
    cfg: meta.cfg,
    ap2,
    enviados: env,
    vistos: { p1: !!vistoP1, p2: !!vistoP2 },
    proxima: prox,
    anterior: meta.anterior,
    iniciadaPor: meta.iniciadaPor,
  };
}

/** Escrita única: repetir o mesmo conteúdo é aceito (retry); conteúdo diferente é recusado. */
async function gravarUmaVez(db: Armazenamento, id: string, sufixo: string, valor: string, meta: Meta) {
  if (await db.set(k(id, sufixo), valor, ttlRestante(meta), true)) return;
  const atual = await db.get(k(id, sufixo));
  if (atual !== valor) throw new ErroApi(409, "travado", "Respostas desta rodada já foram enviadas e estão travadas");
}

function exigir(papel: Papel, esperado: Papel) {
  if (papel !== esperado) throw new ErroApi(403, "papel", "Esta etapa não é sua");
}

async function semProxima(db: Armazenamento, id: string) {
  if (await db.get(k(id, "prox"))) throw new ErroApi(409, "rodada_encerrada", "Esta rodada foi substituída por uma nova");
}

export async function entrar(db: Armazenamento, id: string, papel: Papel, meta: Meta, corpo: { ap2: string }) {
  exigir(papel, "p2");
  await gravarUmaVez(db, id, "ap2", validarBlob("ap2", meta.N, corpo.ap2), meta);
}

export async function enviarA1(db: Armazenamento, id: string, papel: Papel, meta: Meta, corpo: { A1: string }) {
  exigir(papel, "p1");
  await semProxima(db, id);
  await gravarUmaVez(db, id, "A1", validarBlob("A1", meta.N, corpo.A1), meta);
}

export async function enviarB(
  db: Armazenamento,
  id: string,
  papel: Papel,
  meta: Meta,
  corpo: { B1?: string; B2?: string },
) {
  exigir(papel, "p2");
  await semProxima(db, id);
  if (!(await db.get(k(id, "ap2")))) throw new ErroApi(409, "ordem", "Confirme seu apelido antes");
  if (!corpo.B1 && !corpo.B2) throw new ErroApi(400, "vazio", "Nada para enviar");
  if (corpo.B1) await gravarUmaVez(db, id, "B1", validarBlob("B1", meta.N, corpo.B1), meta);
  if (corpo.B2) {
    const env = await presentes(db, id);
    if (!env.B1) throw new ErroApi(409, "ordem", "B1 precisa vir antes de B2");
    if (!env.A1) throw new ErroApi(409, "ordem", "Ainda sem A1");
    await gravarUmaVez(db, id, "B2", validarBlob("B2", meta.N, corpo.B2), meta);
  }
}

export async function enviarA2(db: Armazenamento, id: string, papel: Papel, meta: Meta, corpo: { A2: string }) {
  exigir(papel, "p1");
  await semProxima(db, id);
  const env = await presentes(db, id);
  if (!env.A1 || !env.B1 || !env.B2) throw new ErroApi(409, "ordem", "Ainda faltam mensagens do outro lado");
  await gravarUmaVez(db, id, "A2", validarBlob("A2", meta.N, corpo.A2), meta);
  await db.set(k(id, "fim"), "1", ttlRestante(meta));
}

/** Cada lado recebe só o que precisa: P1 → B1, B2 (e o próprio A2); P2 → A1, A2 (e o próprio B2). */
export async function troca(db: Armazenamento, id: string, papel: Papel) {
  if (papel === "p1") {
    const [B1, B2, A2] = await db.mget([k(id, "B1"), k(id, "B2"), k(id, "A2")]);
    return { B1, B2, A2 };
  }
  const [A1, A2, B2] = await db.mget([k(id, "A1"), k(id, "A2"), k(id, "B2")]);
  return { A1, A2, B2 };
}

export async function marcarVisto(db: Armazenamento, id: string, papel: Papel, meta: Meta) {
  if (!(await db.get(k(id, "fim")))) throw new ErroApi(409, "ordem", "Resultado ainda não existe");
  await db.set(k(id, `visto:${papel}`), "1", ttlRestante(meta));
  const [v1, v2] = await db.mget([k(id, "visto:p1"), k(id, "visto:p2")]);
  if (v1 && v2) await db.expire(ARRAYS.map((t) => k(id, t)), LIMPEZA_SEG);
}

export async function novaRodada(db: Armazenamento, id: string, papel: Papel, meta: Meta) {
  if (meta.rodada >= MAX_RODADAS) throw new ErroApi(409, "limite", "Limite de rodadas atingido");
  const novoId = b64u(randomBytes(16));
  const ttl = meta.validadeHoras * 3600;
  // Reserva o ponteiro primeiro: duas pessoas clicando juntas geram uma rodada só.
  if (!(await db.set(k(id, "prox"), novoId, ttlRestante(meta), true))) {
    return { id: (await db.get(k(id, "prox")))!, rodada: meta.rodada + 1 };
  }
  const agora = Date.now();
  const nova: Meta = {
    ...meta,
    rodada: meta.rodada + 1,
    criadaEm: agora,
    expiraEm: agora + ttl * 1000,
    anterior: id,
    iniciadaPor: papel,
  };
  const [t1, t2, ap2] = await db.mget([k(id, "tok:p1"), k(id, "tok:p2"), k(id, "ap2")]);
  await db.set(k(novoId, "meta"), JSON.stringify(nova), ttl, true);
  await db.set(k(novoId, "tok:p1"), t1!, ttl);
  await db.set(k(novoId, "tok:p2"), t2!, ttl);
  if (ap2) await db.set(k(novoId, "ap2"), ap2, ttl);
  // A rodada antiga não vale mais: os pontos dela somem já.
  await db.del(ARRAYS.map((t) => k(id, t)));
  return { id: novoId, rodada: nova.rodada };
}

function chavesDaRodada(id: string) {
  return ["meta", "tok:p1", "tok:p2", "ap2", "fim", "prox", "visto:p1", "visto:p2", ...ARRAYS].map((s) => k(id, s));
}

/** Apaga a rodada e todas as rodadas ligadas a ela (anteriores e seguintes). */
export async function apagar(db: Armazenamento, id: string, meta: Meta) {
  const ids = new Set<string>([id]);
  let ant = meta.anterior;
  while (ant && !ids.has(ant)) {
    ids.add(ant);
    const m = await db.get(k(ant, "meta"));
    ant = m ? (JSON.parse(m) as Meta).anterior : null;
  }
  let prox = await db.get(k(id, "prox"));
  while (prox && !ids.has(prox)) {
    ids.add(prox);
    prox = await db.get(k(prox, "prox"));
  }
  await db.del([...ids].flatMap(chavesDaRodada));
}
