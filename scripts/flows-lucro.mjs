// Fluxos de lucro, categoria "Outro…" e forma de pagamento. Uso: node scripts/flows-lucro.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3100";
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const results = [];
const check = (name, ok) => (results.push(`${ok ? "PASS" : "FAIL"} ${name}`), ok);
const shot = (n, full = false) => page.screenshot({ path: `screenshots/lucro-${n}.png`, fullPage: full });
const data = () => page.evaluate(() => JSON.parse(localStorage.getItem("evo-data") ?? "null")?.state);

await page.goto(BASE + "/login");
await page.getByRole("button", { name: "Preencher" }).click();
await page.getByRole("button", { name: "Entrar", exact: true }).click();
await page.waitForURL("**/dashboard");
await page.evaluate(() => {
  const u = JSON.parse(localStorage.getItem("evo-ui"));
  u.state.tourDone = true;
  localStorage.setItem("evo-ui", JSON.stringify(u));
});

// migração: dados v1 sem custo recomeçam com o exemplo novo
await page.evaluate(() => {
  const old = { version: 1, state: { version: 1, customers: [], suppliers: [], purchases: [], sales: [], counters: { sale: 1000, purchase: 500 }, products: [{ id: "p1", name: "Antigo", category: "Caixas", price: 2, stock: 1, priceHistory: [], createdAt: new Date().toISOString() }] } };
  localStorage.setItem("evo-data", JSON.stringify(old));
});
await page.reload();
await page.waitForTimeout(800);
const migrated = await data();
check("migração v1 → v2 recria dados com custo", migrated.products.every((p) => typeof p.cost === "number") && migrated.categories?.length === 7);

await page.goto(BASE + "/dashboard");
await page.waitForTimeout(1600);
check("KPI do mês mostra lucro", await page.getByText(/^Lucro$/).first().isVisible());
await shot("dashboard", true);
await page.getByRole("tab", { name: "Lucro" }).click();
await page.waitForTimeout(700);
check("alternância Faturamento | Lucro", await page.getByText("Lucro em cada mês").isVisible());

// produto com categoria nova
await page.goto(BASE + "/produtos?novo=1");
const dlg = page.getByRole("dialog", { name: "Novo produto" });
await dlg.waitFor();
await page.fill("#p-name", "Caderno kraft A5");
await page.selectOption("#p-cat", "__outro__");
await page.getByLabel("Nome da nova categoria").fill("Papelaria");
await page.fill("#p-cost", "5");
await page.fill("#p-price", "8");
await page.fill("#p-stock", "10");
await page.waitForTimeout(600);
const live = await dlg.textContent();
check("lucro ao vivo R$ 3,00 · 60%", live.includes("R$ 3,00") && live.includes("60%"));
check("lucro potencial R$ 30,00", live.includes("R$ 30,00"));
await shot("produto-form");
await page.fill("#p-price", "4");
await page.waitForTimeout(400);
check("aviso abaixo do custo", await dlg.getByText(/Vendendo abaixo do custo/).isVisible());
await shot("produto-prejuizo");
await page.fill("#p-price", "8");
await page.fill("#p-cost", "");
await page.waitForTimeout(200);
check("salvar desabilitado sem custo", await page.getByRole("button", { name: "Cadastrar produto" }).isDisabled());
await page.fill("#p-cost", "5");
await page.getByRole("button", { name: "Cadastrar produto" }).click();
await page.getByText("Produto cadastrado").waitFor({ timeout: 4000 });
let d = await data();
const novo = d.products.find((p) => p.name === "Caderno kraft A5");
check("categoria nova gravada na lista", d.categories.includes("Papelaria") && novo.category === "Papelaria" && novo.cost === 5);
await page.goto(BASE + "/produtos?novo=1");
await page.getByRole("dialog", { name: "Novo produto" }).waitFor();
check("Papelaria aparece no select", (await page.locator("#p-cat option").allTextContents()).includes("Papelaria"));
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
await shot("produtos");

