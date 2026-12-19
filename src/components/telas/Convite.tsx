"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ErroApiCliente } from "@/lib/cliente/api";
import { apagarTudoLocal, lerCred, salvarCred } from "@/lib/cliente/local";
import {
  abrirApelido,
  abrirCfg,
  chaveDe,
  lerFragmentoConvite,
  limparApelido,
  montarEntrada,
  type CfgClaro,
  type Credencial,
} from "@/lib/cliente/protocolo";
import { MAX_APELIDO } from "@/lib/tamanhos";
import { Maioridade } from "@/components/Maioridade";
import { ResumoConfig } from "@/components/ResumoConfig";
import { Aviso, Botao, Carregando, Cartao, Titulo } from "@/components/ui";

type Estado =
  | { fase: "lendo" }
  | { fase: "invalido"; motivo: string }
  | { fase: "proprio" }
  | { fase: "pronto"; cred: Credencial; cfg: CfgClaro; jaEntrou: string | null; substitui: boolean };

export function Convite() {
  const router = useRouter();
  const [estado, setEstado] = useState<Estado>({ fase: "lendo" });
  const [maior, setMaior] = useState(false);
  const [apelido, setApelido] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const hash = useRef<string | null>(null);

  useEffect(() => {
    if (hash.current === null) hash.current = location.hash;
    const frag = lerFragmentoConvite(hash.current);
    // Tira o segredo da barra de endereço e do histórico assim que o lemos.
    history.replaceState(null, "", "/convite");
    if (!frag) {
      setEstado({ fase: "invalido", motivo: "Este link de convite está incompleto. Peça para enviarem de novo." });
      return;
    }
    const atual = lerCred();
    if (atual && atual.id === frag.id && atual.papel === "p1") {
      setEstado({ fase: "proprio" });
      return;
    }
    const cred: Credencial = { ...frag, papel: "p2" };
    (async () => {
      try {
        let info = await api.estado(cred);
        while (info.proxima) {
          cred.id = info.proxima;
          info = await api.estado(cred);
        }
        const k = await chaveDe(cred);
        const cfg = await abrirCfg(k, info.cfg);
        const jaEntrou = info.ap2 ? await abrirApelido(k, info.ap2) : null;
        setApelido(jaEntrou ?? cfg.apelidos.p2);
        setEstado({
          fase: "pronto",
          cred,
          cfg,
          jaEntrou,
          substitui: !!atual && atual.id !== cred.id,
        });
      } catch (e) {
        const motivo =
          e instanceof ErroApiCliente && (e.status === 404 || e.status === 401)
            ? "Esta rodada não existe mais: expirou ou foi apagada."
            : e instanceof ErroApiCliente
              ? e.message
              : "Não foi possível abrir o convite. O link pode estar errado.";
        setEstado({ fase: "invalido", motivo });
      }
    })();
  }, []);

  async function entrar() {
    if (estado.fase !== "pronto") return;
    setErro(null);
    setEnviando(true);
    try {
      const k = await chaveDe(estado.cred);
      if (!estado.jaEntrou) await api.entrar(estado.cred, await montarEntrada(k, apelido));
      if (estado.substitui) apagarTudoLocal();
      salvarCred(estado.cred);
      router.replace("/s");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível entrar");
      setEnviando(false);
    }
  }

  if (estado.fase === "lendo") return <Carregando texto="Abrindo o convite…" />;
  if (estado.fase === "invalido")
    return (
      <div className="space-y-4">
        <Titulo>Convite indisponível</Titulo>
        <Aviso tom="erro">{estado.motivo}</Aviso>
        <Link href="/" className="text-acento underline underline-offset-4">
          Ir para o início
        </Link>
      </div>
    );
  if (estado.fase === "proprio")
    return (
      <div className="space-y-4">
        <Titulo>Este é o seu próprio convite</Titulo>
        <p className="text-suave">Envie o link para a outra pessoa abrir no celular dela.</p>
        <Botao onClick={() => router.replace("/s")}>Voltar para a rodada</Botao>
      </div>
    );

  const { cfg } = estado;
  return (
    <div className="surgir space-y-5">
      <Titulo sub={`${cfg.apelidos.p1} convidou você para uma rodada a dois.`}>Você foi convidado(a)</Titulo>
      <Cartao>
        <p className="text-sm">
          Cada um responde no próprio celular. Vocês só veem o que os dois marcaram. Seus “não” nunca aparecem, e
          ninguém, nem o servidor, vê suas respostas.
        </p>
      </Cartao>
      <Cartao>
        <h2 className="mb-4 font-semibold">O que {cfg.apelidos.p1} escolheu para esta rodada</h2>
        <ResumoConfig config={cfg.config} />
      </Cartao>
      <Maioridade ok={maior} onChange={setMaior} />
      {!estado.jaEntrou && (
        <div className="space-y-2">
          <label htmlFor="apelido" className="font-medium">
            Seu apelido
          </label>
          <input
            id="apelido"
            value={apelido}
            maxLength={MAX_APELIDO}
            autoComplete="off"
            onChange={(e) => setApelido(e.target.value)}
            className="min-h-12 w-full rounded-2xl border border-borda bg-superficie-2 px-4"
          />
        </div>
      )}
      {estado.substitui && <Aviso>Entrar aqui substitui a outra rodada que está neste aparelho.</Aviso>}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <Botao
        onClick={entrar}
        disabled={!maior || enviando || (!estado.jaEntrou && !limparApelido(apelido))}
        className="w-full"
      >
        {enviando ? "Entrando…" : "Entrar"}
      </Botao>
    </div>
  );
}
