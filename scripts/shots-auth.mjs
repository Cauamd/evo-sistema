// Capturas e checagens das telas de acesso: node scripts/shots-auth.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3100";
const browser = await chromium.launch({ channel: process.env.CHANNEL ?? "chrome", headless: !process.env.HEADED, args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const ok = (c, m) => console.log(`${c ? "OK  " : "FALHOU"} ${m}`);
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(BASE + "/login");
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `screenshots/auth-login-${w}.png` });
  ok(await page.locator("iframe[title='Aura UI fluid background']").count() === 1, `[${w}] fundo fluid-field (iframe) presente`);
  const box = await page.locator(".glass").boundingBox();
  ok(box && Math.abs(box.x + box.width / 2 - w / 2) < 2, `[${w}] card centralizado (x=${box?.x.toFixed(0)}, w=${box?.width.toFixed(0)})`);
  const cardEl = await page.locator(".glass").elementHandle();
  // vai para o cadastro: mesmo nó do card (não remonta)
  const link = page.getByRole("link", { name: "Criar conta" });
  const lb = await link.boundingBox();
  await page.mouse.click(lb.x + lb.width / 2, lb.y + lb.height / 2);
  await page.waitForTimeout(120);
  ok(await page.locator("[class*='rounded-full'][style*='backdrop']").count() > 0, `[${w}] ondulação no clique`);
  await page.waitForTimeout(150);
  if (w === 1440) await page.screenshot({ path: `screenshots/auth-transicao-${w}.png` });
  await page.waitForURL("**/cadastro");
  await page.waitForTimeout(900);
  ok(await cardEl.evaluate((n) => n.isConnected), `[${w}] card persistiu (transformou, não remontou)`);
  ok(await page.getByText("Crie sua conta.").isVisible(), `[${w}] título do cadastro`);
  await page.screenshot({ path: `screenshots/auth-cadastro-${w}.png` });
  // voltar do navegador
  await page.goBack();
  await page.waitForURL("**/login");
  await page.waitForTimeout(700);
  ok(await page.getByText("Bem-vindo de volta.").isVisible(), `[${w}] botão voltar volta ao login`);
  // erro com shake
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForTimeout(300);
  ok(await page.getByText(/e-mail/i).count() > 0, `[${w}] validação aparece`);
  // login com saída animada
  await page.getByRole("button", { name: "Preencher" }).click();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/dashboard", { timeout: 15000 });
  ok(true, `[${w}] login leva ao dashboard`);
  if (errors.length) console.log(`[${w}] erros:`, [...new Set(errors)].slice(0, 6));
  await ctx.close();
}
// movimento reduzido: um quadro estático
const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
const rp = await rctx.newPage();
await rp.goto(BASE + "/login");
await rp.waitForTimeout(800);
await rp.getByRole("link", { name: "Criar conta" }).click();
await rp.waitForURL("**/cadastro");
ok(await rp.locator("[style*='backdrop']").count() === 0, "reduced-motion: sem ondulação");
await rctx.close();
await browser.close();
