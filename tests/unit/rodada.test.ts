import { describe, expect, it } from "vitest";
import { p1CalcularA2, p1Iniciar, p1Intersecao, p2CalcularB2, p2Iniciar, p2Intersecao } from "@/lib/psi";
import {
  configPadrao,
  elementosDasRespostas,
  montarResultado,
  percentualInteresse,
  slotsDaRodada,
  tamanhoN,
  type ConfigRodada,
  type Respostas,
} from "@/lib/rodada";
import { CATALOGO } from "@/data/catalogo";

const SID = "rodadaTeste";
const apelidos = { p1: "Alex", p2: "Sam" };

function cruzar(r1: Respostas, r2: Respostas, config: ConfigRodada = configPadrao()) {
  const N = tamanhoN(config);
  const p1 = p1Iniciar(elementosDasRespostas(SID, "p1", r1, config), N);
  const p2 = p2Iniciar(elementosDasRespostas(SID, "p2", r2, config), N);
  const B2 = p2CalcularB2(p2.estado, p1.A1);
  const A2 = p1CalcularA2(p1.estado, p2.B1);
  const i1 = p1Intersecao(p1.estado, A2, B2);
  const i2 = p2Intersecao(p2.estado, A2, B2);
  return {
    r1: montarResultado(i1, SID, config, apelidos),
    r2: montarResultado(i2, SID, config, apelidos),
  };
}

function entradas(r: ReturnType<typeof montarResultado>) {
  return (["querem", "combinam", "conversar"] as const).flatMap((f) =>
    r.faixas[f].flatMap((g) => g.entradas.map((e) => ({ faixa: f, id: e.itemId, dir: e.direcao, papeis: e.papeis }))),
  );
}

describe("itens direcionais", () => {
  it('"P1 faz massagem" + "P2 recebe massagem" = match', () => {
    const { r1, r2 } = cruzar({ "massagem:fazer": 3 }, { "massagem:receber": 3 });
    expect(entradas(r1)).toEqual([
      {
        faixa: "querem",
        id: "massagem",
        dir: "p1>p2",
        papeis: [
          { quem: "Alex", acao: "Fazer" },
          { quem: "Sam", acao: "Receber" },
        ],
      },
    ]);
    expect(r2).toEqual(r1);
  });

  it('"P1 faz" + "P2 faz" = sem match', () => {
    const { r1, r2 } = cruzar({ "massagem:fazer": 3 }, { "massagem:fazer": 3 });
    expect(r1.total).toBe(0);
    expect(r2.total).toBe(0);
  });

  it('"P1 recebe" + "P2 faz" = match na direção p2>p1', () => {
    const { r1 } = cruzar({ "venda_olhos:receber": 2 }, { "venda_olhos:fazer": 2 });
    expect(entradas(r1).map((e) => [e.id, e.dir, e.faixa])).toEqual([["venda_olhos", "p2>p1", "combinam"]]);
  });
});

describe("camadas", () => {
  const casos: [number, number, string | null][] = [
    [3, 3, "querem"],
    [3, 2, "combinam"],
    [2, 2, "combinam"],
    [2, 1, "conversar"],
    [1, 3, "conversar"],
    [1, 1, "conversar"],
    [3, 0, null],
    [0, 0, null],
  ];
  for (const [a, b, esperado] of casos) {
    it(`(${a},${b}) → ${esperado ?? "não aparece"}`, () => {
      const r1: Respostas = a ? { banho_juntos: a as 1 | 2 | 3 } : {};
      const r2: Respostas = b ? { banho_juntos: b as 1 | 2 | 3 } : {};
      const { r1: res1, r2: res2 } = cruzar(r1, r2);
      const e = entradas(res1);
      if (esperado === null) expect(e).toEqual([]);
      else expect(e.map((x) => x.faixa)).toEqual([esperado]);
      expect(res2).toEqual(res1);
    });
  }

  it("cenário misto: os dois veem o mesmo resultado, agrupado e ordenado", () => {
    const r1: Respostas = { chuveiro: 3, banho_juntos: 2, espelho: 1, "oral:fazer": 3, anal: 3, oleo_gel: 0 };
    const r2: Respostas = { chuveiro: 3, banho_juntos: 3, espelho: 2, "oral:receber": 2, oleo_gel: 3 };
    const { r1: a, r2: b } = cruzar(r1, r2);
    expect(a).toEqual(b);
    expect(a.total).toBe(4);
    expect(a.faixas.querem.flatMap((g) => g.entradas.map((e) => e.itemId))).toEqual(["chuveiro"]);
    expect(a.faixas.combinam.map((g) => g.categoria.id)).toEqual(["clima", "novidades"]);
  });
});

describe("rodada", () => {
  it("N = 3 × slots, com direcionais valendo 2 slots", () => {
    const c = configPadrao();
    const itens = CATALOGO.filter((i) => i.categoria !== "outras");
    const slots = itens.reduce((n, i) => n + (i.tipo === "d" ? 2 : 1), 0);
    expect(slotsDaRodada(c)).toHaveLength(slots);
    expect(tamanhoN(c)).toBe(3 * slots);
  });

  it('"Outras pessoas" vem desligada por padrão', () => {
    expect(configPadrao().categorias).not.toContain("outras");
  });

  it("intensidade máxima filtra o catálogo", () => {
    const leve = { ...configPadrao(), intensidadeMax: 1 as const };
    expect(slotsDaRodada(leve).every((s) => s.item.nivel === 1)).toBe(true);
  });

  it("itens personalizados entram para os dois", () => {
    const c = { ...configPadrao(), personalizados: [{ rotulo: "Algo nosso", tipo: "d" as const, nivel: 1 as const }] };
    const { r1 } = cruzar({ "c1:fazer": 2 }, { "c1:receber": 3 }, c);
    expect(entradas(r1)[0]).toMatchObject({ id: "c1", dir: "p1>p2", faixa: "combinam" });
  });

  it("percentual de interesse considera ≥ Talvez", () => {
    const c = { ...configPadrao(), categorias: ["lugares" as const], intensidadeMax: 3 as const };
    const n = slotsDaRodada(c).length;
    expect(percentualInteresse({ chuveiro: 1, espelho: 0 }, c)).toBe(Math.round(100 / n));
  });
});
