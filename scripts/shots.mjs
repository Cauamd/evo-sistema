// Capturas com Playwright: node scripts/shots.mjs [rota1 rota2 ...]
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3100";
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ["/dashboard"];
const sizes = (process.env.SIZES ?? "1440x900,390x844").split(",").map((s) => s.split("x").map(Number));
const browser = await chromium.launch();
for (const [w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: process.env.RM ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(BASE + "/login");
  if (process.env.SHOT_LOGIN) await page.waitForTimeout(900), await page.screenshot({ path: `screenshots/login-${w}.png`, fullPage: true });
  await page.getByRole("button", { name: "Preencher" }).click();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/dashboard", { timeout: 15000 });
  await page.evaluate(() => {
    const ui = JSON.parse(localStorage.getItem("evo-ui") || "{}");
    ui.state = { ...(ui.state || {}), tourDone: true, tourOpen: false }; localStorage.setItem("evo-ui", JSON.stringify(ui));
  }).catch(() => {});
  for (const r of routes) {
    await page.goto(BASE + r);
    await page.waitForTimeout(1800);
    const name = r.replace(/[/?=&]/g, "_").replace(/^_/, "") || "root";
    await page.screenshot({ path: `screenshots/${name}-${w}.png`, fullPage: !process.env.NOFULL });
  }
  if (errors.length) console.log(`[${w}] erros:`, [...new Set(errors)].slice(0, 8));
  await ctx.close();
}
await browser.close();
console.log("ok");
