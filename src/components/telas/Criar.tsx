"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CATALOGO, CATEGORIAS, NIVEL_NOME, type Nivel, type Tipo } from "@/data/catalogo";
import {
  configPadrao,
  MAX_PERSONALIZADOS,
  MAX_ROTULO,
  slotsDaRodada,
  type ConfigRodada,
  type Validade,
} from "@/lib/rodada";
import { MAX_APELIDO } from "@/lib/tamanhos";
import { api } from "@/lib/cliente/api";
import { lerCred, salvarCred, apagarTudoLocal } from "@/lib/cliente/local";
import { fragmentoConvite, limparApelido, montarCriacao, novaChaveMestra } from "@/lib/cliente/protocolo";
import { Alternar, Aviso, Botao, Cartao, Segmentado, Titulo } from "@/components/ui";

const campo =
  "min-h-12 w-full rounded-2xl border border-borda bg-superficie-2 px-4 text-base placeholder:text-suave/70 focus:border-acento";

export function Criar() {
  const router = useRouter();
  const [passo, setPasso] = useState<1 | 2>(1);
  const [eu, setEu] = useState("");
  const [parceiro, setParceiro] = useState("");
  const [config, setConfig] = useState<ConfigRodada>(configPadrao);
  const [novo, setNovo] = useState<{ rotulo: string; tipo: Tipo; nivel: Nivel }>({ rotulo: "", tipo: "s", nivel: 1 });
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [jaTem, setJaTem] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem("mad:maior") !== "1") router.replace("/");
    setJaTem(!!lerCred());
  }, [router]);

  const slots = slotsDaRodada(config).length;
  const mudar = (p: Partial<ConfigRodada>) => setConfig((c) => ({ ...c, ...p }));

  function alternarCategoria(id: ConfigRodada["categorias"][number], ligar: boolean) {
    mudar({
      categorias: ligar ? [...config.categorias, id] : config.categorias.filter((c) => c !== id),
    });
  }

  function adicionar() {
    const rotulo = novo.rotulo.replace(/\s+/g, " ").trim().slice(0, MAX_ROTULO);
    if (!rotulo || config.personalizados.length >= MAX_PERSONALIZADOS) return;
    mudar({ personalizados: [...config.personalizados, { ...novo, rotulo }] });
    setNovo({ rotulo: "", tipo: "s", nivel: 1 });
  }

  async function criar() {
    setErro(null);
    setCriando(true);
    try {
      const chave = novaChaveMestra();
      const apelidos = { p1: limparApelido(eu), p2: limparApelido(parceiro) };
      const corpo = await montarCriacao(chave, { v: 1, apelidos, config });
      const r = await api.criar(corpo);
      apagarTudoLocal();
      salvarCred({
        id: r.id,
        papel: "p1",
        token: r.tokenP1,
        chave,
        convite: fragmentoConvite(r.id, r.tokenP2, chave),
      });
      router.replace("/s");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível criar a rodada");
      setCriando(false);
    }
  }

  if (passo === 1) {
    const ok = limparApelido(eu).length > 0 && limparApelido(parceiro).length > 0;
    return (
      <div className="surgir">
        <Titulo sub="Só um apelido. Ele aparece apenas para vocês dois.">Quem vai jogar?</Titulo>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (ok) setPasso(2);
          }}
        >
          <div className="space-y-2">
            <label htmlFor="eu" className="font-medium">
              Seu apelido
            </label>
            <input
              id="eu"
              className={campo}
              value={eu}
              maxLength={MAX_APELIDO}
              autoComplete="off"
              onChange={(e) => setEu(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="parceiro" className="font-medium">
              Apelido da outra pessoa
            </label>
            <input
              id="parceiro"
              className={campo}
              value={parceiro}
              maxLength={MAX_APELIDO}
              autoComplete="off"
              onChange={(e) => setParceiro(e.target.value)}
            />
            <p className="text-sm text-suave">Ela poderá confirmar ou trocar ao entrar.</p>
          </div>
          {jaTem && <Aviso>Criar uma nova rodada substitui a rodada que está neste aparelho.</Aviso>}
          <Botao type="submit" disabled={!ok} className="w-full">
            Continuar
          </Botao>
        </form>
      </div>
    );
  }

  return (
    <div className="surgir space-y-5">
      <Titulo sub={`As escolhas abaixo aparecem para ${limparApelido(parceiro)} antes de responder.`}>
        Como vai ser a rodada
      </Titulo>

      <Cartao>
        <h2 className="mb-3 font-semibold">Intensidade máxima</h2>
        <Segmentado
          rotulo="Intensidade máxima"
          valor={config.intensidadeMax}
          onChange={(v) =>
            mudar({
              intensidadeMax: v,
              personalizados: config.personalizados.filter((p) => p.nivel <= v),
            })
          }
          opcoes={[
            { valor: 1, rotulo: "Leve" },
            { valor: 2, rotulo: "Leve + Médio" },
            { valor: 3, rotulo: "Todos os níveis" },
          ]}
        />
      </Cartao>

      <Cartao>
        <h2 className="font-semibold">Categorias</h2>
        <div className="divide-y divide-borda">
          {CATEGORIAS.map((c) => {
            const n = CATALOGO.filter((i) => i.categoria === c.id && i.nivel <= config.intensidadeMax).length;
            return (
              <Alternar
                key={c.id}
                id={`cat-${c.id}`}
                rotulo={c.nome}
                descricao={
                  c.id === "outras" ? `${n} itens · vem desligada; ligue só se os dois toparem o tema` : `${n} itens`
                }
                ligado={config.categorias.includes(c.id)}
                onChange={(v) => alternarCategoria(c.id, v)}
              />
            );
          })}
        </div>
      </Cartao>

      <Cartao>
        <h2 className="font-semibold">Itens de vocês</h2>
        <p className="mt-1 text-sm text-suave">
          Até {MAX_PERSONALIZADOS} itens próprios, com rótulo curto. Os dois respondem a eles.
        </p>
        {config.personalizados.length > 0 && (
          <ul className="mt-4 space-y-2">
            {config.personalizados.map((p, i) => (
              <li key={i} className="flex items-center justify-between gap-3 rounded-2xl bg-superficie-2 px-4 py-2">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.rotulo}</span>
                  <span className="text-xs text-suave">
                    {NIVEL_NOME[p.nivel]} · {p.tipo === "d" ? "quem faz / quem recebe" : "os dois juntos"}
                  </span>
                </span>
                <Botao
                  variante="fantasma"
                  className="min-h-11 shrink-0 px-2 text-sm"
                  aria-label={`Remover ${p.rotulo}`}
                  onClick={() => mudar({ personalizados: config.personalizados.filter((_, j) => j !== i) })}
                >
                  Remover
                </Botao>
              </li>
            ))}
          </ul>
        )}
        {config.personalizados.length < MAX_PERSONALIZADOS && (
          <div className="mt-4 space-y-3">
            <label htmlFor="novo-rotulo" className="sr-only">
              Novo item
            </label>
            <input
              id="novo-rotulo"
              className={campo}
              placeholder="Ex.: Café da manhã na cama"
              value={novo.rotulo}
              maxLength={MAX_ROTULO}
              autoComplete="off"
              onChange={(e) => setNovo({ ...novo, rotulo: e.target.value })}
            />
            <Segmentado
              rotulo="Tipo do item"
              valor={novo.tipo}
              onChange={(v) => setNovo({ ...novo, tipo: v })}
              opcoes={[
                { valor: "s", rotulo: "Os dois juntos" },
                { valor: "d", rotulo: "Um faz, outro recebe" },
              ]}
            />
            <Segmentado
              rotulo="Nível do item"
              valor={novo.nivel}
              onChange={(v) => setNovo({ ...novo, nivel: v })}
              opcoes={([1, 2, 3] as Nivel[])
                .filter((n) => n <= config.intensidadeMax)
                .map((n) => ({ valor: n, rotulo: NIVEL_NOME[n] }))}
            />
            <Botao variante="secundario" className="w-full" onClick={adicionar} disabled={!novo.rotulo.trim()}>
              Adicionar item
            </Botao>
          </div>
        )}
      </Cartao>

      <Cartao>
        <Alternar
          id="transparencia"
          rotulo="Transparência anti-trapaça"
          descricao="No resultado, mostra para os dois quanto cada um marcou como pelo menos “Talvez”. Quem marcar “sim” em tudo só para descobrir os gostos do outro fica exposto."
          ligado={config.transparencia}
          onChange={(v) => mudar({ transparencia: v })}
        />
      </Cartao>

      <Cartao>
        <h2 className="mb-3 font-semibold">Validade da rodada</h2>
        <Segmentado<Validade>
          rotulo="Validade da rodada"
          valor={config.validadeHoras}
          onChange={(v) => mudar({ validadeHoras: v })}
          opcoes={[
            { valor: 24, rotulo: "24 horas" },
            { valor: 72, rotulo: "72 horas" },
            { valor: 168, rotulo: "7 dias" },
          ]}
        />
        <p className="mt-3 text-sm text-suave">Depois disso, tudo é apagado do servidor automaticamente.</p>
      </Cartao>

      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {slots === 0 && <Aviso tom="erro">Ligue pelo menos uma categoria ou adicione um item.</Aviso>}

      <div className="flex flex-col gap-3 sm:flex-row-reverse">
        <Botao onClick={criar} disabled={criando || slots === 0} className="w-full sm:flex-1">
          {criando ? "Criando…" : `Criar rodada (${slots} respostas)`}
        </Botao>
        <Botao variante="secundario" onClick={() => setPasso(1)} className="w-full sm:w-auto">
          Voltar
        </Botao>
      </div>
    </div>
  );
}
