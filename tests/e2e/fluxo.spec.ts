import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

/** Cada resposta: rótulo do item → [marca] (simétrico) ou [fazer, receber] (direcional). */
type Mapa = Record<string, string[]>;

type Vigia = { terceiros: string[]; csp: string[] };

async function novoContexto(browser: Browser, vigia: Vigia): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (!["http:", "https:"].includes(u.protocol)) return;
    if (u.hostname !== "localhost") vigia.terceiros.push(r.url());
  });
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) vigia.csp.push(m.text());
  });
  return { ctx, page };
}

async function responder(page: Page, mapa: Mapa) {
  const pendentes = new Set(Object.keys(mapa));
  for (let guarda = 0; guarda < 20; guarda++) {
    if (await page.getByRole("heading", { name: "Revise antes de enviar" }).isVisible()) break;
    await expect(page.getByText(/^Parte \d+ de \d+$/)).toBeVisible();
    for (const rotulo of [...pendentes]) {
      const cartao = page.locator("li", { has: page.getByRole("heading", { name: rotulo, exact: true }) });
      if ((await cartao.count()) === 0) continue;
      const grupos = cartao.getByRole("group");
      for (const [i, marca] of mapa[rotulo].entries()) {
        const botao = grupos.nth(i).getByRole("button", { name: marca, exact: true });
        await botao.click();
        await expect(botao).toHaveAttribute("aria-pressed", "true");
      }
      pendentes.delete(rotulo);
    }
    await page.getByRole("button", { name: /^(Próxima|Revisar)$/ }).click();
  }
  expect([...pendentes]).toEqual([]);
  await page.getByRole("button", { name: "Enviar e travar respostas" }).click();
  await expect(page.getByRole("heading", { name: "Respostas travadas." })).toBeVisible();
}

async function lerCred(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("mad:cred") ?? "null"));
}

async function criarEConvidar(page: Page) {
  await page.goto("/");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Criar uma rodada" }).click();
  await page.getByLabel("Seu apelido").fill("Alex");
  await page.getByLabel("Apelido da outra pessoa").fill("Sam");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("switch", { name: "Outras pessoas" })).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: /^Criar rodada/ }).click();
  await expect(page.getByRole("heading", { name: "Rodada criada" })).toBeVisible();
  const link = await page.getByTestId("link-convite").inputValue();
  expect(link).toMatch(/\/convite#[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/);
  return link;
}

async function aceitar(page: Page, link: string) {
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Você foi convidado(a)" })).toBeVisible();
  // O segredo sai da barra de endereço assim que é lido.
  expect(page.url()).not.toContain("#");
  await expect(page.getByText("Alex convidou você")).toBeVisible();
  await page.getByRole("checkbox").check();
  await expect(page.getByLabel("Seu apelido")).toHaveValue("Sam");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText(/^Parte 1 de \d+$/)).toBeVisible();
}

const P1: Mapa = {
  "Banho ou banheira juntos": ["Quero muito"],
  "Massagem relaxante": ["Quero muito", "Não"],
  "No chuveiro": ["Talvez"],
  "Na frente do espelho": ["Topo"],
  "Sexo oral": ["Topo", "Topo"],
};
const P2: Mapa = {
  "Banho ou banheira juntos": ["Quero muito"],
  "Massagem relaxante": ["Pular", "Topo"],
  "No chuveiro": ["Quero muito"],
  "Na frente do espelho": ["Não"],
  "Sexo oral": ["Topo", "Não"],
};

async function textoResultado(page: Page) {
  const secoes = page.locator("section[aria-labelledby^=faixa-]");
  return (await secoes.allInnerTexts()).join("\n---\n");
}

