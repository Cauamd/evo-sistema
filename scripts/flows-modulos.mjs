// Onboarding, estoque, caixa, equipe e planos. Uso: node scripts/flows-modulos.mjs (com o app em BASE)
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
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });

// 1) cadastro → /bem-vindo
await page.goto(BASE + "/cadastro");
await page.fill("#name", "Paula Teste");
await page.fill("#business", "Salão da Paula");
await page.fill("#email", `paula${Date.now()}@teste.com`);
await page.fill("#phone", "14991234567");
await page.fill("#password", "Senha@1234");
await page.locator("label", { hasText: "Li e aceito" }).click();
await page.getByRole("button", { name: "Criar minha conta" }).click();
await page.waitForURL("**/bem-vindo", { timeout: 15000 });
check("cadastro leva ao /bem-vindo", true);
await page.getByRole("button", { name: "Continuar" }).click();
check("não avança sem escolher", await page.getByText("Escolha o tipo de trabalho.").isVisible());
await page.getByRole("radio", { name: /Beleza e saúde/ }).click();
await shot("01-bemvindo");
await page.getByRole("button", { name: "Continuar" }).click();
await page.getByRole("checkbox", { name: /No balcão/ }).click();
await page.getByRole("button", { name: "Continuar" }).click();
await page.getByRole("radio", { name: /4 ou mais/ }).click();
await page.getByRole("button", { name: "Continuar" }).click();
await page.getByRole("checkbox", { name: /Pagar a equipe/ }).click();
await page.getByRole("checkbox", { name: /Saber o lucro/ }).click();
await page.getByRole("button", { name: "Continuar" }).click();
await page.getByText("Montei o seu painel assim").waitFor();
check("resumo sugere Deluxe", await page.getByText("Deluxe", { exact: true }).isVisible());
await shot("02-resumo");
await page.getByRole("button", { name: "Ir para o meu painel" }).click();
await page.waitForURL("**/dashboard");
await page.evaluate(() => {
  const u = JSON.parse(localStorage.getItem("evo-ui"));
  u.state.tourOpen = false; u.state.tourDone = true;
  localStorage.setItem("evo-ui", JSON.stringify(u));
});
await page.reload();
await page.getByText("Para o seu negócio").waitFor();
const navText = await page.getByRole("navigation", { name: "Menu principal" }).innerText();
check("menu ordenado pelo perfil (Equipe antes de Funil)", navText.indexOf("Equipe") < navText.indexOf("Funil"));
check("vocabulário: Serviços no menu", navText.includes("Serviços"));
await shot("03-dashboard");

