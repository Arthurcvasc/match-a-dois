"use client";
/**
 * Tudo o que fica no aparelho. Rascunho, estado do protocolo e resultado são
 * cifrados (AES-GCM) com chave derivada do token da sessão.
 */
import { b64uParaBytes, bytesAleatorios, bytesParaB64u } from "@/lib/base64";
import type { Credencial } from "./protocolo";

const PREFIXO = "mad:";
const CRED = "mad:cred";
const PIN = "mad:pin";
const DESBLOQUEIO = "mad:desbloqueado";
const enc = new TextEncoder();
const dec = new TextDecoder();

export type CredLocal = Credencial & { convite?: string };

function ls(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function lerCred(): CredLocal | null {
  const v = ls()?.getItem(CRED);
  if (!v) return null;
  try {
    return JSON.parse(v) as CredLocal;
  } catch {
    return null;
  }
}

export function salvarCred(c: CredLocal) {
  ls()?.setItem(CRED, JSON.stringify(c));
}

/** Apaga todos os dados do app neste aparelho. */
export function apagarTudoLocal() {
  const s = ls();
  if (!s) return;
  for (const k of Object.keys(s)) if (k.startsWith(PREFIXO)) s.removeItem(k);
  try {
    sessionStorage.removeItem(DESBLOQUEIO);
  } catch {}
}

const cacheChaves = new Map<string, Promise<CryptoKey>>();
function chaveLocal(token: string) {
  let p = cacheChaves.get(token);
  if (!p) {
    p = (async () => {
      const base = await crypto.subtle.importKey("raw", b64uParaBytes(token), "HKDF", false, ["deriveKey"]);
      return crypto.subtle.deriveKey(
        { name: "HKDF", hash: "SHA-256", salt: enc.encode("MATCH-A-DOIS-v1"), info: enc.encode("local") },
        base,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
    })();
    cacheChaves.set(token, p);
  }
  return p;
}

export type NomeLocal = "rasc" | "psi" | "res" | "aviso";
const nomeChave = (nome: NomeLocal, rodadaId: string) => `${PREFIXO}${nome}:${rodadaId}`;

export async function guardar(cred: Credencial, nome: NomeLocal, rodadaId: string, valor: unknown) {
  const chave = nomeChave(nome, rodadaId);
  const iv = bytesAleatorios(12);
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(chave) },
    await chaveLocal(cred.token),
    enc.encode(JSON.stringify(valor)),
  );
  ls()?.setItem(chave, `${bytesParaB64u(iv)}.${bytesParaB64u(new Uint8Array(ct))}`);
}

export async function ler<T>(cred: Credencial, nome: NomeLocal, rodadaId: string): Promise<T | null> {
  const chave = nomeChave(nome, rodadaId);
  const v = ls()?.getItem(chave);
  if (!v) return null;
  try {
    const [iv, ct] = v.split(".");
    const claro = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64uParaBytes(iv), additionalData: enc.encode(chave) },
      await chaveLocal(cred.token),
      b64uParaBytes(ct),
    );
    return JSON.parse(dec.decode(claro)) as T;
  } catch {
    return null;
  }
}

export function remover(nome: NomeLocal, rodadaId: string) {
  ls()?.removeItem(nomeChave(nome, rodadaId));
}

/** Remove rascunho/estado/resultado de rodadas que não são a atual. */
export function limparRodadasAntigas(rodadaAtual: string) {
  const s = ls();
  if (!s) return;
  for (const k of Object.keys(s)) {
    const m = k.match(/^mad:(rasc|psi|res|aviso):(.+)$/);
    if (m && m[2] !== rodadaAtual) s.removeItem(k);
  }
}

// ---- PIN local opcional ----

type PinGuardado = { sal: string; hash: string; iter: number };
const ITER = 210_000;

async function derivarPin(pin: string, sal: Uint8Array, iter: number) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: sal as BufferSource, iterations: iter },
    base,
    256,
  );
  return bytesParaB64u(new Uint8Array(bits));
}

export function temPin(): boolean {
  return !!ls()?.getItem(PIN);
}

export async function definirPin(pin: string) {
  const sal = bytesAleatorios(16);
  const g: PinGuardado = { sal: bytesParaB64u(sal), hash: await derivarPin(pin, sal, ITER), iter: ITER };
  ls()?.setItem(PIN, JSON.stringify(g));
  marcarDesbloqueado();
}

export async function conferirPin(pin: string): Promise<boolean> {
  const v = ls()?.getItem(PIN);
  if (!v) return true;
  const g = JSON.parse(v) as PinGuardado;
  return (await derivarPin(pin, b64uParaBytes(g.sal), g.iter)) === g.hash;
}

export function removerPin() {
  ls()?.removeItem(PIN);
}

export function estaDesbloqueado(): boolean {
  try {
    return sessionStorage.getItem(DESBLOQUEIO) === "1";
  } catch {
    return false;
  }
}

export function marcarDesbloqueado() {
  try {
    sessionStorage.setItem(DESBLOQUEIO, "1");
  } catch {}
}
