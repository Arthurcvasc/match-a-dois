/**
 * Regras da rodada: catálogo efetivo, slots, codificação das respostas em
 * elementos por camada e montagem do resultado a partir da interseção.
 */
import {
  CATALOGO,
  CATEGORIAS,
  CATEGORIA_PERSONALIZADOS,
  type Categoria,
  type CategoriaId,
  type Item,
  type Nivel,
  type Tipo,
} from "@/data/catalogo";
import { elemento, lerElemento, type Camada, type Direcao } from "./psi";

export type Papel = "p1" | "p2";
export type Resposta = 0 | 1 | 2 | 3;
export type Lado = "u" | "fazer" | "receber";

export const MAX_PERSONALIZADOS = 10;
export const MAX_ROTULO = 60;
export const VALIDADES = [24, 72, 168] as const;
export type Validade = (typeof VALIDADES)[number];

export type ItemPersonalizado = { rotulo: string; tipo: Tipo; nivel: Nivel };

export type ConfigRodada = {
  intensidadeMax: Nivel;
  categorias: CategoriaId[];
  personalizados: ItemPersonalizado[];
  transparencia: boolean;
  validadeHoras: Validade;
};

export function configPadrao(): ConfigRodada {
  return {
    intensidadeMax: 3,
    categorias: CATEGORIAS.filter((c) => c.ativaPorPadrao).map((c) => c.id),
    personalizados: [],
    transparencia: true,
    validadeHoras: 72,
  };
}

export function catalogoDaRodada(config: ConfigRodada): Item[] {
  const base = CATALOGO.filter(
    (i) => config.categorias.includes(i.categoria) && i.nivel <= config.intensidadeMax,
  );
  const extras: Item[] = config.personalizados
    .filter((p) => p.nivel <= config.intensidadeMax)
    .map((p, i) => ({
      id: `c${i + 1}`,
      categoria: "personalizados",
      nivel: p.nivel,
      tipo: p.tipo,
      rotulo: p.rotulo,
      ...(p.tipo === "d" ? { fazer: "Fazer", receber: "Receber" } : {}),
    }));
  return [...base, ...extras];
}

export function categoriasDaRodada(config: ConfigRodada): Categoria[] {
  const itens = catalogoDaRodada(config);
  const todas = [...CATEGORIAS, CATEGORIA_PERSONALIZADOS];
  return todas.filter((c) => itens.some((i) => i.categoria === c.id));
}

export type Slot = { chave: string; item: Item; lado: Lado };

export function chaveSlot(itemId: string, lado: Lado): string {
  return lado === "u" ? itemId : `${itemId}:${lado}`;
}

export function slotsDaRodada(config: ConfigRodada): Slot[] {
  const slots: Slot[] = [];
  for (const item of catalogoDaRodada(config)) {
    if (item.tipo === "s") slots.push({ chave: chaveSlot(item.id, "u"), item, lado: "u" });
    else {
      slots.push({ chave: chaveSlot(item.id, "fazer"), item, lado: "fazer" });
      slots.push({ chave: chaveSlot(item.id, "receber"), item, lado: "receber" });
    }
  }
  return slots;
}

/** N = 3 × total de slots da rodada (tamanho fixo de cada conjunto). */
export function tamanhoN(config: ConfigRodada): number {
  return 3 * slotsDaRodada(config).length;
}

/** Direção canônica em relação à sessão. */
export function direcaoDe(papel: Papel, lado: Lado): Direcao {
  if (lado === "u") return "s";
  const euFaco = lado === "fazer";
  if (papel === "p1") return euFaco ? "p1>p2" : "p2>p1";
  return euFaco ? "p2>p1" : "p1>p2";
}

export type Respostas = Record<string, Resposta>;

/** Para cada resposta de nível L ≥ 1, gera um elemento por camada de 1 até L. */
export function elementosDasRespostas(
  rodadaId: string,
  papel: Papel,
  respostas: Respostas,
  config: ConfigRodada,
): string[] {
  const out: string[] = [];
  for (const slot of slotsDaRodada(config)) {
    const L = respostas[slot.chave] ?? 0;
    for (let t = 1; t <= L; t++) {
      out.push(elemento(rodadaId, t as Camada, slot.item.id, direcaoDe(papel, slot.lado)));
    }
  }
  return out;
}

/** Percentual de respostas (slots) marcadas como ≥ "Talvez". */
export function percentualInteresse(respostas: Respostas, config: ConfigRodada): number {
  const slots = slotsDaRodada(config);
  if (slots.length === 0) return 0;
  const positivos = slots.filter((s) => (respostas[s.chave] ?? 0) >= 1).length;
  return Math.round((positivos / slots.length) * 100);
}

