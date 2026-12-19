import { describe, expect, it } from "vitest";
import { ristretto255 } from "@noble/curves/ed25519.js";
import {
  codificarPonto,
  decodificarLista,
  decodificarPonto,
  elemento,
  embaralhar,
  hashParaCurva,
  p1CalcularA2,
  p1Iniciar,
  p1Intersecao,
  p2CalcularB2,
  p2Iniciar,
  p2Intersecao,
  prepararConjunto,
} from "@/lib/psi";
import { bytesParaB64u } from "@/lib/base64";

/** Roda as 3 mensagens do protocolo e devolve o que cada lado aprendeu. */
function rodarPSI(S1: string[], S2: string[], N: number) {
  const p1 = p1Iniciar(S1, N);
  const p2 = p2Iniciar(S2, N);
  const B2 = p2CalcularB2(p2.estado, p1.A1);
  const A2 = p1CalcularA2(p1.estado, p2.B1);
  return {
    p1: p1Intersecao(p1.estado, A2, B2).sort(),
    p2: p2Intersecao(p2.estado, A2, B2).sort(),
    mensagens: { A1: p1.A1, B1: p2.B1, B2, A2 },
  };
}

describe("PSI (ECDH ristretto255)", () => {
  it("os dois lados calculam exatamente a interseção esperada", () => {
    const sid = "sessaoTeste";
    const comuns = ["banho_juntos", "chuveiro", "rapidinha"].map((i) => elemento(sid, 1, i, "s"));
    const so1 = ["espelho", "luz_acesa"].map((i) => elemento(sid, 1, i, "s"));
    const so2 = ["manha_cedo", "oleo_gel", "temperatura"].map((i) => elemento(sid, 1, i, "s"));
    const N = 20;
    const r = rodarPSI([...comuns, ...so1], [...so2, ...comuns], N);
    expect(r.p1).toEqual([...comuns].sort());
    expect(r.p2).toEqual([...comuns].sort());
  });

  it("interseção vazia quando não há nada em comum", () => {
    const r = rodarPSI([elemento("x", 1, "a", "s")], [elemento("x", 1, "b", "s")], 6);
    expect(r.p1).toEqual([]);
    expect(r.p2).toEqual([]);
  });

  it("sessionId diferente nunca coincide (sem reaproveitamento entre rodadas)", () => {
    const r = rodarPSI([elemento("rodada1", 1, "a", "s")], [elemento("rodada2", 1, "a", "s")], 3);
    expect(r.p1).toEqual([]);
  });

  it("padding: arrays sempre com tamanho N, com 0, poucas ou todas as respostas", () => {
    const N = 30;
    const todos = Array.from({ length: N }, (_, i) => elemento("s", 1, `item${i}`, "s"));
    for (const S of [[], todos.slice(0, 3), todos]) {
      const r = rodarPSI(S, todos.slice(0, 5), N);
      for (const m of Object.values(r.mensagens)) expect(m).toHaveLength(N);
    }
    expect(() => prepararConjunto([...todos, "extra"], N)).toThrow();
  });

  it("dummies e pontos reais são indistinguíveis no formato (32 bytes base64url)", () => {
    const { A1 } = p1Iniciar([elemento("s", 1, "a", "s")], 10);
    for (const p of A1) {
      expect(p).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(() => decodificarPonto(p)).not.toThrow();
    }
    expect(new Set(A1).size).toBe(10);
  });

  it("embaralhar preserva os elementos e muda a ordem", () => {
    const base = Array.from({ length: 50 }, (_, i) => i);
    const e = embaralhar(base);
    expect([...e].sort((a, b) => a - b)).toEqual(base);
    expect(e).not.toEqual(base);
  });
});

describe("validação de pontos", () => {
  it("rejeita o ponto identidade", () => {
    const zero = bytesParaB64u(ristretto255.Point.ZERO.toBytes());
    expect(() => decodificarPonto(zero)).toThrow(/identidade/);
  });

  it("rejeita bytes que não são um ponto ristretto válido", () => {
    const invalido = bytesParaB64u(new Uint8Array(32).fill(0xff));
    expect(() => decodificarPonto(invalido)).toThrow();
  });

  it("rejeita tamanho errado e base64 malformado", () => {
    const valido = codificarPonto(hashParaCurva("x"));
    expect(() => decodificarPonto(valido.slice(0, 40))).toThrow();
    expect(() => decodificarPonto(valido + "AAAA")).toThrow();
    expect(() => decodificarPonto("não é base64!")).toThrow();
  });

  it("rejeita lista com tamanho diferente de N", () => {
    const { A1 } = p1Iniciar([], 4);
    expect(() => decodificarLista(A1, 5)).toThrow();
    expect(() => decodificarLista(A1, 4)).not.toThrow();
  });

  it("P1 recusa B1 adulterado com identidade", () => {
    const p1 = p1Iniciar([elemento("s", 1, "a", "s")], 3);
    const zero = bytesParaB64u(ristretto255.Point.ZERO.toBytes());
    expect(() => p1CalcularA2(p1.estado, [zero, zero, zero])).toThrow();
  });
});
