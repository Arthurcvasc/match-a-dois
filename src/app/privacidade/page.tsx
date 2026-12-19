import Link from "next/link";

export const metadata = { title: "Match" };

function Bloco({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-borda bg-superficie p-5 sm:p-6">
      <h2 className="flex gap-3 text-lg font-semibold">
        <span aria-hidden className="text-acento">
          {n}.
        </span>
        {titulo}
      </h2>
      <div className="mt-2 space-y-2 text-suave">{children}</div>
    </section>
  );
}

export default function Privacidade() {
  return (
    <article className="space-y-5">
      <header>
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-acento">Match a Dois</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Como a privacidade funciona</h1>
        <p className="mt-3 text-suave">Em linguagem simples, incluindo os limites. Nada aqui é promessa: é matemática e código aberto.</p>
      </header>

      <Bloco n={1} titulo="Suas respostas viram códigos antes de sair do celular">
        <p>
          Cada resposta é transformada, no seu aparelho, num código matemático embaralhado com um número secreto que só o
          seu celular conhece. O servidor recebe apenas esses códigos. Ele nunca vê o que você marcou.
        </p>
        <p>
          Além disso, tudo o que passa pelo servidor vai trancado com uma chave que existe só no link de convite (na parte
          depois do “#”, que o navegador nunca envia a servidor nenhum). Nem os apelidos, nem os itens que vocês
          criaram, nem a transparência ficam legíveis lá. Para o servidor, são blocos de tamanho fixo, iguais para quem
          marcou tudo e para quem não marcou nada.
        </p>
      </Bloco>

      <Bloco n={2} titulo="Só aparece o que os dois marcaram">
        <p>
          Os dois celulares cruzam os códigos num protocolo chamado interseção privada de conjuntos. No final, cada um
          descobre apenas os itens em que os dois disseram pelo menos “Talvez”. Seus “não” ficam invisíveis para sempre,
          para a outra pessoa e para o servidor.
        </p>
      </Bloco>

      <Bloco n={3} titulo="O limite que nenhum sistema elimina">
        <p>
          Se você marcou “Quero” num item e ele não apareceu no resultado, você sabe que a outra pessoa não quis. Isso
          acontece em qualquer sistema de match: é a própria natureza de mostrar o que os dois têm em comum.
        </p>
      </Bloco>

      <Bloco n={4} titulo="Por que as respostas travam">
        <p>
          Quem quisesse descobrir os gostos do outro poderia ir testando respostas até achar. Por isso, depois de enviar,
          ninguém muda nada naquela rodada. Refazer cria uma rodada nova e a outra pessoa é avisada.
        </p>
        <p>
          A transparência anti-trapaça (ligada por padrão) mostra para os dois quanto cada um marcou como pelo menos
          “Talvez”. Quem marcar “sim” em tudo fica exposto. Esse número é calculado pelo aparelho de cada um: o app
          oficial não deixa mentir, mas um aparelho adulterado por alguém com conhecimento técnico poderia.
        </p>
      </Bloco>

      <Bloco n={5} titulo="Código aberto, para qualquer um conferir">
        <p>
          O código é público e o rodapé mostra a versão exata que está no ar, com link para ela. Isso importa porque, num
          site, quem hospeda entrega o código que roda no seu celular. A garantia vale para o código publicado; o
          histórico público permite a qualquer pessoa verificar se ele faz o que esta página diz.
        </p>
      </Bloco>

      <section className="rounded-3xl border border-borda p-5 text-sm text-suave sm:p-6">
        <h2 className="mb-2 font-semibold text-texto">Outros cuidados</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>O link de convite é a chave da rodada: quem tiver o link entra como a outra pessoa. Envie só para ela.</li>
          <li>
            Tudo some sozinho: cada rodada expira (24 h, 72 h ou 7 dias) e, depois que os dois veem o resultado, os
            códigos são apagados do servidor em até 15 minutos. O botão “Apagar tudo agora” remove na hora.
          </li>
          <li>Sem analytics, sem cookies, sem fontes ou scripts de terceiros, sem registro do conteúdo das requisições.</li>
          <li>
            No aparelho, rascunho e resultado ficam cifrados. Para mais proteção, ative o PIN local e use o bloqueio de
            tela do celular.
          </li>
          <li>
            Um aparelho adulterado não consegue ver mais que a interseção, mas poderia atrapalhar a rodada (por exemplo,
            impedir que o resultado apareça para o outro).
          </li>
        </ul>
      </section>

      <Link href="/" className="inline-block text-acento underline underline-offset-4">
        Voltar ao início
      </Link>
    </article>
  );
}
