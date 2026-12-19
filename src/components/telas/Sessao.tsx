"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ErroApiCliente, type EstadoServidor } from "@/lib/cliente/api";
import {
  apagarTudoLocal,
  guardar,
  ler,
  lerCred,
  limparRodadasAntigas,
  remover,
  salvarCred,
  type CredLocal,
} from "@/lib/cliente/local";
import {
  abrirApelido,
  abrirCfg,
  chaveDe,
  finalizarP2,
  montarA2,
  montarB2,
  montarEnvio,
  type CfgClaro,
  type EstadoLocal,
} from "@/lib/cliente/protocolo";
import { montarResultado, type Apelidos, type Respostas } from "@/lib/rodada";
import { desempacotarPontos, abrir } from "@/lib/envelope";
import { ConfigPin } from "@/components/ConfigPin";
import { ConviteLink } from "@/components/ConviteLink";
import { Questionario, type Rascunho } from "@/components/Questionario";
import { ResumoConfig } from "@/components/ResumoConfig";
import { TelaResultado, type ResultadoLocal } from "@/components/Resultado";
import { Aviso, Botao, Carregando, Cartao, Titulo } from "@/components/ui";

const INTERVALO = 4000;

type Visao = {
  info: EstadoServidor;
  cfg: CfgClaro;
  apelidos: Apelidos;
  resultado: ResultadoLocal | null;
  temEstadoLocal: boolean;
  aviso: string | null;
};

