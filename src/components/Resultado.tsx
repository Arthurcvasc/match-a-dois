"use client";
import { useState } from "react";
import { FAIXA_TITULO, resultadoComoTexto, type Apelidos, type Faixa, type Resultado } from "@/lib/rodada";
import { Botao, Cartao } from "./ui";

export type ResultadoLocal = {
  resultado: Resultado;
  apelidos: Apelidos;
  percentuais: { p1: number | null; p2: number | null };
  transparencia: boolean;
  rodada: number;
};

const DESTAQUE: Record<Faixa, string> = {
  querem: "border-n3/60",
  combinam: "border-n2/50",
  conversar: "border-n1/50",
};
const PONTO: Record<Faixa, string> = { querem: "bg-n3", combinam: "bg-n2", conversar: "bg-n1" };

export function TelaResultado({ dados }: { dados: ResultadoLocal }) {
  const { resultado: r, apelidos, percentuais, transparencia } = dados;
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(resultadoComoTexto(r));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="surgir">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-acento">Resultado · rodada {dados.rodada}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight" data-testid="total">
          {r.total === 0
            ? "Nenhum item em comum desta vez"
            : `Vocês têm ${r.total} ${r.total === 1 ? "coisa" : "coisas"} em comum`}
        </h1>
        {r.total === 0 && (
          <p className="mt-2 text-suave">Tudo bem: vale conversar sobre o que cada um imagina. Os “não” continuam invisíveis.</p>
        )}
      </header>

      {(["querem", "combinam", "conversar"] as Faixa[]).map((f) =>
        r.faixas[f].length ? (
          <section key={f} aria-labelledby={`faixa-${f}`} className={`rounded-3xl border bg-superficie p-5 ${DESTAQUE[f]}`}>
            <h2 id={`faixa-${f}`} className="flex items-center gap-2 text-lg font-semibold">
              <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${PONTO[f]}`} />
              {FAIXA_TITULO[f]}
            </h2>
            <div className="mt-3 space-y-4">
              {r.faixas[f].map((g) => (
                <div key={g.categoria.id}>
                  <h3 className="text-xs font-medium uppercase tracking-wider text-suave">{g.categoria.nome}</h3>
                  <ul className="mt-1.5 space-y-1.5">
                    {g.entradas.map((e) => (
                      <li key={`${e.itemId}|${e.direcao}`} className="leading-snug">
                        <span>{e.rotulo}</span>
                        {e.papeis && (
                          <span className="block text-sm text-suave">
                            {e.papeis.map((p) => `${p.quem}: ${p.acao.toLowerCase()}`).join(" · ")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ) : null,
      )}

      {r.total > 0 && (
        <Botao variante="secundario" onClick={copiar} className="w-full">
          {copiado ? "Lista copiada" : "Copiar lista"}
        </Botao>
      )}

      {transparencia && (
        <Cartao>
          <h2 className="font-semibold">Transparência</h2>
          <p className="mt-1 text-sm text-suave">Quanto cada um marcou como pelo menos “Talvez”:</p>
          <dl className="mt-3 grid grid-cols-2 gap-3">
            {(["p1", "p2"] as const).map((p) => (
              <div key={p} className="rounded-2xl bg-superficie-2 p-3">
                <dt className="text-sm text-suave">{apelidos[p]}</dt>
                <dd className="text-2xl font-semibold">{percentuais[p] === null ? "—" : `${percentuais[p]}%`}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-suave">
            Um número muito alto pode indicar “sim” em tudo só para descobrir os gostos do outro. Vale conversar.
          </p>
        </Cartao>
      )}

      <Cartao className="border-acento/30">
        <h2 className="font-semibold">Antes de começar</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm">
          <li>Combinem uma palavra de segurança. Quando ela é dita, tudo para, sem perguntas.</li>
          <li>Comecem pelos itens mais leves e subam aos poucos.</li>
          <li>“Talvez” pede uma conversa antes, não uma surpresa.</li>
          <li>Qualquer um pode mudar de ideia a qualquer momento, mesmo depois de ter dito sim.</li>
        </ul>
      </Cartao>
    </div>
  );
}
