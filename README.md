# Match a Dois

Web app privado para casais. Cada pessoa responde, no próprio celular, um questionário sobre desejos e preferências. No final, **cada um vê só o que os dois têm em comum**. Ninguém vê as respostas individuais do outro, e o servidor também não.

Público: adultos (18+). Linguagem neutra, sem descrição gráfica.

Em produção: https://match-a-dois-one.vercel.app

## Como a privacidade funciona

São duas camadas independentes.

**1. Interseção privada de conjuntos (PSI) com ECDH sobre ristretto255** (`src/lib/psi.ts`)

- Cada resposta de nível L ≥ 1 vira um elemento por camada 1..L: `${rodadaId}|t${camada}|${itemId}|${direcao}`. A direção é canônica (`s`, `p1>p2`, `p2>p1`), então "P1 faz massagem" cruza com "P2 recebe massagem".
- `P = hashToCurve(sha512(elemento))`, DST `MATCH-A-DOIS-v1` (`@noble/curves`).
- Cada conjunto é completado com pontos aleatórios até `N = 3 × slots` e embaralhado (Fisher–Yates com `crypto.getRandomValues`). O tamanho não revela quantos "sim" alguém deu.
- Troca: `A1 = H(x)·a` → `B1 = H(y)·b` e `B2 = A1·b` → `A2 = B1·a` (P1 envia **antes** de ver o resultado) → cada lado compara `H(·)·ab` e descobre só a interseção. Os escalares `a` e `b` nunca saem do aparelho.
- O resultado usa a maior camada em comum por item: t3 → "Os dois querem muito", t2 → "Vocês combinam", t1 → "Vale conversar". Item com um "Não" não aparece.

**2. Envelope cifrado com a chave do convite** (`src/lib/envelope.ts`)

- A Pessoa 1 gera no aparelho uma chave de 32 bytes, que viaja só no fragmento `#` do link de convite. O navegador nunca envia o fragmento a servidor nenhum.
- Todas as mensagens (A1, B1, B2, A2, configuração, apelidos, percentual anti-trapaça) vão cifradas com AES-256-GCM (WebCrypto, chave derivada por HKDF). O AAD amarra cada blob ao seu tipo e à sua rodada.
- Para o servidor, tudo é blob opaco de tamanho fixo. Ele não lê, não compara (então não sabe nem quantos itens deram match) e **não consegue se passar pela outra pessoa**. Sem essa camada, quem controlasse o servidor ou o Redis poderia responder no lugar da Pessoa 2 e descobrir todas as respostas da Pessoa 1.

Os dois aparelhos validam cada ponto recebido (codificação canônica, 32 bytes, não identidade). O servidor valida o tamanho exato de cada blob, impõe a ordem do protocolo e aceita cada mensagem **uma única vez**: as respostas ficam travadas, e refazer gera uma nova rodada com aviso ao outro.

### Limites (honestos)

- Se você marcou "Quero" e o item não apareceu, você sabe que o outro não quis. Isso vale para qualquer sistema de match.
- Num site, quem hospeda entrega o JavaScript. A garantia vale para o código publicado neste repositório; o rodapé mostra o commit em produção.
- O percentual anti-trapaça é calculado por cada aparelho. O app oficial não deixa mentir, mas um cliente adulterado poderia.
- Um cliente adulterado não vê mais que a interseção, mas pode atrapalhar a rodada (por exemplo, não enviar A2).
- O link de convite é a credencial da Pessoa 2. Deve ser enviado só para ela.

## Rodar localmente

```bash
npm install
npm run dev        # http://localhost:3000, armazenamento em memória
```

Sem as variáveis do Upstash, o servidor usa um armazenamento em memória (só em desenvolvimento ou com `MAD_ARMAZENAMENTO=memoria`). Em produção, sem Redis, as rotas respondem 503.

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `UPSTASH_REDIS_REST_URL` | URL REST do Upstash Redis (também aceita `KV_REST_API_URL`, nome usado pela integração da Vercel) |
| `UPSTASH_REDIS_REST_TOKEN` | Token REST do Upstash (também aceita `KV_REST_API_TOKEN`) |
| `REPO_URL` | Opcional. URL do repositório para o rodapé; na Vercel ela é deduzida de `VERCEL_GIT_REPO_OWNER`/`SLUG` |