test("fluxo completo, travamento, nova rodada e apagar tudo", async ({ browser, request }) => {
  const vigia: Vigia = { terceiros: [], csp: [] };
  const a = await novoContexto(browser, vigia);
  const b = await novoContexto(browser, vigia);

  // Cabeçalhos de segurança.
  const r = await request.get("/");
  const h = r.headers();
  expect(h["content-security-policy"]).toContain("default-src 'self'");
  expect(h["content-security-policy"]).toContain("connect-src 'self'");
  expect(h["content-security-policy"]).not.toContain("unsafe-eval");
  expect(h["referrer-policy"]).toBe("no-referrer");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-robots-tag"]).toContain("noindex");
  expect(h["permissions-policy"]).toContain("camera=()");

  const link = await criarEConvidar(a.page);
  await aceitar(b.page, link);

  await expect(a.page.getByText("Sam já entrou.")).toBeVisible();
  await a.page.getByRole("button", { name: "Começar a responder" }).click();

  // Pessoa 2 envia primeiro e fica esperando.
  await responder(b.page, P2);
  await expect(b.page.getByText(/Aguardando Alex/)).toBeVisible();
  await responder(a.page, P1);

  // O resultado aparece sozinho nos dois aparelhos e é o mesmo.
  await expect(a.page.getByTestId("total")).toHaveText("Vocês têm 4 coisas em comum");
  await expect(b.page.getByTestId("total")).toHaveText("Vocês têm 4 coisas em comum");
  const ra = await textoResultado(a.page);
  const rb = await textoResultado(b.page);
  expect(ra).toEqual(rb);
  expect(ra).toContain("Os dois querem muito");
  expect(ra).toContain("Banho ou banheira juntos");
  expect(ra).toContain("Alex: fazer · Sam: receber"); // massagem: Alex faz, Sam recebe
  expect(ra).not.toContain("Na frente do espelho");
  expect(ra).toContain("No chuveiro");
  // Sexo oral: só a direção Alex → Sam combina.
  expect(ra).toContain("Sexo oral");
  expect(ra.match(/Sexo oral/g)).toHaveLength(1);
  await expect(a.page.getByText("Antes de começar")).toBeVisible();
  await expect(a.page.getByRole("button", { name: "Apagar tudo agora" })).toBeVisible();

  // Copiar lista.
  await a.page.getByRole("button", { name: "Copiar lista" }).click();
  await expect(a.page.getByRole("button", { name: "Lista copiada" })).toBeVisible();

  // Reenviar depois de travar: recusado pelo servidor.
  const cred1 = await lerCred(a.page);
  const recusa = await a.page.evaluate(async (c) => {
    const est = await (await fetch(`/api/sessao/${c.id}`, { headers: { Authorization: `Bearer ${c.token}` } })).json();
    const tamanho = Math.ceil(((12 + est.N * 32 + 1 + 16) * 4) / 3);
    const r = await fetch(`/api/sessao/${c.id}/a1`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ A1: "A".repeat(tamanho) }),
    });
    return { status: r.status, corpo: await r.json() };
  }, cred1);
  expect(recusa.status).toBe(409);
  expect(recusa.corpo.erro).toBe("travado");

  // Nova rodada: o outro é avisado.
  await a.page.getByRole("button", { name: "Refazer em nova rodada" }).click();
  await a.page.getByRole("button", { name: "Começar nova rodada" }).click();
  await expect(a.page.getByText(/^Parte 1 de \d+$/)).toBeVisible();
  await expect(b.page.getByTestId("aviso-rodada")).toContainText("Alex iniciou a rodada 2");
  const cred2 = await lerCred(a.page);
  expect(cred2.id).not.toBe(cred1.id);

  // Apagar tudo: a sessão some do servidor (e da tela do outro).
  await b.page.getByRole("button", { name: "Apagar tudo agora" }).click();
  await b.page.getByRole("button", { name: "Apagar tudo", exact: true }).click();
  await expect(b.page.getByText("Tudo apagado do servidor e deste aparelho.")).toBeVisible();
  for (const id of [cred1.id, cred2.id]) {
    const st = await a.page.evaluate(
      async ([i, t]) => (await fetch(`/api/sessao/${i}`, { headers: { Authorization: `Bearer ${t}` } })).status,
      [id, cred1.token] as const,
    );
    expect(st).toBe(404);
  }
  await expect(a.page.getByRole("heading", { name: "Esta rodada não existe mais" })).toBeVisible();
  expect(await lerCred(a.page)).toBeNull();

  // Página de privacidade.
  await a.page.goto("/privacidade");
  await expect(a.page.getByRole("heading", { name: "Como a privacidade funciona" })).toBeVisible();
  await expect(a.page).toHaveTitle("Match");

  expect(vigia.terceiros, "requisições a terceiros").toEqual([]);
  expect(vigia.csp, "violações de CSP").toEqual([]);
  await a.ctx.close();
  await b.ctx.close();
});

test("PIN local e desfoque em segundo plano", async ({ browser }) => {
  const vigia: Vigia = { terceiros: [], csp: [] };
  const { ctx, page } = await novoContexto(browser, vigia);
  await criarEConvidar(page);
  await page.getByRole("button", { name: "Proteger com PIN" }).click();
  await page.getByLabel("Novo PIN (4 a 8 números)").fill("2468");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("PIN ativado neste aparelho.")).toBeVisible();

  // Nova aba = nova sessão do navegador: pede o PIN.
  const outra = await ctx.newPage();
  await outra.goto("/s");
  await expect(outra.getByRole("heading", { name: "Digite seu PIN" })).toBeVisible();
  await outra.getByLabel("PIN").fill("1111");
  await outra.getByRole("button", { name: "Abrir" }).click();
  await expect(outra.getByText("PIN incorreto.")).toBeVisible();
  await outra.getByLabel("PIN").fill("2468");
  await outra.getByRole("button", { name: "Abrir" }).click();
  await expect(outra.getByRole("heading", { name: "Rodada criada" })).toBeVisible();

  // Desfoque quando a página fica oculta.
  await outra.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(outra.locator("html")).toHaveClass(/oculto/);
  expect(vigia.terceiros).toEqual([]);
  expect(vigia.csp).toEqual([]);
  await ctx.close();
});
