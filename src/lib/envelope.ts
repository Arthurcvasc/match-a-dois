/**
 * Envelope cifrado entre os dois aparelhos (AES-256-GCM via WebCrypto).
 *
 * A chave mestra (32 bytes) nasce no aparelho da Pessoa 1 e só viaja no fragmento
 * `#` do link de convite, que o navegador nunca envia ao servidor. Para o servidor,
 * todas as mensagens são blobs opacos de tamanho fixo: ele não lê, não compara e
 * não consegue se passar por nenhum dos dois.
 *
 * Os dados autenticados (AAD) amarram cada blob ao seu tipo e à sua rodada, então
 * o servidor também não consegue trocar mensagens de lugar.
 */
import { b64uParaBytes, bytesAleatorios, bytesParaB64u } from "./base64";
import { TAM_IV, TAM_PONTO, tamanhoBlobBytes, tamanhoClaro, type TipoMensagem } from "./tamanhos";
import { codificarPonto, decodificarPonto } from "./psi";

const enc = new TextEncoder();
const dec = new TextDecoder();
export const TAM_CHAVE = 32;

export async function chaveEnvelope(chaveMestra: Uint8Array): Promise<CryptoKey> {
  if (chaveMestra.length !== TAM_CHAVE) throw new Error("chave do convite inválida");
  const base = await crypto.subtle.importKey("raw", chaveMestra as BufferSource, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: enc.encode("MATCH-A-DOIS-v1"), info: enc.encode("envelope") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function aad(tipo: TipoMensagem, rodadaId: string | null): Uint8Array {
  return enc.encode(`MAD1|${tipo}|${rodadaId ?? "-"}`);
}

/** cfg e ap2 valem para todas as rodadas do casal; as mensagens do PSI, só para a sua rodada. */
function rodadaDoAad(tipo: TipoMensagem, rodadaId: string): string | null {
  return tipo === "cfg" || tipo === "ap2" ? null : rodadaId;
}

export async function selar(
  k: CryptoKey,
  tipo: TipoMensagem,
  rodadaId: string,
  N: number,
  claro: Uint8Array,
): Promise<string> {
  if (claro.length !== tamanhoClaro(tipo, N)) throw new Error(`tamanho de ${tipo} incorreto`);
  const iv = bytesAleatorios(TAM_IV);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: aad(tipo, rodadaDoAad(tipo, rodadaId)) as BufferSource },
      k,
      claro as BufferSource,
    ),
  );
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return bytesParaB64u(out);
}

export async function abrir(
  k: CryptoKey,
  tipo: TipoMensagem,
  rodadaId: string,
  N: number,
  blob: string,
): Promise<Uint8Array> {
  const bytes = b64uParaBytes(blob);
  if (bytes.length !== tamanhoBlobBytes(tipo, N)) throw new Error(`blob ${tipo} com tamanho inválido`);
  try {
    const claro = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: bytes.slice(0, TAM_IV),
        additionalData: aad(tipo, rodadaDoAad(tipo, rodadaId)) as BufferSource,
      },
      k,
      bytes.slice(TAM_IV),
    );
    return new Uint8Array(claro);
  } catch {
    throw new Error(`mensagem ${tipo} adulterada ou de outra sessão`);
  }
}

// ---- Empacotamento ----

/** Pontos (base64url) concatenados em bytes; A1/B1 levam o percentual no último byte (255 = oculto). */
export function empacotarPontos(pontos: readonly string[], percentual?: number | null): Uint8Array {
  const extra = percentual === undefined ? 0 : 1;
  const out = new Uint8Array(pontos.length * TAM_PONTO + extra);
  pontos.forEach((p, i) => out.set(decodificarPonto(p).toBytes(), i * TAM_PONTO));
  if (extra) {
    const v = percentual == null ? 255 : Math.max(0, Math.min(100, Math.round(percentual)));
    out[out.length - 1] = v;
  }
  return out;
}

/** Valida cada ponto (formato, canônico, não identidade) ao desempacotar. */
export function desempacotarPontos(
  bytes: Uint8Array,
  N: number,
  comPercentual: boolean,
): { pontos: string[]; percentual: number | null } {
  const esperado = N * TAM_PONTO + (comPercentual ? 1 : 0);
  if (bytes.length !== esperado) throw new Error("quantidade de pontos inválida");
  const pontos: string[] = [];
  for (let i = 0; i < N; i++) {
    pontos.push(codificarPonto(decodificarPonto(bytesParaB64u(bytes.slice(i * TAM_PONTO, (i + 1) * TAM_PONTO)))));
  }
  let percentual: number | null = null;
  if (comPercentual) {
    const v = bytes[bytes.length - 1];
    percentual = v <= 100 ? v : null;
  }
  return { pontos, percentual };
}

/** JSON com prefixo de 2 bytes de comprimento, completado com zeros até `tamanho`. */
export function empacotarJson(valor: unknown, tamanho: number): Uint8Array {
  const json = enc.encode(JSON.stringify(valor));
  if (json.length + 2 > tamanho) throw new Error("conteúdo grande demais");
  const out = new Uint8Array(tamanho);
  out[0] = json.length >> 8;
  out[1] = json.length & 0xff;
  out.set(json, 2);
  return out;
}

export function desempacotarJson<T>(bytes: Uint8Array): T {
  const n = (bytes[0] << 8) | bytes[1];
  if (n + 2 > bytes.length) throw new Error("conteúdo corrompido");
  return JSON.parse(dec.decode(bytes.slice(2, 2 + n))) as T;
}
