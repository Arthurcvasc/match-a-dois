"use client";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variante = "primario" | "secundario" | "fantasma" | "perigo";
const estilos: Record<Variante, string> = {
  primario: "bg-acento text-fundo hover:bg-acento-forte font-semibold",
  secundario: "bg-superficie-2 text-texto border border-borda hover:border-acento/60",
  fantasma: "text-suave hover:text-texto underline-offset-4 hover:underline",
  perigo: "border border-[#c7566c] text-[#ffb3c1] hover:bg-[#c7566c]/15",
};

export function Botao({
  variante = "primario",
  className = "",
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return (
    <button
      type="button"
      {...p}
      className={`suave inline-flex items-center justify-center gap-2 rounded-2xl text-base disabled:cursor-not-allowed disabled:opacity-50 ${
        /\bmin-h-/.test(className) ? "" : "min-h-12"
      } ${/\bpx-/.test(className) ? "" : "px-5"} ${estilos[variante]} ${className}`}
    />
  );
}

export function BotaoLink({
  href,
  children,
  variante = "primario",
  className = "",
}: {
  href: string;
  children: ReactNode;
  variante?: Variante;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`suave inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-base ${estilos[variante]} ${className}`}
    >
      {children}
    </Link>
  );
}

export function Cartao({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-borda bg-superficie p-5 sm:p-6 ${className}`}>{children}</section>;
}

export function Titulo({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{children}</h1>
      {sub && <p className="mt-2 text-suave">{sub}</p>}
    </header>
  );
}

export function Alternar({
  ligado,
  onChange,
  rotulo,
  descricao,
  id,
}: {
  ligado: boolean;
  onChange: (v: boolean) => void;
  rotulo: string;
  descricao?: ReactNode;
  id: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="font-medium">
          {rotulo}
        </label>
        {descricao && <p className="mt-1 text-sm text-suave">{descricao}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={ligado}
        onClick={() => onChange(!ligado)}
        className={`suave relative mt-1 inline-flex h-8 w-14 shrink-0 items-center rounded-full border ${
          ligado ? "border-acento bg-acento" : "border-borda bg-superficie-2"
        }`}
      >
        <span className="sr-only">{ligado ? "Ligado" : "Desligado"}</span>
        <span
          aria-hidden
          className={`suave inline-block h-6 w-6 rounded-full ${ligado ? "translate-x-7 bg-fundo" : "translate-x-1 bg-suave"}`}
        />
      </button>
    </div>
  );
}

export function Segmentado<T extends string | number>({
  opcoes,
  valor,
  onChange,
  rotulo,
}: {
  opcoes: { valor: T; rotulo: string }[];
  valor: T;
  onChange: (v: T) => void;
  rotulo: string;
}) {
  return (
    <div role="radiogroup" aria-label={rotulo} className="grid auto-cols-fr grid-flow-col gap-2">
      {opcoes.map((o) => {
        const ativo = o.valor === valor;
        return (
          <button
            key={String(o.valor)}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => onChange(o.valor)}
            className={`suave min-h-12 rounded-2xl border px-2 text-sm leading-tight ${
              ativo ? "border-acento bg-acento/15 font-semibold text-texto" : "border-borda bg-superficie-2 text-suave"
            }`}
          >
            {o.rotulo}
          </button>
        );
      })}
    </div>
  );
}

export function Aviso({ children, tom = "info" }: { children: ReactNode; tom?: "info" | "erro" | "ok" }) {
  const cor =
    tom === "erro"
      ? "border-[#c7566c] bg-[#c7566c]/10 text-[#ffd0d9]"
      : tom === "ok"
        ? "border-n1/50 bg-n1/10"
        : "border-acento/40 bg-acento/10";
  return (
    <div role={tom === "erro" ? "alert" : "status"} className={`rounded-2xl border px-4 py-3 text-sm ${cor}`}>
      {children}
    </div>
  );
}

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <p role="status" className="py-16 text-center text-suave">
      {texto}
    </p>
  );
}
