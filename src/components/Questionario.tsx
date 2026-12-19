"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Item } from "@/data/catalogo";
import { categoriasDaRodada, slotsDaRodada, type ConfigRodada, type Respostas, type Slot } from "@/lib/rodada";
import { Aviso, Botao } from "./ui";

export type Marca = -1 | 0 | 1 | 2 | 3;
export type Rascunho = { marcas: Record<string, Marca>; idx: number };

const OPCOES: { v: Marca; rotulo: string; ativo: string; ponto: string }[] = [
  { v: 3, rotulo: "Quero muito", ativo: "bg-n3 border-n3 text-fundo font-semibold", ponto: "bg-n3" },
  { v: 2, rotulo: "Topo", ativo: "bg-n2 border-n2 text-fundo font-semibold", ponto: "bg-n2" },
  { v: 1, rotulo: "Talvez", ativo: "bg-n1 border-n1 text-fundo font-semibold", ponto: "bg-n1" },
  { v: 0, rotulo: "Não", ativo: "bg-n0 border-n0 text-fundo font-semibold", ponto: "bg-n0" },
  { v: -1, rotulo: "Pular", ativo: "bg-superficie border-texto text-texto font-semibold", ponto: "border border-suave" },
];
export const ROTULO_MARCA: Record<Marca, string> = { 3: "Quero muito", 2: "Topo", 1: "Talvez", 0: "Não", [-1]: "Pulado" };

export function paraRespostas(marcas: Record<string, Marca>): Respostas {
  const r: Respostas = {};
  for (const [k, v] of Object.entries(marcas)) if (v > 0) r[k] = v as 1 | 2 | 3;
  return r;
}

