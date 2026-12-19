/**
 * Utilitários das rotas. Regra de ouro: nenhuma rota registra corpo, token ou IP em log.
 */
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { armazenamento, ArmazenamentoIndisponivel, type Armazenamento } from "./armazenamento";
import { autenticar, ErroApi } from "./sessao";

const SEM_CACHE = { "Cache-Control": "no-store, max-age=0" };
const MAX_CORPO = 32 * 1024;

export function json(dados: unknown, status = 200) {
  return NextResponse.json(dados, { status, headers: SEM_CACHE });
}

export async function lidar(fn: (db: Armazenamento) => Promise<Response>): Promise<Response> {
  try {
    return await fn(armazenamento());
  } catch (e) {
    if (e instanceof ErroApi) return json({ erro: e.codigo, mensagem: e.message }, e.status);
    if (e instanceof ArmazenamentoIndisponivel) {
      return json({ erro: "indisponivel", mensagem: "Serviço temporariamente indisponível" }, 503);
    }
    if (e instanceof z.ZodError) return json({ erro: "entrada", mensagem: "Dados inválidos" }, 400);
    // Só o tipo do erro: nada de payload, token ou IP.
    console.error("erro interno:", e instanceof Error ? e.name : typeof e);
    return json({ erro: "interno", mensagem: "Erro interno" }, 500);
  }
}

export function tokenDe(req: Request): string | null {
  const h = req.headers.get("authorization");
  const m = h?.match(/^Bearer ([A-Za-z0-9_-]{1,64})$/);
  return m ? m[1] : null;
}

function ipHash(req: Request): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  // Hash curto, só para o contador de 60 s. Nunca gravamos o IP.
  return createHash("sha256").update("mad-rl|" + ip).digest("base64url").slice(0, 16);
}

export type Classe = "criar" | "ler" | "escrever";
const LIMITES: Record<Classe, { ip: number; sessao: number }> = {
  criar: { ip: 10, sessao: 0 },
  ler: { ip: 120, sessao: 120 },
  escrever: { ip: 40, sessao: 60 },
};

export async function limitar(db: Armazenamento, req: Request, classe: Classe, id?: string) {
  const janela = Math.floor(Date.now() / 60000);
  const lim = LIMITES[classe];
  const nIp = await db.incr(`rl:i:${ipHash(req)}:${classe}:${janela}`, 61);
  if (nIp > lim.ip) throw new ErroApi(429, "limite", "Muitas tentativas. Espere um minuto.");
  if (id && lim.sessao) {
    const nS = await db.incr(`rl:s:${id}:${classe}:${janela}`, 61);
    if (nS > lim.sessao) throw new ErroApi(429, "limite", "Muitas tentativas. Espere um minuto.");
  }
}

export async function lerCorpo<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  const tipo = req.headers.get("content-type") ?? "";
  if (!tipo.startsWith("application/json")) throw new ErroApi(415, "tipo", "Envie JSON");
  const texto = await req.text();
  if (texto.length > MAX_CORPO) throw new ErroApi(413, "grande", "Corpo grande demais");
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new ErroApi(400, "json", "JSON inválido");
  }
  return schema.parse(bruto);
}

/** Autentica e aplica rate limit por IP e por sessão. */
export async function sessaoAutenticada(db: Armazenamento, req: Request, id: string, classe: Classe) {
  await limitar(db, req, classe, id);
  return autenticar(db, id, tokenDe(req));
}

const blob = z.string().regex(/^[A-Za-z0-9_-]+$/).max(MAX_CORPO);
export const esquemas = {
  criar: z
    .object({
      cfg: blob,
      N: z.number().int().positive(),
      validadeHoras: z.union([z.literal(24), z.literal(72), z.literal(168)]),
      catalogoVersao: z.number().int().positive(),
    })
    .strict(),
  entrar: z.object({ ap2: blob }).strict(),
  a1: z.object({ A1: blob }).strict(),
  b: z.object({ B1: blob.optional(), B2: blob.optional() }).strict(),
  a2: z.object({ A2: blob }).strict(),
  vazio: z.object({}).strict(),
};
