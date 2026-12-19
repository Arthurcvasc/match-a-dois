"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { lerCred } from "@/lib/cliente/local";
import { Maioridade } from "@/components/Maioridade";
import { Botao, BotaoLink, Cartao } from "@/components/ui";

export function Entrada() {
  const router = useRouter();
  const [maior, setMaior] = useState(false);
  const [temRodada, setTemRodada] = useState(false);
  const [apagado, setApagado] = useState(false);

  useEffect(() => {
    setTemRodada(!!lerCred());
    setApagado(new URLSearchParams(location.search).has("apagado"));
  }, []);

  function criar() {
    sessionStorage.setItem("mad:maior", "1");
    router.push("/criar");
  }

  return (
    <div className="space-y-6">
      <header className="pt-4">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-acento">Match a Dois</p>
        <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
          Descubram juntos o que os dois querem.
        </h1>
        <p className="mt-4 text-lg text-suave">
          Cada um responde no próprio celular. No final, vocês veem só o que têm em comum.
        </p>
      </header>

      {apagado && (
        <p role="status" className="rounded-2xl border border-n1/50 bg-n1/10 px-4 py-3 text-sm">
          Tudo apagado do servidor e deste aparelho.
        </p>
      )}

      <Cartao>
        <p>
          Suas respostas viram códigos matemáticos no seu aparelho antes de sair dele: ninguém vê o que você marcou,
          nem a outra pessoa, nem o servidor.{" "}
          <Link href="/privacidade" className="text-acento underline underline-offset-4">
            Como a privacidade funciona
          </Link>
        </p>
      </Cartao>

      {temRodada && (
        <Cartao className="border-acento/40">
          <p className="font-medium">Você tem uma rodada em andamento neste aparelho.</p>
          <BotaoLink href="/s" className="mt-4 w-full">
            Continuar
          </BotaoLink>
        </Cartao>
      )}

      <div className="space-y-4">
        <Maioridade ok={maior} onChange={setMaior} />
        <Botao onClick={criar} disabled={!maior} className="w-full" variante={temRodada ? "secundario" : "primario"}>
          Criar uma rodada
        </Botao>
        <p className="text-center text-sm text-suave">Recebeu um convite? Abra o link que a outra pessoa mandou.</p>
      </div>
    </div>
  );
}
