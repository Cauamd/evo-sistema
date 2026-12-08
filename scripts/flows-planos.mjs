// Página de planos, assinatura, ativação e limites. Uso: node scripts/flows-planos.mjs (app em BASE)
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3100";
const OUT = process.env.OUT ?? "scripts/out";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const check = (name, ok) => console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
const shot = (n, full = true) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: full });
const seen = (loc, t = 4000) => loc.waitFor({ timeout: t }).then(() => true, () => false);
const setUI = (patch) =>
  page.evaluate((p) => {
    const u = JSON.parse(localStorage.getItem("evo-ui"));
    Object.assign(u.state, p);
    localStorage.setItem("evo-ui", JSON.stringify(u));
  }, patch);

await page.goto(BASE + "/login");
await page.getByRole("button", { name: "Preencher" }).click();
await page.getByRole("button", { name: "Entrar", exact: true }).click();
await page.waitForURL("**/dashboard");
await setUI({ tourDone: true, tourOpen: false, plan: "teste" });

await page.goto(BASE + "/planos");
await page.getByText("Só no Deluxe").waitFor();
await page.waitForTimeout(1200);
await shot("p01-planos");
await page.locator(".plan-card--deluxe").screenshot({ path: `${OUT}/p01b-deluxe.png` });
const pills = await page.locator("span.whitespace-nowrap.rounded-full").evaluateAll((els) => els.filter((e) => !e.textContent.trim()).length);
check("sem pílula vazia", pills === 0);
check("Essencial grátis", await seen(page.getByText("Grátis para sempre").first()));
check("Completo mais popular", await seen(page.getByText("Mais popular")));
await page.getByRole("radio", { name: /Anual/ }).click();
check("preço anual com contagem (aria-live)", await seen(page.getByText("R$ 1.899/ano")));
check("tabela comparativa", await seen(page.getByRole("table")));
await page.getByRole("button", { name: "Estoque + Caixa" }).click();
check("linha expansível", await seen(page.getByText("Fechamento com diferença, inventário").first()));

await page.getByRole("button", { name: "Quero o Pro" }).click();
const dlg = page.getByRole("dialog", { name: /Boa escolha! Vamos liberar o Pro/ });
check("overlay de assinatura", await seen(dlg, 5000));
await page.waitForTimeout(1500);
await shot("p02-overlay", false);
await page.keyboard.press("Escape");
check("Esc fecha overlay", await dlg.waitFor({ state: "detached", timeout: 4000 }).then(() => true, () => false));

await page.getByRole("button", { name: "Quero o Pro" }).click();
await dlg.waitFor();
const wa = dlg.getByRole("link", { name: "Finalizar pelo WhatsApp" });
const href = await wa.getAttribute("href");
check("WhatsApp com plano e ciclo", href.startsWith("https://wa.me/5514991121573") && decodeURIComponent(href).includes("plano Pro da Evo no ciclo anual"));
const [popup] = await Promise.all([ctx.waitForEvent("page"), wa.click()]);
await popup.close();
check("menu mostra aguardando confirmação", await seen(page.getByText(/aguardando confirmação/i).first()));
await shot("p03-pendente", false);

await page.goto(BASE + "/configuracoes#ativar");
await page.fill("#act-code", "errado");
await page.getByRole("button", { name: "Ativar", exact: true }).click();
check("código errado recusado", await seen(page.getByText("Código não confere")));
await page.fill("#act-code", "EVO-PRO-ANUAL");
await page.getByRole("button", { name: "Ativar", exact: true }).click();
check("ativa o Pro com código", await seen(page.getByText("Plano Pro ativado")));

// limite do Essencial: registra vendas até bater as 15 do mês
await setUI({ plan: "essencial" });
const sale = page.getByRole("dialog", { name: "Registrar venda" });
const limit = page.getByRole("dialog", { name: "Você chegou ao limite do teste" });
let hit = false;
for (let i = 0; i < 17 && !hit; i++) {
  await page.goto(BASE + "/vendas?nova=1");
  await sale.waitFor();
  await page.locator("#sale-customer").click();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Produto da linha 1" }).click();
  await page.keyboard.type("Fita");
  await page.keyboard.press("Enter");
  await page.getByLabel("Quantidade da linha 1").fill("1");
  await sale.getByRole("button", { name: "Registrar venda" }).click();
  hit = await Promise.race([limit.waitFor({ timeout: 3000 }).then(() => true, () => false), page.getByText("Venda registrada").waitFor({ timeout: 3000 }).then(() => false, () => false)]);
  if (!hit) hit = await limit.isVisible();
}
check("modal de limite", hit);
await shot("p04-limite", false);
await limit.getByRole("button", { name: "Agora não" }).click();
check("formulário continua aberto (nada perdido)", await sale.isVisible());
await page.keyboard.press("Escape");

// recurso bloqueado abre "Liberar"
await page.goto(BASE + "/configuracoes");
await page.getByRole("button", { name: /Cobrança Pix, boleto e cartão/ }).click();
check("recurso travado abre Liberar com plano mínimo", await seen(page.getByRole("dialog", { name: "Liberar este recurso" }).getByText("Plano mínimo: Deluxe")));
await page.keyboard.press("Escape");

// Essencial: Começar grátis
await setUI({ plan: "teste" });
await page.goto(BASE + "/planos");
await page.getByRole("button", { name: "Começar grátis" }).click();
await page.waitForURL("**/dashboard", { timeout: 6000 });
check("Começar grátis entra no Essencial", (await page.evaluate(() => JSON.parse(localStorage.getItem("evo-ui")).state.plan)) === "essencial");

// mobile + reduced motion
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", storageState: await ctx.storageState() });
const mp = await m.newPage();
await mp.goto(BASE + "/planos");
await mp.getByText("Só no Deluxe").waitFor();
await mp.waitForTimeout(600);
await mp.screenshot({ path: `${OUT}/p05-mobile.png` });
await mp.getByRole("button", { name: "Quero o Deluxe" }).scrollIntoViewIfNeeded();
await mp.getByRole("button", { name: "Quero o Deluxe" }).click();
await mp.getByRole("dialog").waitFor();
check("reduced-motion sem confete", (await mp.locator("canvas").count()) === 0);
await mp.screenshot({ path: `${OUT}/p06-mobile-overlay.png` });
await m.close();

console.log(errors.length ? `ERROS NO CONSOLE:\n${[...new Set(errors)].join("\n")}` : "Sem erros no console");
await browser.close();