// 2) caixa + venda + estoque
await page.goto(BASE + "/caixa");
await page.getByRole("button", { name: "Abrir caixa" }).click();
await page.getByText("Lançamentos").waitFor();
check("caixa abriu", true);
await page.goto(BASE + "/vendas?nova=1");
const dlg = page.getByRole("dialog", { name: "Registrar venda" });
await dlg.waitFor();
await page.locator("#sale-customer").click();
await page.keyboard.type("Mariana");
await page.keyboard.press("Enter");
await page.getByRole("button", { name: "Produto da linha 1" }).click();
await page.keyboard.type("Esmalte");
await page.keyboard.press("Enter");
await page.getByLabel("Quantidade da linha 1").fill("3");
await page.selectOption("#sale-payment", "Dinheiro");
await dlg.getByRole("button", { name: "Registrar venda" }).click();
await page.getByText("Venda registrada").waitFor({ timeout: 5000 });
await page.goto(BASE + "/caixa");
check("venda caiu no caixa", await page.getByText(/Venda #\d+/).first().waitFor({ timeout: 5000 }).then(() => true, () => false));
await shot("04-caixa");
await page.getByRole("button", { name: "Fechar caixa" }).first().click();
await page.locator("#cx-count").fill("0");
check("mostra diferença no fechamento", await page.getByText(/Faltou|Sobrou|Bateu/).isVisible());
await shot("05-fechar");
await page.getByRole("dialog").getByRole("button", { name: "Fechar caixa" }).click();
await page.getByText("O caixa está fechado").waitFor();

await page.goto(BASE + "/estoque");
await page.getByText("Últimas movimentações").waitFor();
check("movimento de venda no estoque", await page.getByText(/Venda #\d+/).first().isVisible());
await shot("06-estoque");

// 3) venda sem saldo → ajustar
await page.goto(BASE + "/vendas?nova=1");
await dlg.waitFor();
await page.locator("#sale-customer").click();
await page.keyboard.type("Mariana");
await page.keyboard.press("Enter");
await page.getByRole("button", { name: "Produto da linha 1" }).click();
await page.keyboard.type("Máscara");
await page.keyboard.press("Enter");
await page.getByLabel("Quantidade da linha 1").fill("99");
await dlg.getByRole("button", { name: "Registrar venda" }).click();
check("bloqueia venda sem saldo com opção de ajustar", await dlg.getByRole("button", { name: "Ajustar estoque" }).waitFor({ timeout: 4000 }).then(() => true, () => false));
await page.keyboard.press("Escape");

// 4) equipe
await page.goto(BASE + "/equipe");
await page.getByText("Isto organiza e agenda pagamentos.").waitFor();
check("aviso legal visível", true);
await page.getByRole("button", { name: "Preparar pagamento" }).first().click();
await page.getByRole("dialog").getByRole("button", { name: "Colocar na agenda" }).click();
await page.getByText(/na agenda/).first().waitFor();
await page.getByRole("button", { name: "Pagar pela conta" }).first().click();
await page.getByRole("dialog", { name: "Aprovar pagamento" }).waitFor();
await shot("07-aprovar");
await page.fill("#ap-pass", "errada");
await page.getByRole("dialog").getByRole("button", { name: "Pagar" }).click();
check("senha errada não paga", await page.getByText("Senha incorreta.").waitFor({ timeout: 4000 }).then(() => true, () => false));
await page.fill("#ap-pass", "Senha@1234");
await page.getByRole("dialog").getByRole("button", { name: "Pagar" }).click();
await page.getByText(/Pagamento feito|O pagamento não passou/).waitFor({ timeout: 8000 });
check("aprovação concluída (pago ou falha simulada)", true);
await shot("08-resultado");
await page.keyboard.press("Escape");
await page.getByRole("tab", { name: /Funcionários/ }).click();
check("CPF mascarado", await page.getByText(/•••.•••/).first().waitFor({ timeout: 4000 }).then(() => true, () => false));

// 5) planos e bloqueio
await page.goto(BASE + "/planos");
check("Deluxe com selo", await page.getByText("Mais completo").isVisible());
await shot("09-planos");
await page.evaluate(() => {
  const u = JSON.parse(localStorage.getItem("evo-ui"));
  u.state.plan = "essencial";
  localStorage.setItem("evo-ui", JSON.stringify(u));
});
await page.reload();
await page.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: /Equipe/ }).click();
check("módulo travado abre 'Liberar este módulo'", await page.getByRole("dialog", { name: "Liberar este módulo" }).waitFor({ timeout: 4000 }).then(() => true, () => false));
await shot("10-lock");

// mobile
await page.setViewportSize({ width: 390, height: 844 });
await page.keyboard.press("Escape");
await page.goto(BASE + "/planos");
await shot("11-planos-mobile");
await page.evaluate(() => {
  const u = JSON.parse(localStorage.getItem("evo-ui"));
  u.state.plan = "teste";
  localStorage.setItem("evo-ui", JSON.stringify(u));
});
await page.goto(BASE + "/equipe");
await page.getByText("Isto organiza e agenda pagamentos.").waitFor();
await shot("12-equipe-mobile");

console.log(errors.length ? `ERROS NO CONSOLE:\n${[...new Set(errors)].join("\n")}` : "Sem erros no console");
await browser.close();