// venda grava custo do momento
await page.goto(BASE + "/vendas?nova=1");
await page.getByRole("dialog", { name: "Registrar venda" }).waitFor();
await page.locator("#sale-customer").click();
await page.keyboard.type("Mariana");
await page.keyboard.press("Enter");
await page.getByRole("button", { name: "Produto da linha 1" }).click();
await page.keyboard.type("Caderno");
await page.keyboard.press("Enter");
await page.getByLabel("Quantidade da linha 1").fill("2");
await page.waitForTimeout(500);
const saleTxt = await page.getByRole("dialog", { name: "Registrar venda" }).textContent();
check("lucro da linha e total ao vivo (R$ 6,00 · 60%)", saleTxt.includes("R$ 6,00") && saleTxt.includes("60%") && saleTxt.includes("Lucro total"));
await shot("venda-form");
await page.getByRole("dialog", { name: "Registrar venda" }).getByRole("button", { name: "Registrar venda" }).click();
await page.getByText("Venda registrada").waitFor({ timeout: 4000 });
d = await data();
const sale = d.sales.find((s) => s.items.some((i) => i.productId === novo.id));
check("item vendido gravou unitCost 5", sale?.items[0].unitCost === 5);
await page.evaluate((id) => {
  const x = JSON.parse(localStorage.getItem("evo-data"));
  x.state.products.find((p) => p.id === id).cost = 7;
  localStorage.setItem("evo-data", JSON.stringify(x));
}, novo.id);
d = await data();
check("custo novo não muda venda antiga", d.sales.find((s) => s.id === sale.id).items[0].unitCost === 5);
await page.goto(BASE + "/vendas");
await page.waitForTimeout(900);
await shot("vendas");

// compra com forma de pagamento "Outro…" e parcelas
await page.goto(BASE + "/compras?nova=1");
const pd = page.getByRole("dialog", { name: "Registrar compra" });
await pd.waitFor();
await page.selectOption("#pf-pay", "Cartão de crédito");
check("cartão de crédito mostra parcelas", await page.locator("#pf-inst").isVisible());
await page.selectOption("#pf-pay", "__outro__");
await page.getByLabel("Nome da forma de pagamento").fill("Crediário da loja");
await page.locator("#pf-supplier").click();
await page.keyboard.type("Kraft");
await page.keyboard.press("Enter");
await page.getByLabel("Nome do item 1").fill("Sacola kraft P");
await page.getByLabel("Quantidade do item 1").fill("100");
await page.getByLabel("Valor unitário do item 1").fill("0,85");
await page.getByLabel("Produto do estoque para o item 1").selectOption({ label: "Sacola kraft com alça P" });
await page.getByText("Já recebi a mercadoria").click();
await page.waitForTimeout(300);
check("pergunta atualizar preço de compra", await pd.getByText(/Atualizar o preço de compra/).isVisible());
await shot("compra-form");
await pd.getByRole("button", { name: "Registrar compra" }).click();
await page.getByText("Compra registrada").waitFor({ timeout: 4000 });
d = await data();
check("forma nova gravada e custo atualizado", d.paymentMethods.includes("Crediário da loja") && d.products.find((p) => p.id === "p5").cost === 0.85);
await page.waitForTimeout(500);
await page.selectOption('select[aria-label="Filtrar por forma de pagamento"]', "Crediário da loja");
await page.waitForTimeout(400);
check("filtro por forma de pagamento", (await page.locator("main li").filter({ hasText: "Crediário da loja" }).count()) >= 1);
await shot("compras");

// relatórios
await page.goto(BASE + "/relatorio-vendas");
await page.waitForTimeout(1200);
check("relatório: lucro médio por venda", await page.getByText("Lucro médio por venda").isVisible());
await shot("relatorio-vendas");
await page.goto(BASE + "/relatorio-compras");
await page.waitForTimeout(900);
await page.getByRole("tab", { name: "Pagamento" }).click();
await page.waitForTimeout(800);
check("relatório compras por forma de pagamento", await page.getByText("Compras por forma de pagamento").isVisible());
await shot("relatorio-compras");

await page.goto(BASE + "/clientes/c1");
await page.waitForTimeout(1200);
check("cliente: lucro gerado", await page.getByText("Lucro gerado").isVisible());
await shot("cliente");

await page.goto(BASE + "/configuracoes");
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Renomear Papelaria" }).click();
await page.getByLabel("Novo nome para Papelaria").fill("Papelaria e escritório");
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
d = await data();
check("renomear categoria atualiza produto", d.products.find((p) => p.id === novo.id).category === "Papelaria e escritório");
await shot("config");

await page.goto(BASE + "/funil");
await page.waitForTimeout(900);
await shot("funil");

console.log(results.join("\n"));
if (errors.length) console.log("ERROS:", [...new Set(errors)].slice(0, 10));
await browser.close();
