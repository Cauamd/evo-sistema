// Testes de fluxo ponta a ponta (Playwright). Uso: node scripts/flows.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3100";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const results = [];
const check = (name, ok) => (results.push(`${ok ? "PASS" : "FAIL"} ${name}`), ok);
const shot = (n) => page.screenshot({ path: `screenshots/flow-${n}.png` });

// 1. guard
await page.goto(BASE + "/vendas");
await page.waitForURL(/\/login/, { timeout: 8000 });
check("rota protegida redireciona para /login", page.url().includes("/login"));

// 2. login inválido
await page.getByRole("button", { name: "Entrar", exact: true }).click();
check("validação zod no login", await page.getByText("Digite seu e-mail").waitFor({ timeout: 3000 }).then(() => true, () => false));
await page.fill("#email", "demo@evo.com.br");
await page.fill("#password", "errada123");
await page.getByRole("button", { name: "Entrar", exact: true }).click();
await page.getByText("Senha incorreta").waitFor({ timeout: 5000 });
check("senha errada mostra erro claro", true);

// 3. cadastro
await page.goto(BASE + "/cadastro");
await page.fill("#name", "Maria Souza");
await page.fill("#business", "Doces da Maria");
await page.fill("#email", `maria${Date.now()}@teste.com`);
await page.fill("#phone", "14991121573");
check("máscara de telefone", (await page.inputValue("#phone")) === "(14) 99112-1573");
await page.fill("#password", "Senha@Forte9");
check("medidor de força", await page.getByText("Força da senha").isVisible());
await page.getByText("Li e aceito").click();
await page.getByRole("button", { name: "Criar minha conta" }).click();
await page.waitForURL("**/dashboard", { timeout: 10000 });
await page.getByRole("dialog", { name: "Tour de boas-vindas" }).waitFor({ timeout: 5000 });
check("tour abre após cadastro", true);
await page.waitForTimeout(500);
await shot("tour1");
await page.getByRole("button", { name: "Próximo" }).click();
await page.waitForTimeout(700);
await shot("tour2");
await page.getByRole("button", { name: "Pular", exact: true }).click();
await page.waitForTimeout(500);
check("tour fecha ao pular", !(await page.getByRole("dialog", { name: "Tour de boas-vindas" }).isVisible()));

// 4. command menu
await page.keyboard.press("Control+k");
await page.getByPlaceholder("Buscar página, cliente, produto ou ação…").fill("mariana");
await page.waitForTimeout(300);
await shot("cmdk");
await page.keyboard.press("Enter");
await page.waitForURL(/\/clientes\/c\d+/, { timeout: 8000 });
check("Ctrl+K busca cliente e abre", true);

// 5. venda: bloqueia estoque insuficiente
await page.goto(BASE + "/vendas?nova=1");
await page.getByRole("dialog", { name: "Registrar venda" }).waitFor();
await page.locator("#sale-customer").click();
await page.keyboard.type("Juliana");
await page.keyboard.press("Enter");
await page.getByRole("button", { name: "Produto da linha 1" }).click();
await page.keyboard.type("papelão G");
await page.keyboard.press("Enter");
await page.getByLabel("Quantidade da linha 1").fill("10");
await page.waitForTimeout(200);
check("aviso ao vivo de estoque", await page.getByText("Restam 4 un. de Caixa de papelão G").first().isVisible());
await page.getByRole("dialog", { name: "Registrar venda" }).getByRole("button", { name: "Registrar venda" }).click();
await page.waitForTimeout(700);
await shot("venda-bloqueada");
check("venda bloqueada por estoque", await page.getByRole("alert").filter({ hasText: "Restam 4 un." }).isVisible());
await page.getByLabel("Quantidade da linha 1").fill("2");
await page.getByRole("button", { name: "Adicionar produto" }).click();
await page.getByRole("button", { name: "Produto da linha 2" }).click();
await page.keyboard.type("fita");
await page.keyboard.press("Enter");
await page.getByLabel("Quantidade da linha 2").fill("3");
await page.waitForTimeout(500);
await shot("venda-form");
await page.getByRole("dialog", { name: "Registrar venda" }).getByRole("button", { name: "Registrar venda" }).click();
await page.getByText("Venda registrada").waitFor({ timeout: 5000 });
check("venda registrada com toast", true);
const stock = await page.evaluate(() => JSON.parse(localStorage.getItem("evo-data")).state.products.find((p) => p.id === "p3").stock);
check(`estoque baixou (Caixa G: ${stock})`, stock === 2);

