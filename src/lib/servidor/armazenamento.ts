/**
 * Armazenamento efêmero. Produção: Upstash Redis (REST). Desenvolvimento e testes:
 * memória do processo. Toda chave tem TTL.
 */
import { Redis } from "@upstash/redis";

export interface Armazenamento {
  get(chave: string): Promise<string | null>;
  mget(chaves: string[]): Promise<(string | null)[]>;
  /** Grava com TTL. Com `nx`, só grava se não existir e devolve false caso já exista. */
  set(chave: string, valor: string, ttlSeg: number, nx?: boolean): Promise<boolean>;
  existem(chaves: string[]): Promise<boolean[]>;
  del(chaves: string[]): Promise<void>;
  expire(chaves: string[], ttlSeg: number): Promise<void>;
  /** Incrementa um contador e define o TTL na primeira vez. */
  incr(chave: string, ttlSeg: number): Promise<number>;
}

class Memoria implements Armazenamento {
  private dados = new Map<string, { v: string; exp: number }>();

  private vivo(chave: string) {
    const e = this.dados.get(chave);
    if (!e) return null;
    if (Date.now() >= e.exp) {
      this.dados.delete(chave);
      return null;
    }
    return e;
  }
  async get(chave: string) {
    return this.vivo(chave)?.v ?? null;
  }
  async mget(chaves: string[]) {
    return chaves.map((c) => this.vivo(c)?.v ?? null);
  }
  async set(chave: string, valor: string, ttlSeg: number, nx = false) {
    if (nx && this.vivo(chave)) return false;
    this.dados.set(chave, { v: valor, exp: Date.now() + ttlSeg * 1000 });
    return true;
  }
  async existem(chaves: string[]) {
    return chaves.map((c) => this.vivo(c) !== null);
  }
  async del(chaves: string[]) {
    for (const c of chaves) this.dados.delete(c);
  }
  async expire(chaves: string[], ttlSeg: number) {
    for (const c of chaves) {
      const e = this.vivo(c);
      if (e) e.exp = Math.min(e.exp, Date.now() + ttlSeg * 1000);
    }
  }
  async incr(chave: string, ttlSeg: number) {
    const e = this.vivo(chave);
    const n = (e ? Number(e.v) : 0) + 1;
    this.dados.set(chave, { v: String(n), exp: e?.exp ?? Date.now() + ttlSeg * 1000 });
    return n;
  }
  /** Só para testes: tudo o que o servidor guardou. */
  despejar(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k] of this.dados) {
      const e = this.vivo(k);
      if (e) out[k] = e.v;
    }
    return out;
  }
  chaves(): string[] {
    return Object.keys(this.despejar());
  }
}

class Upstash implements Armazenamento {
  constructor(private r: Redis) {}
  async get(chave: string) {
    return (await this.r.get<string>(chave)) ?? null;
  }
  async mget(chaves: string[]) {
    if (!chaves.length) return [];
    return (await this.r.mget<(string | null)[]>(...chaves)).map((v) => v ?? null);
  }
  async set(chave: string, valor: string, ttlSeg: number, nx = false) {
    const r = nx
      ? await this.r.set(chave, valor, { ex: ttlSeg, nx: true })
      : await this.r.set(chave, valor, { ex: ttlSeg });
    return r === "OK";
  }
  async existem(chaves: string[]) {
    if (!chaves.length) return [];
    const p = this.r.pipeline();
    for (const c of chaves) p.exists(c);
    const r = await p.exec<number[]>();
    return r.map((n) => n === 1);
  }
  async del(chaves: string[]) {
    if (chaves.length) await this.r.del(...chaves);
  }
  async expire(chaves: string[], ttlSeg: number) {
    if (!chaves.length) return;
    const p = this.r.pipeline();
    for (const c of chaves) p.expire(c, ttlSeg);
    await p.exec();
  }
  async incr(chave: string, ttlSeg: number) {
    const p = this.r.pipeline();
    p.incr(chave);
    p.expire(chave, ttlSeg, "NX");
    const [n] = await p.exec<[number, number]>();
    return n;
  }
}

export class ArmazenamentoIndisponivel extends Error {}

const g = globalThis as unknown as { __madDb?: Armazenamento };

export function criarMemoria() {
  return new Memoria();
}
export type ArmazenamentoMemoria = ReturnType<typeof criarMemoria>;

/**
 * Acha URL e token REST do Upstash. A integração da Vercel pode gravar as variáveis com um
 * prefixo escolhido na hora de conectar (ex.: STORAGE_KV_REST_API_URL), então aceitamos qualquer
 * par com o mesmo prefixo. Nunca usamos o token só de leitura.
 */
export function credenciaisRedis(env: Record<string, string | undefined> = process.env): { url: string; token: string } | null {
  const pares: [string, string][] = [
    ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
    ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
  ];
  for (const [u, t] of pares) {
    if (env[u] && env[t]) return { url: env[u]!, token: env[t]! };
  }
  // Prefixo livre: FOO_REST_API_URL + FOO_REST_API_TOKEN, ou FOO_REDIS_REST_URL + FOO_REDIS_REST_TOKEN.
  for (const chave of Object.keys(env).sort()) {
    let par: string | null = null;
    if (chave.endsWith("REST_API_URL")) par = chave.slice(0, -"REST_API_URL".length) + "REST_API_TOKEN";
    else if (chave.endsWith("REDIS_REST_URL")) par = chave.slice(0, -"REDIS_REST_URL".length) + "REDIS_REST_TOKEN";
    if (par && env[chave] && env[par]) return { url: env[chave]!, token: env[par]! };
  }
  return null;
}

export function armazenamento(): Armazenamento {
  if (g.__madDb) return g.__madDb;
  const cred = credenciaisRedis();
  if (cred) {
    const { url, token } = cred;
    g.__madDb = new Upstash(new Redis({ url, token, automaticDeserialization: false }));
  } else if (process.env.NODE_ENV !== "production" || process.env.MAD_ARMAZENAMENTO === "memoria") {
    g.__madDb = new Memoria();
  } else {
    // Diagnóstico de configuração: só NOMES de variáveis ligadas a banco, nunca valores.
    const nomes = Object.keys(process.env).filter(
      (k) => !/^(VERCEL|NEXT|NODE|AWS|LAMBDA|PATH|HOME|LANG|TZ|PWD)/.test(k) && /REDIS|KV|UPSTASH|STORAGE|REST|_URL$|_TOKEN$/i.test(k),
    );
    console.warn("redis ausente; variaveis de banco presentes:", nomes.length ? nomes.join(",") : "nenhuma");
    throw new ArmazenamentoIndisponivel("Redis não configurado");
  }
  return g.__madDb;
}
