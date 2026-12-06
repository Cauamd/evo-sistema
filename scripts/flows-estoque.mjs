// Avisos de estoque depois da venda. Uso: node scripts/flows-estoque.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3100";
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const check = (name, ok) => console.log(`${ok ? "PASS" : "FAIL"} ${name}`);

await page.goto(BASE + "/login");
await page.getByRole("button", { name: "Preencher" }).click();
await page.getByRole("button", { name: "Entrar", exact: true }).click();
await page.waitForURL("**/dashboard");
// estoques do seed: Etiqueta térmica 12 un., Caixa de papelão G 4 un., Fita adesiva 64 un.
await page.evaluate(() => {
  const u = JSON.parse(localStorage.getItem("evo-ui"));
  u.state.tourDone = true; u.state.tourOpen = false;
  localStorage.setItem("evo-ui", JSON.stringify(u));
});
const [a, b, c] = ["Etiqueta térmica 100×150 (rolo)", "Caixa de papelão G (40×30×20)", "Fita adesiva transparente 45mm"];

async function sell(lines) {
  await page.goto(BASE + "/vendas?nova=1");
  const dlg = page.getByRole("dialog", { name: "Registrar venda" });
  await dlg.waitFor();
  await page.locator("#sale-customer").click();
  await page.keyboard.type("Mariana");
  await page.keyboard.press("Enter");
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) await dlg.getByRole("button", { name: /Adicionar (item|produto|linha)/ }).click();
    await page.getByRole("button", { name: `Produto da linha ${i + 1}` }).click();
    await page.keyboard.type(lines[i][0]);
    await page.keyboard.press("Enter");
    await page.getByLabel(`Quantidade da linha ${i + 1}`).fill(String(lines[i][1]));
  }
  await dlg.getByRole("button", { name: "Registrar venda" }).click();
  await page.getByText("Venda registrada").waitFor({ timeout: 4000 });
  await page.waitForTimeout(1200);
}

await sell([["Etiqueta", 8], ["Caixa de papelão G", 4], ["Fita adesiva", 1]]);
check(`aviso de estoque baixo (${a}: 4 un.)`, await page.getByText(`Estoque baixo: ${a}`).isVisible());
check(`aviso de produto que acabou (${b})`, await page.getByText(`${b} acabou`).isVisible());
check(`sem aviso para produto com estoque ok (${c})`, (await page.getByText(new RegExp(`Estoque baixo: ${c}|${c} acabou`)).count()) === 0);
await page.screenshot({ path: "screenshots/estoque-avisos-1440.png" });
const tb = await page.locator("[data-sonner-toast]").first().boundingBox();
check("avisos no canto inferior direito", tb && tb.x > 900 && tb.y > 500);
check("aviso de “acabou” fica na frente", ((await page.locator("[data-sonner-toast][data-front=true]").textContent()) ?? "").includes(`${b} acabou`));
await page.locator("[data-sonner-toast]").first().hover();
await page.waitForTimeout(400);
await page.locator("[data-sonner-toast]", { hasText: `${b} acabou` }).getByRole("button", { name: "Ver produtos" }).click();
await page.waitForURL("**/produtos?filtro=sem");
check("“Ver produtos” abre filtro sem estoque", page.url().includes("filtro=sem"));
if (errors.length) console.log("erros:", [...new Set(errors)].slice(0, 5));
await browser.close();
