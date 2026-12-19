"use client";
import { useEffect, useState } from "react";
import { Botao } from "./ui";

/**
 * O link carrega o token da Pessoa 2 e a chave do envelope no fragmento (#).
 * Por isso não usamos wa.me: lá o link inteiro iria como parâmetro de uma
 * requisição a um servidor de terceiros. whatsapp:// e o menu do sistema
 * entregam direto no app, sem passar por servidor web.
 */
export function ConviteLink({ fragmento, outro }: { fragmento: string; outro: string }) {
  const [link, setLink] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [podeCompartilhar, setPodeCompartilhar] = useState(false);

  useEffect(() => {
    setLink(`${location.origin}/convite#${fragmento}`);
    setPodeCompartilhar(typeof navigator.share === "function");
  }, [fragmento]);

  const texto = `Vamos fazer o nosso Match? Abra no seu celular: ${link}`;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      (document.getElementById("link-convite") as HTMLInputElement | null)?.select();
    }
  }

  return (
    <div className="space-y-3">
      <label htmlFor="link-convite" className="text-sm text-suave">
        Link de convite para {outro}
      </label>
      <input
        id="link-convite"
        readOnly
        value={link}
        data-testid="link-convite"
        onFocus={(e) => e.currentTarget.select()}
        className="min-h-12 w-full truncate rounded-2xl border border-borda bg-superficie-2 px-4 font-mono text-xs"
      />
      <div className="grid grid-cols-2 gap-2">
        <Botao onClick={copiar}>{copiado ? "Copiado" : "Copiar"}</Botao>
        <a
          href={`whatsapp://send?text=${encodeURIComponent(texto)}`}
          className="suave inline-flex min-h-12 items-center justify-center rounded-2xl border border-borda bg-superficie-2 px-4"
        >
          Enviar no WhatsApp
        </a>
      </div>
      {podeCompartilhar && (
        <Botao variante="secundario" className="w-full" onClick={() => navigator.share({ text: texto }).catch(() => {})}>
          Compartilhar…
        </Botao>
      )}
      <p className="text-xs text-suave">
        Quem tiver este link entra como {outro}. Envie só para essa pessoa, por uma conversa privada.
      </p>
    </div>
  );
}
