# Evo — Sistema de gestão (front-end)

Front-end completo do SaaS **Evo** para pequenos negócios: dashboard, funil de clientes, vendas, clientes, produtos, fornecedores, compras, relatórios, planos e configurações. Tudo em pt-BR, sem back-end: os dados ficam no `localStorage` do navegador.

## Como rodar

Requisitos: Node.js 20.9+ (testado com Node 24).

```bash
npm install
npm run dev          # http://localhost:3000
```

Build de produção:

```bash
npm run build
npm start
```

## Login de demonstração

| E-mail | Senha |
|---|---|
| `demo@evo.com.br` | `evo12345` |

Na tela de login, o botão **Preencher** coloca esses dados para você. Também dá para criar uma conta nova em `/cadastro`: ela começa com dados de exemplo e abre o tour de boas-vindas.

## Rotas

| Rota | Módulo |
|---|---|
| `/login`, `/cadastro` | Autenticação |
| `/dashboard` | Visão geral: KPIs, vendas por mês, categorias, top produtos, últimas vendas, funil |
| `/funil` | Kanban (arrastar e soltar + seletor “Mover para…”) |
| `/vendas` | Registro de vendas com baixa de estoque |
| `/relatorio-vendas` | Relatório com período, gráficos, impressão e CSV |
| `/clientes`, `/clientes/[id]` | Cadastro (CPF/CNPJ, CEP via ViaCEP) e histórico de compras |
| `/produtos` | Produtos, preço e estoque |
| `/fornecedores` | Fornecedores e onde comprar cada item |
| `/compras` | Compras, contas a pagar e entrada no estoque |
| `/relatorio-compras` | Relatório de compras |
| `/planos` | Planos, “Só módulos”, FAQ e contato |
| `/configuracoes` | Perfil, troca de plano (demo), tour, dados |

## Lucro, categorias e formas de pagamento

- Todo produto tem **preço de compra (custo)** e **preço de venda**. Lucro % = lucro ÷ custo × 100 (ex.: compra R$ 5,00, vende R$ 8,00 → R$ 3,00 · 60%).
- As regras ficam em `lib/profit.ts`. Trocar `PROFIT_PERCENT_BASE` de `"cost"` para `"sale"` muda o sistema inteiro para margem sobre a venda.
- Cada item vendido grava o custo do momento (`unitCost`). Reajustar o custo depois não muda o lucro das vendas antigas.
- O lucro em R$ e % aparece junto do total vendido no dashboard, em vendas, no relatório, na página do cliente, no top produtos e no funil.
- **Categoria** (produtos) e **forma de pagamento** (compras) usam um select com “Outro…”. O texto escrito entra na lista e passa a aparecer nas próximas vezes. Em Configurações dá para renomear ou remover os que você criou.
- Ao receber uma compra, o sistema pergunta se o preço de compra do produto deve virar o valor pago.

## O que é simulado

- **Autenticação**: sessão salva no navegador, sem servidor. “Lembrar de mim” desligado deixa a sessão só nesta aba.
- **Dados**: tudo no `localStorage` (`evo-data`, `evo-auth`, `evo-ui`). Em Configurações dá para restaurar o exemplo ou começar do zero. Dados salvos por uma versão anterior (sem custo) são trocados pelo exemplo novo na primeira abertura.
- **Planos e pagamento**: não há cobrança. O seletor “Plano (demonstração)” em Configurações libera ou trava módulos para mostrar o comportamento.
- **WhatsApp**: os botões abrem `wa.me` com a mensagem pronta; nada é enviado pelo sistema.
- **Esqueci a senha**: só mostra a confirmação, nenhum e-mail sai.
- **Busca de CEP**: usa a API pública ViaCEP (precisa de internet); sem rede, o preenchimento continua manual.
- **Fonte**: a Evo Sans não estava disponível, então o projeto usa **Inter** como substituta (`--font-evo`). Para trocar, veja o comentário em `app/layout.tsx` (usar `next/font/local` com os arquivos da Evo Sans).
- **Logo**: o cubo foi recortado do brand book (`02 Logo.png`) sem redesenho, com `scripts/crop-logo.mjs` e `scripts/cut-bg.mjs`.

## Atalhos

- `Ctrl K` — busca e ações rápidas
- `[` — recolher ou abrir o menu lateral
- `Esc` — fechar janelas

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · Tailwind CSS 4 · framer-motion · recharts · @dnd-kit · zustand · react-hook-form + zod · cmdk · sonner · lucide-react.

## Scripts de verificação (Playwright)

Com o app rodando em `http://localhost:3100` (`npx next start -p 3100`):

```bash
node scripts/shots.mjs /dashboard /produtos   # capturas 1440 e 390 em screenshots/
node scripts/flows.mjs                        # testes de fluxo ponta a ponta
node scripts/flows-lucro.mjs                  # lucro, “Outro…”, forma de pagamento, migração
node scripts/flows-estoque.mjs                # avisos de estoque baixo / acabou depois da venda
node scripts/flows-avisos.mjs                 # excluir avisos do sininho, desfazer, limpar tudo
node scripts/shots-auth.mjs                   # login/cadastro: fundo fluido, card de vidro, transição (usa o Chrome instalado)
```

`flows.mjs` cobre: guarda de rota, validação de login, cadastro com tour, Ctrl+K, venda bloqueada por estoque, baixa de estoque, histórico do cliente, funil (seletor e arraste), atalho `[`, módulo travado por plano, checklist automático, orçamento por módulos no WhatsApp e saída.

## Telas de acesso (login e cadastro)

- `app/(auth)/layout.tsx` mantém o fundo e o card fixos; `/login` e `/cadastro` são só o conteúdo do card. Trocar de rota transforma o card em vez de remontá-lo.
- `components/ui/fluid-field.tsx`: componente fluid-field (shader aura-ui-fluid num iframe isolado; carrega three.js, Tailwind, GSAP e fontes por CDN, então precisa de internet). `components/brand/FluidField.tsx` o põe fixo atrás do card; `useFluid().pulse()` faz um clarão de brilho no iframe e `setSpeed` não tem efeito, porque o iframe não aceita controle de fora.
- `components/features/auth/AuthShell.tsx`: card liquid glass (classe `.glass` em `globals.css`), inclinação de até 4°, refração SVG `#liquid` só no Chromium. Ao ir para o cadastro (ou voltar), sai a ondulação no ponto do clique, o fundo pulsa e o card muda de altura com mola. Depois de entrar ou criar a conta, o card dissolve antes de abrir o painel.