// 6. histórico do cliente com itens
await page.goto(BASE + "/clientes/c4");
await page.waitForTimeout(900);
check("histórico mostra preço unitário", await page.getByText("Preço unit.").first().isVisible());

// 7. funil: mover por seletor e por arraste
await page.goto(BASE + "/funil");
await page.waitForTimeout(900);
const sel = page.getByRole("combobox", { name: /Mover Larissa Gomes para/ });
await sel.selectOption("andamento");
await page.waitForTimeout(500);
check("mover via seletor", (await page.evaluate(() => JSON.parse(localStorage.getItem("evo-data")).state.customers.find((c) => c.name === "Larissa Gomes").stage)) === "andamento");
await page.waitForTimeout(800);
const card = page.getByRole("button", { name: /^Doces da Lu, etapa/ });
const target = page.getByRole("region", { name: "Coluna Finalizado" });
await page.evaluate(() => window.scrollTo(0, 0));
await card.scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
const cb = await card.boundingBox();
const tb = await target.boundingBox();
await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height - 30);
await page.mouse.down();
await page.mouse.move(cb.x + 60, cb.y + 30, { steps: 5 });
await page.mouse.move(tb.x + tb.width / 2, Math.min(Math.max(tb.y + 120, 80), 820), { steps: 15 });
await shot("funil-arrastando");
await page.mouse.up();
await page.waitForTimeout(600);
await shot("funil-finalizado");
check("arrastar para Finalizado", (await page.evaluate(() => JSON.parse(localStorage.getItem("evo-data")).state.customers.find((c) => c.name === "Doces da Lu").stage)) === "finalizado");
check("toast pós-finalizar", await page.getByText("Cliente finalizado. Que tal registrar a venda?").isVisible());

// 8. sidebar recolhe com [
await page.keyboard.press("[");
await page.waitForTimeout(600);
await shot("sidebar-recolhida");
check("atalho [ recolhe sidebar", (await page.evaluate(() => JSON.parse(localStorage.getItem("evo-ui")).state.sidebarCollapsed)) === true);
await page.keyboard.press("[");

// 9. plano travado
await page.goto(BASE + "/configuracoes");
await page.getByRole("radio", { name: "Essencial" }).click();
await page.getByRole("link", { name: "Funil de clientes" }).click();
await page.getByRole("dialog", { name: /Este módulo faz parte do plano Pro/ }).waitFor({ timeout: 4000 });
await shot("modulo-travado");
check("módulo travado abre modal", true);
await page.keyboard.press("Escape");
await page.getByRole("radio", { name: "Teste grátis" }).click();

// 10. checklist marcou produto? (cadastro de produto)
await page.goto(BASE + "/produtos?novo=1");
await page.getByRole("dialog", { name: "Novo produto" }).waitFor();
await page.fill("#p-name", "Caixa teste");
await page.fill("#p-cost", "1,20");
await page.fill("#p-price", "2,50");
await page.fill("#p-stock", "30");
await page.getByRole("button", { name: "Cadastrar produto" }).click();
await page.getByText("Produto cadastrado").waitFor({ timeout: 4000 });
const ob = await page.evaluate(() => JSON.parse(localStorage.getItem("evo-ui")).state.onboarding);
check(`checklist marca sozinho ${JSON.stringify(ob)}`, ob.produto && ob.venda);

// 11. planos: só módulos
await page.goto(BASE + "/planos");
await page.getByRole("tab", { name: "Só módulos" }).click();
await page.getByRole("checkbox", { name: /^Vendas/ }).click();
await page.getByRole("checkbox", { name: /^Clientes/ }).click();
await page.waitForTimeout(400);
await shot("planos-modulos");
const href = await page.getByRole("link", { name: "Pedir orçamento no WhatsApp" }).getAttribute("href");
check("WhatsApp com módulos escolhidos", href.includes("wa.me/5514991121573") && decodeURIComponent(href).includes("Vendas, Clientes"));

// 12. sair
await page.goto(BASE + "/dashboard");
await page.getByRole("button", { name: "Sair da conta" }).first().click();
await page.waitForURL((u) => u.pathname === "/login");
check("sair limpa sessão", true);

console.log(results.join("\n"));
if (errors.length) console.log("ERROS:", [...new Set(errors)].slice(0, 10));
await browser.close();
