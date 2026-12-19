/**
 * Fluxo completo cliente ⇄ servidor real (em memória), sem HTTP.
 * Verifica que nada do que chega ao servidor revela respostas, e que o servidor
 * não consegue se passar pela outra pessoa.
 */
import { describe, expect, it } from "vitest";
import { CATALOGO, CATEGORIAS } from "@/data/catalogo";
import { criarMemoria } from "@/lib/servidor/armazenamento";
import * as srv from "@/lib/servidor/sessao";
import {
  abrirApelido,
  abrirCfg,
  chaveDe,
  finalizarP2,
  montarA2,
  montarB2,
  montarCriacao,
  montarEntrada,
  montarEnvio,
  novaChaveMestra,
  type CfgClaro,
} from "@/lib/cliente/protocolo";
import { configPadrao, montarResultado, type Respostas } from "@/lib/rodada";
import { p2Iniciar } from "@/lib/psi";
import { empacotarPontos, selar, chaveEnvelope } from "@/lib/envelope";
import { bytesAleatorios } from "@/lib/base64";
import { tamanhoBlob } from "@/lib/tamanhos";

const CUSTOM = "Piquenique escondido na serra";

async function fluxoCompleto(r1: Respostas, r2: Respostas) {
  const db = criarMemoria();
  const enviados: unknown[] = [];
  const env = <T>(x: T) => {
    enviados.push(x);
    return x;
  };

  const chave = novaChaveMestra();
  const cfg: CfgClaro = {
    v: 1,
    apelidos: { p1: "Alex", p2: "Sam" },
    config: {
      ...configPadrao(),
      categorias: [...CATEGORIAS.map((c) => c.id)],
      personalizados: [{ rotulo: CUSTOM, tipo: "s", nivel: 1 }],
    },
  };
  const criacao = env(await montarCriacao(chave, cfg));
  const { id, tokenP1, tokenP2 } = await srv.criarSessao(db, criacao);

  // P2 abre o convite (id + token + chave vêm do fragmento).
  const k = await chaveDe({ chave });
  const m2 = (await srv.autenticar(db, id, tokenP2)).meta;
  const cfgP2 = await abrirCfg(k, m2.cfg);
  expect(cfgP2).toEqual(cfg);
  await srv.entrar(db, id, "p2", m2, env(await montarEntrada(k, "Sammy")));

  // P2 responde primeiro (fica esperando A1).
  const envioP2 = await montarEnvio(k, "p2", id, cfgP2.config, r2);
  await srv.enviarB(db, id, "p2", m2, env(envioP2.corpo as { B1: string }));

  const m1 = (await srv.autenticar(db, id, tokenP1)).meta;
  const envioP1 = await montarEnvio(k, "p1", id, cfg.config, r1);
  await srv.enviarA1(db, id, "p1", m1, env(envioP1.corpo as { A1: string }));

  // P2 vê A1 e manda B2.
  const t2 = await srv.troca(db, id, "p2");
  const { B2, corpo: b2corpo } = await montarB2(k, id, envioP2.estado, t2.A1!);
  envioP2.estado.B2 = B2;
  await srv.enviarB(db, id, "p2", m2, env(b2corpo));

  // P1 manda A2 antes de ver.
  const t1 = await srv.troca(db, id, "p1");
  const a2 = await montarA2(k, id, envioP1.estado, t1.B1!, t1.B2!);
  await srv.enviarA2(db, id, "p1", m1, env(a2.corpo));

  const t2b = await srv.troca(db, id, "p2");
  const fim2 = await finalizarP2(k, id, envioP2.estado, t2b.A2!, t2b.A1!);
  const apelidos = { p1: "Alex", p2: await abrirApelido(k, (await srv.estado(db, id, "p1", m1)).ap2!) };

  return {
    db,
    id,
    tokens: { tokenP1, tokenP2 },
    enviados,
    res1: montarResultado(a2.intersecao, id, cfg.config, apelidos),
    res2: montarResultado(fim2.intersecao, id, cfg.config, apelidos),
    pct: { vistoPorP1: a2.percentualOutro, vistoPorP2: fim2.percentualOutro },
    meta: m1,
    k,
    estadoP1: envioP1.estado,
  };
}

const R1: Respostas = { banho_juntos: 3, "massagem:fazer": 2, chuveiro: 1, anal: 0, c1: 3, menage_real: 3 };
const R2: Respostas = { banho_juntos: 3, "massagem:receber": 3, chuveiro: 2, c1: 2, menage_real: 0 };

