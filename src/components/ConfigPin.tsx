"use client";
import { useEffect, useState } from "react";
import { definirPin, removerPin, temPin } from "@/lib/cliente/local";
import { avisarMudancaPin } from "./Discreto";
import { Botao } from "./ui";

export function ConfigPin() {
  const [ativo, setAtivo] = useState(false);
  const [editando, setEditando] = useState(false);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => setAtivo(temPin()), []);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    await definirPin(pin);
    avisarMudancaPin();
    setAtivo(true);
    setEditando(false);
    setPin("");
    setMsg("PIN ativado neste aparelho.");
  }

  if (editando)
    return (
      <form onSubmit={salvar} className="space-y-2">
        <label htmlFor="novo-pin" className="text-sm">
          Novo PIN (4 a 8 números)
        </label>
        <div className="flex gap-2">
          <input
            id="novo-pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className="min-h-12 min-w-0 flex-1 rounded-2xl border border-borda bg-superficie-2 px-4 tracking-[0.3em]"
          />
          <Botao type="submit" disabled={pin.length < 4}>
            Salvar
          </Botao>
        </div>
      </form>
    );

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="text-suave">{msg ?? (ativo ? "PIN ativo neste aparelho." : "Sem PIN neste aparelho.")}</span>
      {ativo ? (
        <Botao
          variante="fantasma"
          className="min-h-10 px-2 text-sm"
          onClick={() => {
            removerPin();
            avisarMudancaPin();
            setAtivo(false);
            setMsg("PIN removido.");
          }}
        >
          Remover PIN
        </Botao>
      ) : (
        <Botao variante="fantasma" className="min-h-10 px-2 text-sm" onClick={() => setEditando(true)}>
          Proteger com PIN
        </Botao>
      )}
    </div>
  );
}