export function Sessao() {
  const router = useRouter();
  const [cred, setCred] = useState<CredLocal | null>(null);
  const [visao, setVisao] = useState<Visao | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho | null | undefined>(undefined);
  const [respondendo, setRespondendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [fim, setFim] = useState(false);
  const [confirmar, setConfirmar] = useState<"nova" | "apagar" | null>(null);
  const [agindo, setAgindo] = useState(false);
  const ocupado = useRef(false);
  const credRef = useRef<CredLocal | null>(null);

  // ---- Protocolo: roda sozinho a cada consulta ----
  const atualizar = useCallback(async () => {
    if (ocupado.current || !credRef.current) return;
    ocupado.current = true;
    try {
      let c = credRef.current;
      let info = await api.estado(c);
      while (info.proxima) {
        // A outra pessoa (ou este aparelho) começou uma nova rodada.
        c = { ...c, id: info.proxima };
        credRef.current = c;
        salvarCred(c);
        limparRodadasAntigas(c.id);
        setCred(c);
        setRascunho(undefined);
        info = await api.estado(c);
      }
      const k = await chaveDe(c);
      const cfg = await abrirCfg(k, info.cfg);
      const apelidos: Apelidos = {
        p1: cfg.apelidos.p1,
        p2: info.ap2 ? await abrirApelido(k, info.ap2) : cfg.apelidos.p2,
      };
      const outro = c.papel === "p1" ? apelidos.p2 : apelidos.p1;

      let aviso: string | null = null;
      if (info.rodada > 1 && info.iniciadaPor && info.iniciadaPor !== c.papel && !(await ler(c, "aviso", c.id))) {
        aviso = `${outro} iniciou a rodada ${info.rodada}. As respostas anteriores não valem mais: respondam de novo.`;
      }

      let resultado = await ler<ResultadoLocal>(c, "res", c.id);
      let estadoLocal = resultado ? null : await ler<EstadoLocal>(c, "psi", c.id);

      if (!resultado && estadoLocal) {
        const id = c.id;
        if (c.papel === "p2") {
          if (info.enviados.A1 && !info.enviados.B2) {
            const t = await api.troca(c);
            const { B2, corpo } = await montarB2(k, id, estadoLocal, t.A1!);
            estadoLocal = { ...estadoLocal, B2 };
            await guardar(c, "psi", id, estadoLocal);
            await api.b(c, corpo);
          } else if (info.enviados.A2) {
            const t = await api.troca(c);
            if (!estadoLocal.B2 && t.B2) {
              estadoLocal.B2 = desempacotarPontos(await abrir(k, "B2", id, info.N, t.B2), info.N, false).pontos;
            }
            const f = await finalizarP2(k, id, estadoLocal, t.A2!, t.A1!);
            resultado = await concluir(c, f.intersecao, { p1: f.percentualOutro, p2: estadoLocal.meuPercentual });
          }
        } else if (info.enviados.B1 && info.enviados.B2) {
          const t = await api.troca(c);
          const r = await montarA2(k, id, estadoLocal, t.B1!, t.B2!);
          // A2 vai para o servidor ANTES de o resultado aparecer aqui.
          if (!info.enviados.A2) {
            try {
              await api.a2(c, r.corpo);
            } catch (e) {
              if (!(e instanceof ErroApiCliente && e.codigo === "travado")) throw e;
            }
          }
          resultado = await concluir(c, r.intersecao, { p1: estadoLocal.meuPercentual, p2: r.percentualOutro });
        }

        async function concluir(
          cc: CredLocal,
          intersecao: string[],
          percentuais: ResultadoLocal["percentuais"],
        ): Promise<ResultadoLocal> {
          const local: ResultadoLocal = {
            resultado: montarResultado(intersecao, cc.id, cfg.config, apelidos),
            apelidos,
            percentuais: cfg.config.transparencia ? percentuais : { p1: null, p2: null },
            transparencia: cfg.config.transparencia,
            rodada: info.rodada,
          };
          await guardar(cc, "res", cc.id, local);
          remover("psi", cc.id);
          remover("rasc", cc.id);
          return local;
        }
      }

      if (resultado && !info.vistos[c.papel]) api.visto(c).catch(() => {});
      setErro(null);
      setVisao({ info, cfg, apelidos, resultado, temEstadoLocal: !!estadoLocal || !!resultado, aviso });
    } catch (e) {
      if (e instanceof ErroApiCliente && (e.status === 404 || e.status === 401)) {
        apagarTudoLocal();
        setFim(true);
      } else {
        setErro(e instanceof Error ? e.message : "Erro inesperado");
      }
    } finally {
      ocupado.current = false;
    }
  }, []);

  useEffect(() => {
    const c = lerCred();
    if (!c) {
      router.replace("/");
      return;
    }
    credRef.current = c;
    setCred(c);
    atualizar();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") atualizar();
    }, INTERVALO);
    const aoVoltar = () => document.visibilityState === "visible" && atualizar();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [atualizar, router]);

  // Rascunho cifrado no aparelho.
  useEffect(() => {
    if (!cred || rascunho !== undefined) return;
    ler<Rascunho>(cred, "rasc", cred.id).then((r) => setRascunho(r));
  }, [cred, rascunho]);

  const salvarRascunho = useCallback(
    (r: Rascunho) => {
      const c = credRef.current;
      if (c) guardar(c, "rasc", c.id, r).catch(() => {});
    },
    [],
  );

  async function enviar(respostas: Respostas) {
    const c = credRef.current!;
    const info = await api.estado(c);
    const jaFoi = c.papel === "p1" ? info.enviados.A1 : info.enviados.B1;
    if (jaFoi) throw new Error("Suas respostas desta rodada já foram enviadas e estão travadas.");
    const k = await chaveDe(c);
    const cfg = await abrirCfg(k, info.cfg);
    const { estado, corpo } = await montarEnvio(k, c.papel, c.id, cfg.config, respostas);
    // Guarda o segredo local ANTES de enviar: sem ele não dá para terminar o cruzamento.
    await guardar(c, "psi", c.id, estado);
    if (c.papel === "p1") await api.a1(c, corpo as { A1: string });
    else await api.b(c, corpo as { B1: string });
    remover("rasc", c.id);
    setRespondendo(false);
    await atualizar();
  }

  async function novaRodada() {
    setAgindo(true);
    try {
      const c = credRef.current!;
      const r = await api.novaRodada(c);
      const novo = { ...c, id: r.id };
      credRef.current = novo;
      salvarCred(novo);
      limparRodadasAntigas(r.id);
      setCred(novo);
      setRascunho(null);
      setVisao(null);
      setRespondendo(true);
      setConfirmar(null);
      await atualizar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível criar a nova rodada");
    } finally {
      setAgindo(false);
    }
  }

  async function apagarTudo() {
    setAgindo(true);
    try {
      await api.apagar(credRef.current!);
    } catch (e) {
      if (!(e instanceof ErroApiCliente && e.status === 404)) {
        setErro(e instanceof Error ? e.message : "Não foi possível apagar");
        setAgindo(false);
        return;
      }
    }
    apagarTudoLocal();
    router.replace("/?apagado=1");
  }

  async function dispensarAviso() {
    const c = credRef.current!;
    await guardar(c, "aviso", c.id, true);
    setVisao((v) => (v ? { ...v, aviso: null } : v));
  }

  if (fim)
    return (
      <div className="space-y-4">
        <Titulo>Esta rodada não existe mais</Titulo>
        <p className="text-suave">Ela expirou ou foi apagada por um de vocês. Os dados deste aparelho também foram apagados.</p>
        <Link href="/" className="text-acento underline underline-offset-4">
          Ir para o início
        </Link>
      </div>
    );

  if (!visao || !cred || rascunho === undefined)
    return (
      <>
        <Carregando />
        {erro && <Aviso tom="erro">{erro}</Aviso>}
      </>
    );

  const { info, cfg, apelidos, resultado } = visao;
  const outro = cred.papel === "p1" ? apelidos.p2 : apelidos.p1;
  const enviei = cred.papel === "p1" ? info.enviados.A1 : info.enviados.B1;
  const outroEnviou = cred.papel === "p1" ? info.enviados.B1 : info.enviados.A1;
  const expira = new Date(info.expiraEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

  const acoes = (
    <Cartao className="space-y-4">
      {confirmar === "nova" ? (
        <div className="space-y-3">
          <p className="text-sm">
            Começar a rodada {info.rodada + 1}? As respostas desta rodada deixam de valer para os dois, e {outro} verá o
            aviso de que você recomeçou.
          </p>
          <div className="flex gap-2">
            <Botao onClick={novaRodada} disabled={agindo} className="flex-1">
              Começar nova rodada
            </Botao>
            <Botao variante="secundario" onClick={() => setConfirmar(null)}>
              Cancelar
            </Botao>
          </div>
        </div>
      ) : confirmar === "apagar" ? (
        <div className="space-y-3">
          <p className="text-sm">
            Apagar tudo agora? A rodada some do servidor na hora, para os dois, e os dados deste aparelho também.
          </p>
          <div className="flex gap-2">
            <Botao variante="perigo" onClick={apagarTudo} disabled={agindo} className="flex-1">
              Apagar tudo
            </Botao>
            <Botao variante="secundario" onClick={() => setConfirmar(null)}>
              Cancelar
            </Botao>
          </div>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {(enviei || resultado) && (
            <Botao variante="secundario" onClick={() => setConfirmar("nova")}>
              Refazer em nova rodada
            </Botao>
          )}
          <Botao variante="perigo" onClick={() => setConfirmar("apagar")} className={enviei || resultado ? "" : "sm:col-span-2"}>
            Apagar tudo agora
          </Botao>
        </div>
      )}
      <div className="border-t border-borda pt-3">
        <ConfigPin />
      </div>
      <p className="text-xs text-suave">
        Rodada {info.rodada} · expira em {expira}
      </p>
    </Cartao>
  );

  const avisoNova = visao.aviso && (
    <div className="mb-5">
      <Aviso>
        <div className="flex items-start justify-between gap-3">
          <span data-testid="aviso-rodada">{visao.aviso}</span>
          <button type="button" onClick={dispensarAviso} className="shrink-0 underline underline-offset-4">
            Ok
          </button>
        </div>
      </Aviso>
    </div>
  );

  if (resultado)
    return (
      <div className="space-y-5">
        {avisoNova}
        <TelaResultado dados={resultado} />
        {acoes}
      </div>
    );

  if (enviei) {
    const cruzando = enviei && outroEnviou;
    return (
      <div className="space-y-5">
        {avisoNova}
        <Titulo sub={cruzando ? "Os dois já enviaram. Cruzando os códigos nos aparelhos…" : `Aguardando ${outro}.`}>
          Respostas travadas.
        </Titulo>
        <Cartao>
          <div className="flex items-center gap-3" role="status" aria-live="polite">
            <span aria-hidden className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-acento opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-acento" />
            </span>
            <span className="text-sm">
              {cruzando
                ? "Calculando o resultado…"
                : cred.papel === "p1" && !info.ap2
                  ? `${outro} ainda não abriu o convite.`
                  : `${outro} está respondendo. O resultado aparece aqui sozinho.`}
            </span>
          </div>
          {!visao.temEstadoLocal && (
            <div className="mt-4">
              <Aviso tom="erro">
                Este aparelho perdeu os dados da rodada (por exemplo, o navegador foi limpo). Para continuar, comece uma
                nova rodada.
              </Aviso>
            </div>
          )}
        </Cartao>
        {cred.papel === "p1" && !info.ap2 && cred.convite && (
          <Cartao>
            <ConviteLink fragmento={cred.convite} outro={outro} />
          </Cartao>
        )}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        {acoes}
      </div>
    );
  }

  if (cred.papel === "p1" && !respondendo && info.rodada === 1)
    return (
      <div className="space-y-5">
        <Titulo sub={`Envie o link para ${outro}. Vocês podem responder ao mesmo tempo, cada um no seu celular.`}>
          Rodada criada
        </Titulo>
        {cred.convite && (
          <Cartao>
            <ConviteLink fragmento={cred.convite} outro={outro} />
          </Cartao>
        )}
        <p role="status" className="text-sm text-suave">
          {info.ap2 ? `${outro} já entrou.` : `${outro} ainda não entrou.`}
        </p>
        <Botao onClick={() => setRespondendo(true)} className="w-full">
          Começar a responder
        </Botao>
        <Cartao>
          <h2 className="mb-4 font-semibold">Opções desta rodada</h2>
          <ResumoConfig config={cfg.config} />
        </Cartao>
        {acoes}
      </div>
    );

  return (
    <div>
      {avisoNova}
      <Questionario
        key={cred.id}
        config={cfg.config}
        outro={outro}
        inicial={rascunho}
        onRascunho={salvarRascunho}
        onEnviar={enviar}
      />
      <div className="mt-8">{acoes}</div>
    </div>
  );
}
