import Link from "next/link";

/** Mostra o commit em produção com link para o código-fonte público. */
export function Rodape() {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  const dono = process.env.VERCEL_GIT_REPO_OWNER;
  const repo = process.env.VERCEL_GIT_REPO_SLUG;
  const base = process.env.REPO_URL ?? (dono && repo ? `https://github.com/${dono}/${repo}` : null);
  return (
    <footer className="mx-auto w-full max-w-xl px-4 pb-8 text-xs text-suave sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-borda pt-4">
        <Link href="/privacidade" className="underline-offset-4 hover:underline">
          Como a privacidade funciona
        </Link>
        <span>
          Código aberto ·{" "}
          {sha && base ? (
            <a
              href={`${base}/commit/${sha}`}
              rel="noreferrer noopener"
              target="_blank"
              className="font-mono underline underline-offset-4"
            >
              versão {sha.slice(0, 7)}
            </a>
          ) : base ? (
            <a href={base} rel="noreferrer noopener" target="_blank" className="underline underline-offset-4">
              repositório
            </a>
          ) : (
            <span className="font-mono">versão local</span>
          )}
        </span>
      </div>
    </footer>
  );
}
