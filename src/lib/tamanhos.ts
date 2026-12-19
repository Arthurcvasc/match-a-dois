/**
 * Tamanhos fixos das mensagens cifradas. Usado pelo cliente (para montar) e pelo
 * servidor (para validar o tamanho exato do blob, já que ele não consegue abrir).
 */
import { CATALOGO } from "@/data/catalogo";
import { MAX_PERSONALIZADOS } from "./rodada";
import { tamanhoB64u } from "./base64";

export const TAM_IV = 12;
export const TAM_TAG = 16;
export const TAM_PONTO = 32;
export const TAM_CFG = 4096;
export const TAM_APELIDO = 128;
export const MAX_APELIDO = 24;

export type TipoMensagem = "cfg" | "ap2" | "A1" | "B1" | "B2" | "A2";

const SLOTS_CATALOGO_COMPLETO = CATALOGO.reduce((n, i) => n + (i.tipo === "d" ? 2 : 1), 0);
export const MAX_N = 3 * (SLOTS_CATALOGO_COMPLETO + 2 * MAX_PERSONALIZADOS);

export function nValido(N: unknown): N is number {
  return typeof N === "number" && Number.isInteger(N) && N >= 3 && N <= MAX_N && N % 3 === 0;
}

/** Bytes do texto claro de cada mensagem. A1/B1 levam 1 byte extra (percentual anti-trapaça). */
export function tamanhoClaro(tipo: TipoMensagem, N: number): number {
  switch (tipo) {
    case "cfg":
      return TAM_CFG;
    case "ap2":
      return TAM_APELIDO;
    case "A1":
    case "B1":
      return N * TAM_PONTO + 1;
    case "B2":
    case "A2":
      return N * TAM_PONTO;
  }
}

export function tamanhoBlobBytes(tipo: TipoMensagem, N: number): number {
  return TAM_IV + tamanhoClaro(tipo, N) + TAM_TAG;
}

/** Comprimento exato (em caracteres base64url) que o servidor aceita. */
export function tamanhoBlob(tipo: TipoMensagem, N: number): number {
  return tamanhoB64u(tamanhoBlobBytes(tipo, N));
}
