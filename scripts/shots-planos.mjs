// Screenshots de conferência: hover dos cards, cantos e overlay em alturas pequenas.
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3100";
const OUT = "scripts/out";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
await page.goto(BASE + "/login");
await page.getByRole("button", { name: "Preencher" }).click();
await page.getByRole("button", { name: "Entrar", exact: true }).click();
await page.waitForURL("**/dashboard");
await page.evaluate(() => {
  const u = JSON.parse(localStorage.getItem("evo-ui"));
  Object.assign(u.state, { tourDone: true, tourOpen: false, plan: "teste" });
  localStorage.setItem("evo-ui", JSON.stringify(u));
});
await page.goto(BASE + "/planos");
await page.getByText("Só no Deluxe").waitFor();
await page.waitForTimeout(1200);
const cards = page.locator(".plan-card");
const out = [];
for (let i = 0; i < 4; i++) {
  const c = cards.nth(i);
  await c.scrollIntoViewIfNeeded();
  const before = await c.evaluate((e) => getComputedStyle(e).transform);
  await c.hover({ position: { x: 40, y: 40 } });
  await page.waitForTimeout(350);
  const st = await c.evaluate((e) => ({ t: getComputedStyle(e).transform, s: getComputedStyle(e).boxShadow, r: getComputedStyle(e).borderRadius }));
  out.push({ i, before, ...st });
  await c.screenshot({ path: `${OUT}/h${i}-hover.png` });
  await page.mouse.move(0, 0);
}
console.log(JSON.stringify(out, null, 1));
for (const w of [360, 768, 1280]) {
  await page.setViewportSize({ width: w, height: 900 });
  await page.waitForTimeout(400);
  const d = page.locator(".plan-card--deluxe");
  await d.evaluate((e) => e.scrollIntoView({ block: "center", inline: "center" }));
  await page.waitForTimeout(300);
  await d.screenshot({ path: `${OUT}/c-deluxe-${w}.png` });
}
await page.setViewportSize({ width: 1280, height: 900 });
await page.goto(BASE + "/planos");
for (const h of [600, 700, 900]) {
  await page.setViewportSize({ width: h === 600 ? 390 : 1280, height: h });
  await page.getByRole("button", { name: "Quero o Pro" }).scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Quero o Pro" }).click();
  await page.getByRole("dialog", { name: /Boa escolha/ }).waitFor();
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${OUT}/o-${h}.png` });
  const cube = await page.locator('[role="dialog"] img').first().boundingBox();
  console.log(h, "cubo", cube && Math.round(cube.y), "fechar visível", await page.getByRole("button", { name: "Fechar" }).isVisible());
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
}
await browser.close();