Se a integração da Vercel gravar as variáveis com prefixo (ex.: `STORAGE_KV_REST_API_URL`), o app encontra o par sozinho. O token só de leitura nunca é usado.

## Testes

```bash
npm test           # vitest: protocolo, camadas, direcionais, padding, validação de pontos, privacidade ponta a ponta
npm run build
npm run test:e2e   # Playwright: dois contextos, fluxo completo, travamento, nova rodada, apagar tudo, PIN,
                   # nenhuma requisição a terceiros e nenhuma violação de CSP
```

## Deploy na Vercel

1. Importe este repositório na Vercel (framework Next.js, sem configuração extra).
   Em **Settings → Deployment Protection**, deixe a Vercel Authentication só para *Preview*: o app precisa abrir sem login da Vercel.
2. Em **Storage → Create Database → Upstash for Redis**, crie o banco e conecte ao projeto. As variáveis entram sozinhas.
3. Faça o deploy. Todas as chaves no Redis têm TTL igual à validade da rodada.

## Como conferir que o código em produção é este

1. O rodapé mostra `versão abc1234`, que vem de `VERCEL_GIT_COMMIT_SHA` e leva ao commit exato.
2. A Vercel só constrói a partir do repositório conectado; o painel de deployments de cada commit é público para o dono.
3. Para conferir de forma independente: faça checkout do commit, `npm ci && npm run build`, e compare os arquivos em `.next/static/chunks` com os que o site serve (os nomes já incluem o hash do conteúdo). Builds do Next são normalmente reprodutíveis com o mesmo lockfile e a mesma versão do Node; diferenças pontuais podem vir do ambiente de build.

## Segurança

- CSP com nonce por requisição: `default-src 'self'`, sem `unsafe-eval` em produção, `connect-src 'self'`.
- `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy` desligando tudo (exceto copiar e compartilhar), `noindex, nofollow`.
- Sem analytics, sem cookies, fonte self-hosted. Nenhuma rota registra corpo, token ou IP; o rate limit usa hash do IP com TTL de 60 s.
- Tokens de 32 bytes; o servidor guarda só o SHA-256.
- No aparelho: rascunho, estado do protocolo e resultado cifrados com chave derivada do token; PIN local opcional (PBKDF2); conteúdo desfocado quando o app vai para segundo plano.
- Limpeza: depois que os dois abrem o resultado, os pontos expiram em até 15 minutos; "Apagar tudo agora" remove a rodada e as rodadas ligadas na hora.

## Decisões fora do documento original

- **Envelope cifrado com a chave do convite** (aprovado): fecha o ataque de personificação pelo servidor/Redis e esconde do servidor a configuração, os apelidos, os itens personalizados, o percentual e a quantidade de matches. Consequência: a validação de pontos é feita nos aparelhos; o servidor valida o tamanho exato do blob.
- **WhatsApp via `whatsapp://send` e menu de compartilhar**, em vez de `https://wa.me/?text=`: com wa.me, o link inteiro (token e chave) iria como parâmetro de uma requisição HTTP a um servidor de terceiros.
- **Rotas `/b` aceitam B1 e B2 separados**: P2 envia B1 assim que termina e B2 assim que A1 existir.
- **O servidor devolve `tokenP2`, e o próprio aparelho monta o link de convite** com a chave, que o servidor nunca vê.
- **Nova rodada mantém as opções da rodada anterior** e invalida os pontos antigos na hora.
- **Limpeza pós-resultado em 15 minutos** (dentro do limite de 1 h), sem cron: via `EXPIRE` no Redis.
- Sem service worker: o app é instalável (manifest + ícones) sem cache offline, para não servir código desatualizado.