function Linha({
  rotulo,
  dica,
  rotuloAcessivel,
  valor,
  onChange,
}: {
  rotulo: string;
  dica?: string;
  rotuloAcessivel: string;
  valor: Marca | undefined;
  onChange: (v: Marca) => void;
}) {
  return (
    <div className="space-y-2">
      {(rotulo || dica) && (
        <p className="text-sm">
          <span className="font-medium">{rotulo}</span>
          {dica && <span className="text-suave"> · {dica}</span>}
        </p>
      )}
      <div role="group" aria-label={rotuloAcessivel} className="grid grid-cols-5 gap-1.5">
        {OPCOES.map((o) => {
          const sel = valor === o.v;
          return (
            <button
              key={o.v}
              type="button"
              aria-pressed={sel}
              onClick={() => onChange(o.v)}
              className={`suave flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border px-0.5 py-1.5 text-[12.5px] leading-tight sm:text-sm ${
                sel ? o.ativo : "border-borda bg-superficie-2 text-texto hover:border-suave"
              }`}
            >
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${sel ? "bg-fundo/60" : o.ponto}`} />
              {o.rotulo}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CartaoItem({
  item,
  slots,
  outro,
  marcas,
  marcar,
}: {
  item: Item;
  slots: Slot[];
  outro: string;
  marcas: Record<string, Marca>;
  marcar: (chave: string, v: Marca) => void;
}) {
  return (
    <li className="rounded-3xl border border-borda bg-superficie p-4">
      <h3 className="mb-3 text-base font-semibold">{item.rotulo}</h3>
      <div className="space-y-4">
        {slots.map((s) =>
          s.lado === "u" ? (
            <Linha
              key={s.chave}
              rotulo=""
              rotuloAcessivel={item.rotulo}
              valor={marcas[s.chave]}
              onChange={(v) => marcar(s.chave, v)}
            />
          ) : (
            <Linha
              key={s.chave}
              rotulo={s.lado === "fazer" ? (item.fazer ?? "Fazer") : (item.receber ?? "Receber")}
              dica={s.lado === "fazer" ? `você → ${outro}` : `${outro} → você`}
              rotuloAcessivel={`${item.rotulo}: ${s.lado === "fazer" ? (item.fazer ?? "Fazer") : (item.receber ?? "Receber")} (${s.lado === "fazer" ? `você → ${outro}` : `${outro} → você`})`}
              valor={marcas[s.chave]}
              onChange={(v) => marcar(s.chave, v)}
            />
          ),
        )}
      </div>
    </li>
  );
}

export function Questionario({
  config,
  outro,
  inicial,
  onRascunho,
  onEnviar,
}: {
  config: ConfigRodada;
  outro: string;
  inicial: Rascunho | null;
  onRascunho: (r: Rascunho) => void;
  onEnviar: (respostas: Respostas) => Promise<void>;
}) {
  const categorias = useMemo(() => categoriasDaRodada(config), [config]);
  const slots = useMemo(() => slotsDaRodada(config), [config]);
  const [marcas, setMarcas] = useState<Record<string, Marca>>(inicial?.marcas ?? {});
  const [idx, setIdx] = useState(Math.min(inicial?.idx ?? 0, categorias.length));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const barra = useRef<HTMLDivElement>(null);
  const topo = useRef<HTMLDivElement>(null);

  const respondidos = slots.filter((s) => marcas[s.chave] !== undefined).length;
  const fracao = slots.length ? respondidos / slots.length : 0;
  const revisao = idx >= categorias.length;

  useEffect(() => {
    // Largura via CSSOM (compatível com a CSP sem estilos inline).
    if (barra.current) barra.current.style.width = `${Math.round(fracao * 100)}%`;
  }, [fracao]);

  useEffect(() => {
    onRascunho({ marcas, idx });
  }, [marcas, idx, onRascunho]);

  function ir(n: number) {
    setIdx(n);
    topo.current?.scrollIntoView({ block: "start" });
    window.scrollTo({ top: 0 });
  }

  const marcar = (chave: string, v: Marca) => setMarcas((m) => ({ ...m, [chave]: v }));

  async function enviar() {
    setErro(null);
    setEnviando(true);
    try {
      await onEnviar(paraRespostas(marcas));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar");
      setEnviando(false);
    }
  }

  const cabecalho = (
    <div ref={topo} className="sticky top-0 z-10 -mx-4 mb-5 bg-fundo/95 px-4 pb-3 pt-2 backdrop-blur sm:-mx-6 sm:px-6">
      <div className="flex items-baseline justify-between text-sm text-suave">
        <span>{revisao ? "Revisão final" : `Parte ${idx + 1} de ${categorias.length}`}</span>
        <span>
          {respondidos}/{slots.length}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Progresso das respostas"
        aria-valuemin={0}
        aria-valuemax={slots.length}
        aria-valuenow={respondidos}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-superficie-2"
      >
        <div ref={barra} className="suave h-full w-0 rounded-full bg-acento" />
      </div>
    </div>
  );

  if (revisao) {
    const contagem = (v: Marca) => slots.filter((s) => (marcas[s.chave] ?? -1) === v).length;
    return (
      <div>
        {cabecalho}
        <h1 className="text-2xl font-semibold">Revise antes de enviar</h1>
        <p className="mt-2 text-suave">
          {contagem(3)} quero muito · {contagem(2)} topo · {contagem(1)} talvez · {contagem(0) + contagem(-1)} não ou
          pulado
        </p>
        <ul className="mt-5 space-y-3">
          {categorias.map((c, i) => {
            const doGrupo = slots.filter((s) => s.item.categoria === c.id);
            return (
              <li key={c.id} className="rounded-3xl border border-borda bg-superficie p-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-semibold">{c.nome}</h2>
                  <Botao variante="fantasma" className="min-h-10 px-2 text-sm" onClick={() => ir(i)}>
                    Editar
                  </Botao>
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {doGrupo.map((s) => {
                    const m = marcas[s.chave];
                    const lado = s.lado === "u" ? "" : ` (${s.lado === "fazer" ? s.item.fazer : s.item.receber})`;
                    return (
                      <li key={s.chave} className="flex justify-between gap-3">
                        <span className="min-w-0 text-suave">
                          {s.item.rotulo}
                          {lado}
                        </span>
                        <span className={`shrink-0 ${m !== undefined && m > 0 ? "font-medium" : "text-suave"}`}>
                          {m === undefined ? "Pulado" : ROTULO_MARCA[m]}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
        <div className="mt-6 space-y-3">
          <Aviso>
            Ao enviar, suas respostas desta rodada ficam <strong>travadas</strong>. Para mudar depois, só começando uma
            nova rodada, e {outro} será avisado(a).
          </Aviso>
          {erro && <Aviso tom="erro">{erro}</Aviso>}
          <Botao onClick={enviar} disabled={enviando} className="w-full">
            {enviando ? "Protegendo e enviando…" : "Enviar e travar respostas"}
          </Botao>
          <Botao variante="secundario" onClick={() => ir(categorias.length - 1)} className="w-full">
            Voltar
          </Botao>
        </div>
      </div>
    );
  }

  const cat = categorias[idx];
  const itens = Array.from(new Map(slots.filter((s) => s.item.categoria === cat.id).map((s) => [s.item.id, s.item])).values());
  return (
    <div>
      {cabecalho}
      <h1 className="text-2xl font-semibold">{cat.nome}</h1>
      <p className="mt-1 text-sm text-suave">“Pular” conta como “Não”. Dá para voltar e mudar até enviar.</p>
      <ul className="mt-5 space-y-3">
        {itens.map((item) => (
          <CartaoItem
            key={item.id}
            item={item}
            slots={slots.filter((s) => s.item.id === item.id)}
            outro={outro}
            marcas={marcas}
            marcar={marcar}
          />
        ))}
      </ul>
      <div className="mt-6 flex gap-3">
        <Botao variante="secundario" onClick={() => ir(idx - 1)} disabled={idx === 0} className="flex-1">
          Voltar
        </Botao>
        <Botao onClick={() => ir(idx + 1)} className="flex-[2]">
          {idx === categorias.length - 1 ? "Revisar" : "Próxima"}
        </Botao>
      </div>
    </div>
  );
}