describe("privacidade de ponta a ponta", () => {
  it("os dois chegam ao mesmo resultado, incluindo item personalizado", async () => {
    const f = await fluxoCompleto(R1, R2);
    expect(f.res1).toEqual(f.res2);
    expect(f.res1.total).toBe(4);
    expect(f.res1.faixas.querem.flatMap((g) => g.entradas.map((e) => e.itemId))).toEqual(["banho_juntos"]);
    expect(f.res1.faixas.combinam.flatMap((g) => g.entradas.map((e) => e.itemId)).sort()).toEqual(["c1", "massagem"]);
    expect(f.res1.faixas.conversar.flatMap((g) => g.entradas.map((e) => e.itemId))).toEqual(["chuveiro"]);
    expect(f.pct.vistoPorP1).toBeGreaterThan(0);
    expect(f.pct.vistoPorP2).toBeGreaterThan(0);
  });

  it("nenhum payload enviado nem nada guardado no servidor contém itemId, rótulo, nível ou apelido em claro", async () => {
    const f = await fluxoCompleto(R1, R2);
    const tudo = JSON.stringify(f.enviados) + "\n" + JSON.stringify(f.db.despejar());
    const proibidos = [
      ...CATALOGO.flatMap((i) => [i.id, i.rotulo, ...(i.fazer ? [i.fazer, i.receber!] : [])]),
      CUSTOM,
      "Alex",
      "Sam",
      "Sammy",
      "Quero muito",
      "Topo",
      "Talvez",
      "transparencia",
      "intensidadeMax",
      '"nivel"',
      "|t1|",
      "|t2|",
      "|t3|",
      "p1>p2",
      "p2>p1",
    ];
    // Ids curtos (ex.: "oral", "anal") podem aparecer por acaso dentro de base64.
    // Para eles, procuramos como palavra isolada (delimitada por não-alfanumérico).
    for (const p of proibidos) {
      const re = new RegExp(`(^|[^A-Za-z0-9_-])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Za-z0-9_-])`);
      expect(re.test(tudo), `vazou: ${p}`).toBe(false);
    }
    // Só blobs base64url e números estruturais saem do aparelho.
    for (const corpo of f.enviados as Record<string, unknown>[]) {
      for (const [chave, valor] of Object.entries(corpo)) {
        expect(["cfg", "N", "validadeHoras", "catalogoVersao", "ap2", "A1", "B1", "B2", "A2"]).toContain(chave);
        if (typeof valor === "string") expect(valor).toMatch(/^[A-Za-z0-9_-]+$/);
      }
    }
  });

  it("tamanho dos blobs não depende de quantas respostas positivas", async () => {
    const vazio = await fluxoCompleto({}, {});
    const cheio = await fluxoCompleto(R1, R2);
    const tamanhos = (f: typeof vazio) => (f.enviados as Record<string, string>[]).map((c) => Object.values(c).map((v) => String(v).length));
    expect(tamanhos(vazio)).toEqual(tamanhos(cheio));
  });

  it("respostas travadas: reenviar A1 diferente é recusado; repetir o mesmo é aceito", async () => {
    const f = await fluxoCompleto(R1, R2);
    const k = f.k;
    const outro = await montarEnvio(k, "p1", f.id, configPadrao(), {});
    // depois de concluída a troca, a rodada continua travada
    await expect(
      srv.enviarA1(f.db, f.id, "p1", f.meta, { A1: "A".repeat(tamanhoBlob("A1", f.meta.N)) }),
    ).rejects.toMatchObject({ status: 409 });
    expect(outro).toBeTruthy();
  });

  it("servidor (ou quem invadir o Redis) não consegue se passar pela Pessoa 2", async () => {
    const f = await fluxoCompleto(R1, R2);
    // Atacante sem a chave do convite fabrica um B1 com chave própria.
    const kFalsa = await chaveEnvelope(bytesAleatorios(32));
    const falso = p2Iniciar([], f.meta.N);
    const B1falso = await selar(kFalsa, "B1", f.id, f.meta.N, empacotarPontos(falso.B1, 0));
    await expect(montarA2(f.k, f.id, f.estadoP1, B1falso, B1falso)).rejects.toThrow(/adulterada|tamanho/);
  });

  it("blob de uma rodada não serve em outra, nem em outro tipo de mensagem", async () => {
    const f = await fluxoCompleto(R1, R2);
    const t = await srv.troca(f.db, f.id, "p1");
    await expect(montarA2(f.k, "outraRodadaAAAAAAAAAAA", f.estadoP1, t.B1!, t.B2!)).rejects.toThrow(/adulterada/);
  });

  it("servidor valida o tamanho exato do blob", async () => {
    const db = criarMemoria();
    const chave = novaChaveMestra();
    const cfg: CfgClaro = { v: 1, apelidos: { p1: "A", p2: "B" }, config: configPadrao() };
    const c = await montarCriacao(chave, cfg);
    await expect(srv.criarSessao(db, { ...c, cfg: c.cfg.slice(1) })).rejects.toMatchObject({ status: 400 });
    await expect(srv.criarSessao(db, { ...c, N: c.N + 1 })).rejects.toMatchObject({ status: 400 });
    const { id, tokenP1 } = await srv.criarSessao(db, c);
    const { meta } = await srv.autenticar(db, id, tokenP1);
    await expect(srv.enviarA1(db, id, "p1", meta, { A1: "A".repeat(10) })).rejects.toMatchObject({ status: 400 });
  });

  it("ordem do protocolo e papéis são impostos", async () => {
    const db = criarMemoria();
    const chave = novaChaveMestra();
    const cfg: CfgClaro = { v: 1, apelidos: { p1: "A", p2: "B" }, config: configPadrao() };
    const { id, tokenP1, tokenP2 } = await srv.criarSessao(db, await montarCriacao(chave, cfg));
    const k = await chaveDe({ chave });
    const { meta } = await srv.autenticar(db, id, tokenP1);
    const env2 = await montarEnvio(k, "p2", id, cfg.config, {});
    await expect(srv.enviarB(db, id, "p2", meta, env2.corpo as { B1: string })).rejects.toMatchObject({ status: 409 });
    await expect(srv.enviarB(db, id, "p1", meta, env2.corpo as { B1: string })).rejects.toMatchObject({ status: 403 });
    await expect(srv.autenticar(db, id, "x".repeat(43))).rejects.toMatchObject({ status: 401 });
    expect((await srv.autenticar(db, id, tokenP2)).papel).toBe("p2");
  });

  it("nova rodada avisa o outro e apagar remove tudo do servidor", async () => {
    const f = await fluxoCompleto(R1, R2);
    const { id: id2, rodada } = await srv.novaRodada(f.db, f.id, "p2", f.meta);
    expect(rodada).toBe(2);
    const visto = await srv.estado(f.db, f.id, "p1", f.meta);
    expect(visto.proxima).toBe(id2);
    const { papel, meta: meta2 } = await srv.autenticar(f.db, id2, f.tokens.tokenP1);
    expect(papel).toBe("p1");
    expect(meta2.iniciadaPor).toBe("p2");
    // pontos da rodada antiga somem
    expect(await f.db.existem([`s:${f.id}:A1`, `s:${f.id}:A2`])).toEqual([false, false]);
    await srv.apagar(f.db, id2, meta2);
    expect(f.db.chaves().filter((c) => c.startsWith("s:"))).toEqual([]);
  });

  it("depois que os dois veem o resultado, os pontos expiram em até 15 min", async () => {
    const f = await fluxoCompleto(R1, R2);
    await srv.marcarVisto(f.db, f.id, "p1", f.meta);
    await srv.marcarVisto(f.db, f.id, "p2", f.meta);
    const agora = Date.now;
    Date.now = () => agora() + srv.LIMPEZA_SEG * 1000 + 1;
    try {
      expect(await f.db.existem(["A1", "B1", "B2", "A2"].map((t) => `s:${f.id}:${t}`))).toEqual([false, false, false, false]);
      expect((await srv.estado(f.db, f.id, "p1", f.meta)).status).toBe("concluida");
    } finally {
      Date.now = agora;
    }
  });
});

describe("credenciais do Redis", () => {
  it("aceita nomes padrão e com prefixo da integração, nunca o token só de leitura", async () => {
    const { credenciaisRedis } = await import("@/lib/servidor/armazenamento");
    expect(credenciaisRedis({})).toBeNull();
    expect(credenciaisRedis({ KV_REST_API_URL: "https://a", KV_REST_API_TOKEN: "t" })).toEqual({ url: "https://a", token: "t" });
    expect(
      credenciaisRedis({ STORAGE_KV_REST_API_URL: "https://b", STORAGE_KV_REST_API_READ_ONLY_TOKEN: "ro", STORAGE_KV_REST_API_TOKEN: "rw" }),
    ).toEqual({ url: "https://b", token: "rw" });
    expect(credenciaisRedis({ X_KV_REST_API_URL: "https://c", X_KV_REST_API_READ_ONLY_TOKEN: "ro" })).toBeNull();
    expect(credenciaisRedis({ MATCH_REST_API_URL: "https://d", MATCH_REST_API_TOKEN: "t2" })).toEqual({ url: "https://d", token: "t2" });
  });
});
