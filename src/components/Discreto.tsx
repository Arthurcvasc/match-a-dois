"use client";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { conferirPin, estaDesbloqueado, marcarDesbloqueado, temPin } from "@/lib/cliente/local";
import { Botao } from "./ui";

const assinantes = new Set<() => void>();
export function avisarMudancaPin() {
  assinantes.forEach((f) => f());
}
function assinar(f: () => void) {
  assinantes.add(f);
  return () => assinantes.delete(f);
}
const travado = () => temPin() && !estaDesbloqueado();

/** Desfoca o conteúdo em segundo plano e pede o PIN local, se houver. */
export function Discreto({ children }: { children: ReactNode }) {
  const bloqueado = useSyncExternalStore(assinar, travado, () => false);

  useEffect(() => {
    const h = document.documentElement;
    const f = () => {
      if (document.visibilityState === "hidden") h.classList.add("oculto");
      else requestAnimationFrame(() => h.classList.remove("oculto"));
    };
    document.addEventListener("visibilitychange", f);
    window.addEventListener("pagehide", () => h.classList.add("oculto"));
    window.addEventListener("pageshow", () => h.classList.remove("oculto"));
    return () => document.removeEventListener("visibilitychange", f);
  }, []);

  if (bloqueado) return <TelaPin />;
  return <>{children}</>;
}

function TelaPin() {
  const [pin, setPin] = useState("");
  const [erro, setErro] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    const ok = await conferirPin(pin);
    setOcupado(false);
    if (ok) {
      marcarDesbloqueado();
      avisarMudancaPin();
    } else {
      setErro(true);
      setPin("");
    }
  }
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-16">
      <form onSubmit={entrar} className="space-y-4">
        <h1 className="text-xl font-semibold">Digite seu PIN</h1>
        <label htmlFor="pin" className="sr-only">
          PIN
        </label>
        <input
          id="pin"
          inputMode="numeric"
          autoComplete="off"
          type="password"
          pattern="[0-9]*"
          maxLength={8}
          value={pin}
          onChange={(e) => {
            setErro(false);
            setPin(e.target.value.replace(/\D/g, ""));
          }}
          className="min-h-14 w-full rounded-2xl border border-borda bg-superficie px-4 text-center text-2xl tracking-[0.5em]"
          autoFocus
        />
        {erro && (
          <p role="alert" className="text-sm text-[#ffb3c1]">
            PIN incorreto.
          </p>
        )}
        <Botao type="submit" className="w-full" disabled={pin.length < 4 || ocupado}>
          Abrir
        </Botao>
      </form>
    </main>
  );
}
