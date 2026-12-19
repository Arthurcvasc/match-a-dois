"use client";
import type { Credencial } from "./protocolo";
import type { Papel } from "@/lib/rodada";
import type { Status } from "@/lib/servidor/tipos";

export class ErroApiCliente extends Error {
  constructor(
    public status: number,
    public codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export type EstadoServidor = {
  id: string;
  papel: Papel;
  status: Status;
  rodada: number;
  N: number;
  catalogoVersao: number;
  validadeHoras: number;
  criadaEm: number;
  expiraEm: number;
  cfg: string;
  ap2: string | null;
  enviados: { A1: boolean; B1: boolean; B2: boolean; A2: boolean };
  vistos: { p1: boolean; p2: boolean };
  proxima: string | null;
  anterior: string | null;
  iniciadaPor: Papel | null;
};

async function chamar<T>(metodo: string, caminho: string, token?: string, corpo?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${caminho}`, {
      method: metodo,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(corpo !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
  } catch {
    throw new ErroApiCliente(0, "rede", "Sem conexão. Tentando de novo…");
  }
  const dados = (await r.json().catch(() => ({}))) as { erro?: string; mensagem?: string };
  if (!r.ok) throw new ErroApiCliente(r.status, dados.erro ?? "erro", dados.mensagem ?? "Algo deu errado");
  return dados as T;
}

const s = (c: Pick<Credencial, "id">) => `/sessao/${c.id}`;

export const api = {
  criar: (corpo: unknown) =>
    chamar<{ id: string; tokenP1: string; tokenP2: string; expiraEm: number }>("POST", "/sessao", undefined, corpo),
  estado: (c: Credencial) => chamar<EstadoServidor>("GET", s(c), c.token),
  troca: (c: Credencial) =>
    chamar<{ A1?: string | null; B1?: string | null; B2?: string | null; A2?: string | null }>(
      "GET",
      `${s(c)}/troca`,
      c.token,
    ),
  entrar: (c: Credencial, corpo: { ap2: string }) => chamar("POST", `${s(c)}/entrar`, c.token, corpo),
  a1: (c: Credencial, corpo: { A1: string }) => chamar("POST", `${s(c)}/a1`, c.token, corpo),
  b: (c: Credencial, corpo: { B1?: string; B2?: string }) => chamar("POST", `${s(c)}/b`, c.token, corpo),
  a2: (c: Credencial, corpo: { A2: string }) => chamar("POST", `${s(c)}/a2`, c.token, corpo),
  visto: (c: Credencial) => chamar("POST", `${s(c)}/visto`, c.token, {}),
  novaRodada: (c: Credencial) => chamar<{ id: string; rodada: number }>("POST", `${s(c)}/nova-rodada`, c.token, {}),
  apagar: (c: Credencial) => chamar("DELETE", s(c), c.token),
};