export type Faixa = "querem" | "combinam" | "conversar";
export const FAIXA_POR_CAMADA: Record<Camada, Faixa> = { 3: "querem", 2: "combinam", 1: "conversar" };
export const FAIXA_TITULO: Record<Faixa, string> = {
  querem: "Os dois querem muito",
  combinam: "Vocês combinam",
  conversar: "Vale conversar",
};

export type Apelidos = { p1: string; p2: string };

export type EntradaResultado = {
  itemId: string;
  direcao: Direcao;
  camada: Camada;
  rotulo: string;
  /** Para direcionais: quem faz e quem recebe, já com apelidos. */
  papeis?: { quem: string; acao: string }[];
  nivel: Nivel;
};

export type GrupoCategoria = { categoria: Categoria; entradas: EntradaResultado[] };
export type Resultado = {
  total: number;
  faixas: Record<Faixa, GrupoCategoria[]>;
};

/** Maior camada em comum por (itemId, direção). */
export function camadasEmComum(intersecao: readonly string[], rodadaId: string): Map<string, Camada> {
  const mapa = new Map<string, Camada>();
  for (const el of intersecao) {
    const e = lerElemento(el);
    if (e.sessionId !== rodadaId) continue;
    const k = `${e.itemId}|${e.direcao}`;
    const atual = mapa.get(k) ?? 0;
    if (e.camada > atual) mapa.set(k, e.camada);
  }
  return mapa;
}

export function montarResultado(
  intersecao: readonly string[],
  rodadaId: string,
  config: ConfigRodada,
  apelidos: Apelidos,
): Resultado {
  const itens = catalogoDaRodada(config);
  const porId = new Map(itens.map((i) => [i.id, i]));
  const ordemItem = new Map(itens.map((i, idx) => [i.id, idx]));
  const categorias = [...CATEGORIAS, CATEGORIA_PERSONALIZADOS];
  const camadas = camadasEmComum(intersecao, rodadaId);

  const entradas: EntradaResultado[] = [];
  for (const [k, camada] of camadas) {
    const [itemId, direcao] = k.split("|") as [string, Direcao];
    const item = porId.get(itemId);
    if (!item) continue;
    const entrada: EntradaResultado = { itemId, direcao, camada, rotulo: item.rotulo, nivel: item.nivel };
    if (direcao !== "s") {
      const [faz, recebe] = direcao === "p1>p2" ? [apelidos.p1, apelidos.p2] : [apelidos.p2, apelidos.p1];
      entrada.papeis = [
        { quem: faz, acao: item.fazer ?? "Fazer" },
        { quem: recebe, acao: item.receber ?? "Receber" },
      ];
    }
    entradas.push(entrada);
  }

  const faixas: Record<Faixa, GrupoCategoria[]> = { querem: [], combinam: [], conversar: [] };
  for (const faixa of ["querem", "combinam", "conversar"] as Faixa[]) {
    const daFaixa = entradas.filter((e) => FAIXA_POR_CAMADA[e.camada] === faixa);
    for (const categoria of categorias) {
      const doGrupo = daFaixa
        .filter((e) => porId.get(e.itemId)?.categoria === categoria.id)
        .sort(
          (a, b) =>
            a.nivel - b.nivel ||
            (ordemItem.get(a.itemId) ?? 0) - (ordemItem.get(b.itemId) ?? 0) ||
            a.direcao.localeCompare(b.direcao),
        );
      if (doGrupo.length) faixas[faixa].push({ categoria, entradas: doGrupo });
    }
  }
  return { total: entradas.length, faixas };
}

/** Texto simples para o botão "Copiar lista". */
export function resultadoComoTexto(r: Resultado): string {
  const linhas: string[] = [`Vocês têm ${r.total} ${r.total === 1 ? "coisa" : "coisas"} em comum.`];
  for (const faixa of ["querem", "combinam", "conversar"] as Faixa[]) {
    if (!r.faixas[faixa].length) continue;
    linhas.push("", FAIXA_TITULO[faixa].toUpperCase());
    for (const g of r.faixas[faixa]) {
      linhas.push(`${g.categoria.nome}:`);
      for (const e of g.entradas) {
        const extra = e.papeis ? ` (${e.papeis.map((p) => `${p.quem}: ${p.acao.toLowerCase()}`).join("; ")})` : "";
        linhas.push(`• ${e.rotulo}${extra}`);
      }
    }
  }
  return linhas.join("\n");
}
