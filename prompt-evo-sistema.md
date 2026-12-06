# PROMPT PARA O CLAUDE CODE: Sistema de gestão Evo (somente front-end)

Você é um engenheiro front-end sênior com olho de designer de produto. Construa o **front-end completo** do sistema de gestão da **Evo** (SaaS para MEIs e pequenos empreendedores) em **Next.js**. Não existe back-end: tudo funciona com dados de exemplo e persistência local. Capriche no acabamento, na fluidez e nas animações. Este é um produto que será vendido, então o resultado precisa parecer pronto, não um protótipo.

---

## 0. Referências (leia antes de começar)

1. **Layout de referência:** `referencia/quantro.png` (dashboard "Quantro"). Reproduza a estrutura: casca escura com sidebar, barra superior com busca, seletor de período, sino e usuário, painel principal arredondado, cartões de KPI com mini-gráfico, gráfico de linha em área, gráfico de rosca com legenda, tabelas e listas, e o cartão "Upgrade to Pro" no rodapé da sidebar. **A logo da Quantro sai; entra a logo da Evo. As cores laranja da Quantro saem; entram as cores da Evo (seção 2).**
2. **Brand book da Evo:** `C:\Temp\videos\motion\indentidade\Evo — Brand Book-png\` (arquivos 01 Conceito, 02 Logo, 03 Cores, 04 Tipografia, 05 Elementos gráficos, 07 Aplicações). Abra e leia todos. Eles mandam sobre qualquer decisão visual.
3. **Logo:** procure na pasta `C:\Temp\videos\motion\indentidade\` um arquivo isolado da logo (SVG ou PNG com fundo transparente) e da fonte **Evo Sans**. Copie para `public/brand/` e `public/fonts/`. Se não houver logo isolada, recorte o cubo do arquivo `02 Logo.png` (versão "Horizontal" e "Ícone"). Nunca redesenhe, distorça, gire ou troque as cores da logo.
4. **Sobre a Evo:** vende sistemas de gestão por módulos para MEIs. WhatsApp (14) 99112-1573, e-mail evo.com.br@gmail.com, Instagram @evo_sistemas. A landing page é um projeto separado; aqui só existe o sistema (botão da landing aponta para `/login`).

---

## 1. Stack

- **Next.js 14+ (App Router), TypeScript, Tailwind CSS**
- **framer-motion** (animações e transições de layout), **recharts** (gráficos), **@dnd-kit** (arrastar no funil), **zustand** com `persist` (dados no `localStorage`), **react-hook-form + zod** (formulários), **lucide-react** (ícones, `strokeWidth={1.75}`), **sonner** (toasts), **cmdk** (paleta de comandos)
- Fontes: **Evo Sans** (400, 500, 600, 700) via `next/font/local`, fallback Inter; **IBM Plex Mono** (400, 500) via `next/font/google` para dados e etiquetas
- Tudo em **pt-BR** (datas, moeda `R$ 1.234,56`, máscaras de CPF, CNPJ, CEP e telefone)
- Nada de back-end. Crie uma camada `lib/store/*` com a mesma forma que uma API teria (funções `list`, `create`, `update`, `remove`), para trocar por API depois sem reescrever as telas.

---

## 2. Identidade visual (siga à risca)

### Cores (tokens no Tailwind e em CSS variables)
| Token | Hex | Uso |
|---|---|---|
| `base` | `#0A0B1E` | fundo da casca, texto sobre coral |
| `surface-1` | `#12143A` | cards, painéis, navbar |
| `surface-2` | `#1B1E4A` | inputs, hover de card |
| `border-strong` | `#2B3062` | contornos de foco e divisões fortes |
| `indigo` | `#363B6C` | cor da marca, blocos de destaque |
| `lavanda-clara` | `#EAEDFE` | texto principal no escuro; fundo do painel principal |
| `lavanda-suave` | `#C6C9E7` | texto secundário, ícones |
| `lavanda-decorativa` | `#A8A3E3` | detalhes, links, foco, gradientes |
| `coral` | `#FF8A4C` | **somente o CTA principal de cada tela** |
| `coral-hover` / `coral-press` | `#FF9D68` / `#E8733A` | estados do CTA |
| `sucesso` | `#5FD3A0` | confirmações, valores positivos |
| `aviso` | `#F5C451` | atenção, vencimentos, estoque baixo |
| `erro` | `#FF6B7A` | falhas, valores negativos |
| `info` | `#8FA8FF` | dicas e avisos neutros |

Regras de uso:
- Proporção 60% base e superfícies, 30% índigo e lavandas, 10% coral.
- **Coral só em botão de ação principal** (um por tela: "Registrar venda", "Salvar", "Criar conta"). Nunca em título, ícone, borda, gráfico ou ícone decorativo. Texto sobre coral é sempre `#0A0B1E`, nunca branco.
- Bordas e divisões: `rgba(168,163,227,.16)`; hover `.32`; foco 2px `#A8A3E3` com anel de 3px a 25%.
- Gradiente da marca (só em destaques): `135deg, #5F63F2 → #A39FFF → #F1EFFF`. Superfície em destaque: `180deg, #1B1E4A → #12143A`. Aurora de fundo: radial índigo a 55% no topo, dissolvendo no fundo (login, cadastro, planos).
- **Glow** da logo: `0 0 24px rgba(105,109,255,.55), 0 0 64px rgba(105,109,255,.35)`. No máximo **2 elementos com glow por tela**, nunca em botão coral.
- Padrões permitidos: grade de pontos (20px) e grade de linhas (32px, 10%) em fundos; grade isométrica só pontual (login).

### Estrutura de tela (igual à referência, na paleta Evo)
- **Casca:** fundo `#0A0B1E`, sidebar escura à esquerda, topbar escura.
- **Painel principal:** grande, canto `28px`, fundo **Lavanda Clara `#EAEDFE`** (tema claro previsto no brand book, contraste AAA com Indigo `#363B6C`), cards brancos `#FFFFFF` com borda `rgba(54,59,108,.10)`.
- **Card de KPI em destaque** (o primeiro, como o preto da referência): fundo `#0A0B1E` → `#12143A`, texto Lavanda Clara. Os outros KPIs em cards claros.
- **Gráficos:** em tons de índigo e lavanda. Linha principal `#5F63F2`, área com gradiente para transparente, rosca em escala `#363B6C`, `#5F63F2`, `#A8A3E3`, `#C6C9E7`, `#EAEDFE`. Positivo `#5FD3A0` (use versão escurecida `#1F9D6B` para texto sobre fundo claro, para manter contraste), negativo `#FF6B7A` (`#D93A4C` sobre claro).
- **Raios:** `6px` tags; `10px` inputs e botões; `14px` dropdowns; `20px` cards; `28px` painéis e modais; `999px` pílulas e avatares.
- **Sombras:** `sm 0 1px 2px rgba(0,0,0,.4)`, `md 0 8px 24px rgba(0,0,0,.45)`, `lg 0 24px 60px rgba(0,0,0,.55)` na casca; no painel claro use versões suaves em índigo.

### Tipografia (Evo Sans + mono)
- Número de destaque 56/56, peso 400, tracking −4%. H1 56/58 (400, −4%). H2 40/44 (400, −3,5%). H3 28/34 (500, −2%). H4 22/29 (500, −1,5%). H5 18/25 (600, −1%). H6 14/20 (600). Corpo grande 20/32, corpo 16/26, legenda 13/19 (+1%), botão 15/15 (500, +1%). Em telas ≤ 640px reduza Número, H1 e H2 em ~20%.
- **Títulos em dois tons** (só ≥ 24px, sempre peso 400): primeira linha em Lavanda Clara; complemento em Lavanda Suave a 55% de opacidade. No painel claro, primeira parte `#0A0B1E`, complemento `#363B6C` a 60%.
- **IBM Plex Mono** só para: etiquetas de seção entre colchetes (`[02] Estoque`, 12px, +2% de tracking, borda fina), quantidades e unidades (`18 un.`), códigos, valores em tabelas e notas técnicas. Nunca em títulos nem em texto corrido.
- Ícones de linha, grade de 24px, traço 1,75px, pontas arredondadas, sem preenchimento. Cor padrão Lavanda Suave; ativo em Lavanda Clara. **Nunca coral.**

### Logo
- Sidebar aberta: versão **horizontal** (cubo + "Evo" em Evo Sans Bold, tracking −4%). Sidebar recolhida e favicon: **só o cubo**. Login e cadastro: cubo grande com glow (um dos 2 glows permitidos).
- Sobre fundo claro use a versão monocromática escura `#0A0B1E`. Respeite a área de proteção (1/3 da altura do cubo) e o tamanho mínimo (ícone 24px, horizontal 96px).
- Não use outra fonte no "Evo", não adicione sombras, contornos ou efeitos.

---

## 3. Fluxo e rotas

```
/login            Entrar
/cadastro         Criar conta
/(app)/dashboard
/(app)/funil
/(app)/vendas
/(app)/relatorio-vendas
/(app)/clientes
/(app)/clientes/[id]
/(app)/produtos
/(app)/fornecedores
/(app)/compras
/(app)/relatorio-compras
/(app)/planos     (Virar Pro)
/(app)/configuracoes  (perfil, dados da empresa, sair)
```

- **Autenticação simulada:** `/login` e `/cadastro` gravam a sessão no `localStorage` (zustand persist). Todas as rotas `(app)` ficam atrás de um guard que redireciona para `/login`. Raiz `/` redireciona para `/dashboard` ou `/login`. "Sair" na sidebar limpa a sessão.
- **Login:** e-mail, senha (com botão mostrar/ocultar), "Lembrar de mim", link "Esqueci a senha" (abre modal simulado), CTA coral "Entrar". Validação com zod e mensagens claras. Estado de carregamento de ~900ms no botão.
- **Cadastro:** nome, nome do negócio, e-mail, telefone (máscara), senha com medidor de força, aceite dos termos, CTA coral "Criar minha conta". Ao concluir, vai para o dashboard com **tour de boas-vindas** (seção 6).
- **Layout das telas de acesso (login e cadastro):** tela cheia com **fundo fluido animado** e **um único card de "liquid glass" centralizado** (horizontal e vertical). Nada de duas colunas. Detalhes na subseção "Fundo fluido e card liquid glass" logo abaixo.

#### Fundo fluido e card liquid glass (login e cadastro)

**Estrutura:** crie `app/(auth)/layout.tsx` com o fundo e o card persistentes. `/login` e `/cadastro` são apenas o conteúdo de dentro do card. Assim, ao trocar de rota, **o card não é remontado: ele se transforma** (seção "Animação ao ir para o cadastro").

**1. Fundo fluido (`components/brand/FluidField.tsx`)**
- Baseado no componente `fluid-field` de referência (shader WebGL de ruído simplex em tela cheia), **mas sem `iframe`, sem scripts de CDN e sem Tailwind CDN**: implemente como um `<canvas>` fixo (`position: fixed; inset: 0; z-index: 0; pointer-events: none`) com WebGL puro ou `three` (import dinâmico, só no cliente). Reaproveite o fragment shader original do `aura-ui-fluid` (função `snoise`, `beam`, `glow`), trocando só as cores e o tempo:
```glsl
uniform float u_time;       // tempo acumulado no JS: t += dt * speed
uniform vec2  u_resolution;
uniform float u_boost;      // 0..1, pulso do clique em "Criar conta"
// ... snoise() igual ao original ...
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  uv.x *= u_resolution.x / u_resolution.y;
  vec3 baseColor = vec3(0.039, 0.043, 0.118);                // #0A0B1E
  vec2 st = uv * 0.7;
  st += vec2(snoise(st + u_time * 0.05), snoise(st - u_time * 0.05)) * 0.3;
  float beam = smoothstep(0.1, 0.8, snoise(vec2(st.x + st.y * 1.5 - u_time * 0.15, u_time * 0.02)));
  vec3 indigo   = vec3(0.330, 0.350, 0.850);                 // ~ #5459D9 (índigo vivo)
  vec3 lavanda  = vec3(0.659, 0.639, 0.890);                 // #A8A3E3
  vec3 glow = mix(indigo, lavanda, snoise(uv * 1.5 + u_time * 0.1) * 0.5 + 0.5);
  glow = mix(glow, vec3(0.373, 0.388, 0.949), u_boost * 0.6); // clarão no clique
  gl_FragColor = vec4(baseColor + glow * beam * (0.55 + 0.35 * u_boost), 1.0);
}
```
- **Só cores da marca:** fundo `#0A0B1E`, luz em índigo e lavanda. **Sem coral, sem roxo/rosa/azul fora da paleta.** Ajuste a intensidade olhando uma captura: o fundo precisa ficar **escuro o bastante** para o texto em Lavanda Clara manter contraste AAA.
- Por cima do canvas: camada de **grão** (`opacity .06`, `mix-blend-mode: overlay`) e a **grade isométrica** do brand book a 8% de opacidade (uso pontual permitido nas telas de acesso).
- Desempenho: `devicePixelRatio` limitado a 1.5; em telas ≤ 768px renderizar a 0.5x e escalar; **pausar** o `requestAnimationFrame` com a aba oculta (`visibilitychange`); limpar contexto no unmount. Com `prefers-reduced-motion`, renderizar **um quadro estático**. Se WebGL não estiver disponível, usar fallback em CSS (aurora radial índigo a 55% no topo sobre `#0A0B1E`).
- Controle exposto por um contexto: `useFluid().pulse()` (anima `u_boost` 0→1→0 em ~900ms) e `setSpeed(n)` (acelera o tempo por ~1,2s).

**2. Card liquid glass (`components/brand/GlassCard.tsx`)**
- Centralizado: `min-h-dvh grid place-items-center`, largura `min(92vw, 440px)`, raio **28px** (xl do brand book). Dentro: cubo da Evo com glow (**um dos 2 glows permitidos**; o card é o segundo), título em dois tons, campos, CTA coral. Abaixo do card, fora dele, as 3 frases da Evo que trocam sozinhas, em Lavanda Suave.
- Efeito de vidro líquido:
```css
.glass {
  position: relative; border-radius: 28px; padding: 36px;
  background: linear-gradient(135deg, rgba(234,237,254,.14), rgba(168,163,227,.05));
  backdrop-filter: blur(22px) saturate(1.6);
  -webkit-backdrop-filter: blur(22px) saturate(1.6);
  border: 1px solid rgba(234,237,254,.26);
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.35),
    inset 0 -1px 0 rgba(168,163,227,.18),
    inset 0 0 40px rgba(168,163,227,.08),
    0 24px 60px rgba(0,0,0,.55);
}
/* brilho especular que acompanha o mouse (variáveis --mx e --my atualizadas no pointermove) */
.glass::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  background: radial-gradient(420px circle at var(--mx,30%) var(--my,0%), rgba(255,255,255,.16), transparent 55%);
}
/* aresta luminosa (borda com gradiente) */
.glass::after {
  content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px; pointer-events: none;
  background: linear-gradient(135deg, rgba(255,255,255,.5), rgba(168,163,227,.05) 40%, rgba(168,163,227,.25));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude;
}
```
- **Refração líquida (Chromium):** um `<svg>` oculto com filtro `#liquid` (`feTurbulence` baixa frequência + `feDisplacementMap` com `scale` ~14) aplicado via `backdrop-filter: url(#liquid) blur(22px) saturate(1.6)` dentro de `@supports`. Em Safari e Firefox, que não suportam, cai automaticamente no vidro fosco acima. A superfície do card "respira": o `scale` do deslocamento oscila devagar (±3) e o card tem uma leve inclinação 3D (máx. 4°) seguindo o mouse; desligar ambos em `prefers-reduced-motion` e em toque.
- **Legibilidade:** inputs em `rgba(18,20,58,.55)` com borda `rgba(168,163,227,.16)`, foco `#A8A3E3` 2px com anel de 3px a 25%. Texto principal Lavanda Clara. O botão **coral é sólido e sem glow**, texto `#0A0B1E`.

**3. Animação ao ir para o cadastro**
Ao clicar em **"Criar conta"** (no login) ou **"Já tenho conta"** (no cadastro), acontece uma sequência única de ~700ms:
1. **Ondulação líquida** nasce no ponto do clique: um anel de vidro (círculo com `backdrop-filter` e borda clara) que se expande e some, `ease-out`.
2. **O fundo reage:** `useFluid().pulse()` e `setSpeed` por ~1,2s (o fluido acelera e clareia um instante, depois volta ao normal).
3. **O card se transforma** (framer-motion `layout`): a altura anima suavemente até o tamanho do cadastro (que tem mais campos), com leve "gota" (`scaleX 1.02 → 1`, mola `stiffness 220, damping 22`). A mudança de rota usa `AnimatePresence mode="wait"` dentro do card: o conteúdo antigo sai com blur + deslocamento curto, o novo entra com os **campos em cascata** (stagger 50ms).
4. O **cubo da Evo permanece parado**: não gira, não inclina, não muda de cor (regra do brand book). Só o glow pulsa uma vez.
5. Título em dois tons troca com animação de máscara (de baixo para cima): "Bem-vindo de volta." / "Entre para ver suas vendas." ↔ "Crie sua conta." / "Comece a organizar seu negócio."
- **Ao concluir login ou cadastro:** o botão vira check, o card se expande e dissolve em direção ao painel (scale + fade + blur) enquanto o fundo faz um último pulso, e então navega para `/dashboard` já com o painel entrando.
- `prefers-reduced-motion`: troca por um fade simples de 150ms, sem ondulação, sem pulso, sem inclinação.
- O botão voltar do navegador também dispara a mesma transição no sentido inverso.
- Entrada de campos em cascata (stagger), foco com anel animado, erro com leve tremida (shake) e ícone de alerta.

---

## 4. Módulos (mesmas funções e campos do sistema anterior "Minhas vendas")

A sidebar, na ordem: **Dashboard, Funil de clientes, Vendas, Relatório de Vendas, Clientes, Produtos, Fornecedores, Compras, Relatório de Compras**. Ícones de linha. No rodapé: card **Virar Pro** e botão **Sair**.

### 4.0 Regras de lucro e de cadastros auxiliares (valem para o sistema inteiro)

**Lucro**
- Todo produto tem **preço de compra (custo)** e **preço de venda**. Lucro unitário = venda − custo. **Lucro %** = lucro unitário ÷ preço de compra × 100 (lucro "sobre o custo"; ex.: compra R$ 5,00, vende R$ 8,00 → R$ 3,00 · 60%). Centralize tudo em `lib/profit.ts` (`unitProfit`, `profitPercent`, `sumProfit`) com uma constante `PROFIT_PERCENT_BASE = "cost"`; trocar para `"sale"` muda todo o sistema para margem sobre a venda.
- **A venda grava o custo do momento.** Cada item vendido guarda `unitPrice` (preço praticado, editável na venda) e `unitCost` (custo do produto naquele instante). Assim o lucro de vendas antigas não muda quando o custo for reajustado. Lucro do item = (`unitPrice` − `unitCost`) × quantidade; lucro da venda = soma dos itens; % total = lucro total ÷ custo total.
- **Em todo lugar que aparece "total vendido", mostre junto o lucro total em R$ e em %:** KPIs de arrecadado (mês e ano) no dashboard, total da venda (formulário ao vivo, lista e detalhe), Relatório de Vendas, resumo e histórico do cliente, top produtos e cartão do funil. Formato: valor em destaque e, logo abaixo ou ao lado, `Lucro R$ 420,00 · 35%` em IBM Plex Mono.
- Cores: lucro positivo em sucesso (`#5FD3A0` no escuro, `#1F9D6B` no painel claro); lucro zero ou prejuízo em erro (`#FF6B7A` / `#D93A4C`), com o aviso "Vendendo abaixo do custo" no cadastro do produto e na linha da venda.

**Campo "escolher ou escrever" (`CreatableSelect`, componente reutilizável)**
- É um select normal com as opções salvas e a **última opção sempre "Outro…"**. Ao escolher "Outro…", aparece um campo de texto logo abaixo (com foco automático e botão "Voltar para a lista"). Ao salvar o formulário, o texto digitado é gravado na lista (persistida, sem duplicar, ignorando maiúsculas e acentos) e **passa a aparecer no select** nas próximas vezes. Usado em **Categoria** (produtos) e **Forma de pagamento** (compras).
- Em Configurações, uma seção "Categorias e formas de pagamento" permite renomear e remover as que o cliente criou.

### 4.1 Dashboard
- Título em dois tons: "Olá, {nome}." / "Veja como está o seu negócio." Seletor de **mês e ano** no canto (como a referência).
- 4 KPIs com count-up e mini-gráfico (sparkline): **Arrecadado no mês** (valor, **lucro do mês em R$ e %** e comparação "vs. mês anterior" em seta verde/vermelha), **Arrecadado no ano** (valor e **lucro do ano em R$ e %**), **Base de cadastros** (clientes ativos e produtos), **Contas a pagar** (valor e número de compras pendentes). O primeiro é o card escuro em destaque.
- **Vendas em cada mês** (barras ou área do ano inteiro; mês selecionado em destaque, demais mais claros; tooltip com valor e lucro). Alternância animada **Faturamento | Lucro** no topo do gráfico.
- **Top 5 produtos mais vendidos** (ranking por unidades, com receita, **lucro em R$ e %** e barra de progresso animada).
- **Vendas por categoria** (usa a categoria do produto) em rosca com total no centro e legenda com percentuais (como a referência).
- **Últimas vendas** (lista com avatar de iniciais, valor e status) e **Funil em resumo** (contagem por etapa, link para o funil).
- Alerta amigável quando há produtos com estoque baixo ou contas a pagar vencendo.

### 4.2 Funil de clientes (Kanban)
- 3 colunas: **Conversando**, **Em andamento**, **Finalizado**, cada uma com contador, descrição curta e barra de cor no topo (índigo, lavanda, sucesso).
- Cartões arrastáveis com **@dnd-kit** (mouse, toque e teclado), com animação de levantar, sombra e encaixe suave. Seletor "Mover para…" no cartão como alternativa acessível.
- Cartão mostra nome, telefone, cidade, total já comprado e o lucro gerado. Clique abre o cliente. Botão "Novo cliente" (modal rápido: nome e telefone). Busca e filtro no topo da página.
- Ao mover para "Finalizado", confete discreto e toast "Cliente finalizado. Que tal registrar a venda?" com atalho para Vendas.

### 4.3 Vendas
- Formulário de nova venda: escolher **cliente** (select com busca), adicionar **várias linhas** de produto (produto, quantidade, preço unitário que vem do cadastro e pode ser editado). Cada linha mostra o **lucro da linha**; o rodapé mostra **Total e Lucro total (R$ e %)** calculados ao vivo.
- Ao registrar: **baixa o estoque** do produto e grava o preço praticado no histórico. **Bloqueia** quando falta estoque, com mensagem clara ("Restam 90 un. de Caixa").
- Lista das últimas vendas (data, cliente, itens, total, **lucro em R$ e %**) com busca e filtro por período. Abrir uma venda mostra o detalhe.
- Aceita `?cliente=ID` na URL para já vir com o cliente escolhido.

### 4.4 Relatório de Vendas
- Filtros: período, cliente, produto. Resumo (total vendido, **lucro total em R$ e %**, número de vendas, ticket médio, lucro médio por venda), gráfico de evolução (alternar Faturamento | Lucro) e tabela detalhada com colunas de venda, custo e **lucro (R$ e %)**, com ordenação e **exportar CSV** (mesmas colunas). Botão "Imprimir" com CSS de impressão limpo.

### 4.5 Clientes
- Tabela com busca (nome, CPF, CNPJ, e-mail, telefone) e etiqueta da etapa do funil.
- Cadastro/edição em modal ou drawer: **nome, CEP (preenche rua, bairro e cidade pelo ViaCEP), endereço, número, bairro, cidade, CPF, CNPJ, e-mail, telefone**, etapa. Máscaras e validação (CPF e CNPJ válidos, e-mail).
- **Página do cliente** (`/clientes/[id]`): dados de contato e endereço, resumo (número de compras, total gasto e **lucro gerado por esse cliente, em R$ e %**) e **histórico de compras**: cada venda com data, itens, **quantidade, preço unitário e subtotal**, e o total da venda com o lucro dela. Botão coral "Registrar venda" leva para Vendas com o cliente já escolhido.

### 4.6 Produtos
- **Cadastro (modal ou drawer):** produto, **categoria** (`CreatableSelect`: lista + "Outro…" para escrever uma nova), **preço de compra (custo)**, **preço de venda (valor unitário)** e **quantidade em estoque**.
- **Lucro ao vivo no cadastro:** enquanto digita, um bloco logo abaixo dos preços mostra o **lucro unitário em R$ e em %** (ex.: `Lucro por unidade R$ 3,00 · 60%`) e o **lucro potencial do estoque** (lucro unitário × quantidade). Números com count-up curto, verde se positivo; vermelho com aviso "Vendendo abaixo do custo" se venda ≤ custo. Salvar só habilita com os três valores válidos.
- **Tabela:** produto, categoria, custo, valor unitário, **lucro (R$ e %)**, estoque. Etiquetas "Estoque baixo" (≤ 5, aviso) e "Sem estoque" (erro). Filtro por categoria, criar, editar, excluir (com confirmação), busca e ordenação. Barra pequena de nível de estoque por linha.
- Categorias iniciais (editáveis): Embalagens, Alimentos, Bebidas, Roupas e acessórios, Beleza e cuidados, Eletrônicos, Casa e decoração.

### 4.7 Fornecedores
- Lista em cards: nome, telefone, observações, **link principal** e a lista **"O que vende"**: cada item com **nome do item, onde vende (Mercado Livre, Shopee, Amazon, site próprio, WhatsApp, outro) e o link**. Formulário rápido para adicionar item direto no card (ex.: "caixa" → Mercado Livre → link). Editar e excluir fornecedor. Busca por fornecedor ou por item.

### 4.8 Compras
- Registro de compras feitas a fornecedores: fornecedor, itens (nome, quantidade, valor unitário), total, **forma de pagamento** (`CreatableSelect`: Pix, Dinheiro, Cartão de crédito, Cartão de débito, Boleto, Transferência + "Outro…" para escrever; com Cartão de crédito aparece o campo **nº de parcelas**), **data, vencimento e status** (Pendente, Pago). Marcar como pago (animação de check). Opção "Dar entrada no estoque" ao marcar como recebido (soma na quantidade do produto) e pergunta "Atualizar o preço de compra do produto para o valor pago?" (se sim, o lucro dos próximos produtos vendidos usa o novo custo). Lista com filtro por status, fornecedor e forma de pagamento, mostrando a forma de pagamento em cada compra. O total pendente alimenta o card "Contas a pagar" do dashboard.

### 4.9 Relatório de Compras
- Filtros por período, fornecedor, status e **forma de pagamento**. Totais (comprado, pago, pendente), gráfico por fornecedor, por mês ou **por forma de pagamento**, tabela detalhada, **exportar CSV** e imprimir.

### Dados de exemplo
Crie um seed realista em pt-BR (cidades do interior de SP, nomes brasileiros, produtos de embalagem como caixas e sacolas, fornecedores com links de Mercado Livre e Shopee), com **preço de compra e de venda coerentes** (margens variadas, incluindo um produto com margem baixa) e compras com formas de pagamento variadas. Botão em Configurações: "Restaurar dados de exemplo" e "Começar do zero". Primeiro acesso pode começar com os dados de exemplo.

---

## 5. Virar Pro e planos

### 5.1 Gatilho
No **rodapé da sidebar**, igual ao card "Upgrade to Pro" da referência: card `surface-1` com borda lavanda, ícone de cubo/coroa de linha, título "Virar Pro", texto curto ("Desbloqueie todos os módulos e relatórios") e botão **coral** "Virar Pro". Na sidebar recolhida vira só um botão com ícone. O card tem um brilho sutil que passa de vez em quando (uma vez a cada ~8s, respeitando reduced motion).

### 5.2 Página `/planos` (com transição animada de entrada)
- Título em dois tons: "Escolha o plano" / "que cabe no seu negócio." Abas com indicador animado (`layoutId`): **Planos** | **Só módulos**.
- **Aba Planos: 3 cards** lado a lado (empilham no mobile): **Essencial**, **Pro** (destacado, "Mais escolhido", borda com gradiente e um dos glows) e **Completo**. Cada card: nome, para quem serve, preço, lista de recursos com check, e CTA. Só o card Pro tem o botão coral; os outros usam botão secundário (borda lavanda). Hover levanta o card; a lista de recursos entra em cascata.
  - Sugestão de conteúdo, tudo editável em `lib/plans.ts`:
    - **Essencial:** Dashboard, Clientes, Produtos, Vendas.
    - **Pro:** tudo do Essencial + Funil de clientes, Fornecedores, Compras e Relatórios.
    - **Completo:** tudo do Pro + suporte prioritário no WhatsApp e acompanhamento na implantação.
  - **Preços:** como a Evo passa os valores em conversa pelo WhatsApp, deixe `price: null` por padrão e mostre "Valor sob consulta". Se o campo for preenchido em `lib/plans.ts`, mostra "R$ X/mês". O código deve funcionar nos dois casos.
  - O CTA de cada plano abre o WhatsApp `https://wa.me/5514991121573` com mensagem pronta: "Olá! Tenho interesse no plano {Pro} da Evo."
- **Aba "Só módulos":** grade de cards de módulos (Dashboard, Funil de clientes, Vendas, Clientes, Produtos, Fornecedores, Compras, Relatórios), cada um com ícone, descrição de uma linha e **checkbox animado**. Barra fixa embaixo mostrando "N módulos selecionados" e o CTA coral "Pedir orçamento no WhatsApp", que monta a mensagem com a lista dos módulos escolhidos. Se todos estiverem marcados, sugere o plano Completo ("Vale mais a pena pelo plano").
- Abaixo: perguntas frequentes em acordeão animado (troco de plano depois? posso pagar só por módulo? como funciona o suporte?) e um bloco de contato com WhatsApp, e-mail e Instagram da Evo.
- **Estado do plano:** a conta nova começa em "Teste grátis". Módulos fora do plano aparecem na sidebar com cadeado de linha; ao clicar, abre um modal "Este módulo faz parte do plano Pro" com botão para `/planos`. Mantenha um interruptor de demonstração em Configurações para trocar o plano e ver o sistema liberando e travando módulos (é só front).

---

## 6. Navegação fluida, animada e que conversa com o cliente

### Fluidez
- **Sidebar:** recolher e expandir com animação de mola; indicador do item ativo é uma pílula que **desliza** entre itens (`layoutId`), com ícone que ganha leve destaque. Item ativo em Lavanda Clara sobre `surface-2`. Tooltip nos itens quando recolhida. Atalho `[` para recolher.
- **Transição entre páginas:** `AnimatePresence` com fade e deslocamento curto (~180ms) e o conteúdo entrando em cascata (stagger de cards). Sem tela em branco entre rotas: use skeletons com shimmer enquanto os dados "carregam" (simule 300 a 500ms).
- **Barra de progresso fina** no topo durante a navegação (lavanda decorativa).
- **Paleta de comandos** `Ctrl/Cmd + K` (cmdk), também pela busca da topbar: ir para qualquer página, buscar cliente, produto ou fornecedor, ações rápidas ("Nova venda", "Novo cliente", "Novo produto").
- Modais e drawers com animação de mola, foco preso, fecha com Esc. Listas com entrada e saída animadas (`layout`) ao adicionar, remover ou reordenar. Números com count-up, barras e gráficos que se desenham ao entrar na tela (uma vez).
- Botões com micro-interação (pressionar encolhe 2%), cards com hover sutil (borda de 16% para 32%). **Sem animação gratuita**: cada movimento mostra o que mudou. Respeite `prefers-reduced-motion` (desliga tudo o que não for essencial).

### Conversa com o cliente (microcopy e guia)
- Tom de voz: simples, direto, na primeira pessoa do cliente ("Meus clientes", não "Gerenciamento de entidades"). Sentença em caixa baixa normal, sem jargão. Mesmo nome para a mesma ação em todo o fluxo (o botão "Registrar venda" gera o toast "Venda registrada").
- **Saudação por horário** no dashboard ("Bom dia, Cauã.").
- **Checklist "Primeiros passos"** em card recolhível no dashboard: cadastrar um produto, cadastrar um cliente, registrar a primeira venda, cadastrar um fornecedor. Cada item marca sozinho quando é feito, com barra de progresso e comemoração discreta ao completar.
- **Tour de boas-vindas** no primeiro acesso (4 a 5 passos com destaque nos elementos reais da tela, pular a qualquer momento, reabrir em Configurações).
- **Dicas contextuais** (info) em momentos certos: estoque baixo ("Faltam 3 un. de Caixa. Quer registrar uma compra?" com botão para Compras), cliente parado em "Conversando" há dias, compra vencendo.
- **Estados vazios que convidam a agir:** ilustração de linha simples, uma frase e o botão da ação ("Nenhum produto ainda. Cadastre o primeiro em 20 segundos").
- **Erros:** dizem o que houve e como resolver, sem pedir desculpa. **Confirmações destrutivas** explicam o impacto ("Vai apagar também o histórico de compras dele").
- Toasts curtos com **desfazer** quando possível (excluir, mover no funil).

---

## 7. Qualidade e acessibilidade (piso mínimo)

- Responsivo de 360px a 1920px. Mobile: sidebar vira gaveta, tabelas viram cards ou rolam na horizontal dentro do próprio container, sem rolagem horizontal na página.
- Foco visível em tudo (anel lavanda). Navegação completa por teclado. Rótulos `aria-*` nos controles sem texto. Contraste AA ou melhor (use a tabela de contraste do brand book).
- Estados de tudo: carregando, vazio, erro, sucesso, desabilitado.
- Código organizado e tipado, sem `any` solto, componentes pequenos e reutilizáveis.

### Estrutura sugerida
```
app/
  (auth)/login, cadastro
  (app)/layout.tsx  (guard, sidebar, topbar, transição)
  (app)/dashboard, funil, vendas, relatorio-vendas, clientes, clientes/[id],
        produtos, fornecedores, compras, relatorio-compras, planos, configuracoes
components/
  brand/ (Logo, Cube)   layout/ (Sidebar, Topbar, UpgradeCard, CommandMenu, PageTransition)
  ui/ (Button, Input, Select, Modal, Drawer, Badge, Tabs, Skeleton, EmptyState, DataTable)
  charts/ (Sparkline, AreaChart, DonutChart, BarChart)
  features/ (kanban, sales-form, customer-form, supplier-card, plan-card, onboarding...)
lib/
  store/ (auth, customers, products, sales, suppliers, purchases, plan)
  seed.ts   plans.ts   profit.ts (lucro)   format.ts (moeda, data, máscaras)   validators.ts (CPF, CNPJ)
public/brand, public/fonts
```

---

## 8. Como trabalhar

1. Leia o brand book e a referência. Escreva um plano curto (tokens de cor, tipografia, componentes base) antes de codar.
2. Monte primeiro a **base**: tokens, fontes, logo, componentes de UI, layout com sidebar e topbar, login e cadastro.
3. Depois os módulos, nesta ordem: Dashboard, Produtos, Clientes, Vendas, Funil, Fornecedores, Compras, Relatórios, Planos, Configurações, tour e checklist.
4. A cada etapa grande, rode `npm run build` e **abra no navegador com Playwright e tire capturas** (desktop 1440px e mobile 390px). Compare com a referência e com o brand book e corrija o que destoar (cor errada, coral fora do CTA, glow demais, fonte fora do padrão).
5. Entregue com `README.md` (como rodar: `npm install`, `npm run dev`, login de demonstração) e liste o que ficou simulado (autenticação, dados no `localStorage`, WhatsApp).

### Checklist de aceite
- [ ] Logo da Evo no lugar da Quantro, versão horizontal e só o cubo (recolhida)
- [ ] Só cores do brand book; **coral apenas no CTA principal** de cada tela
- [ ] No máximo 2 elementos com glow por tela
- [ ] Evo Sans nos textos e IBM Plex Mono só em dados e etiquetas
- [ ] Login e cadastro funcionando antes de entrar no sistema; rotas protegidas
- [ ] Fundo fluido WebGL nas cores da Evo (sem iframe e sem CDN), escuro o bastante para o texto ter contraste
- [ ] Card de login em liquid glass, centralizado na tela, com fallback em Safari e Firefox
- [ ] Clique em "Criar conta" faz ondulação, pulso no fundo e o card se transforma até o cadastro (sem remontar); cubo da logo fica parado
- [ ] Fundo pausa com a aba oculta e respeita `prefers-reduced-motion`
- [ ] Todos os 9 módulos com os campos e funções descritos
- [ ] Venda baixa estoque e bloqueia estoque insuficiente; histórico do cliente mostra itens, quantidades e preços
- [ ] Produto tem preço de compra e de venda e mostra **lucro unitário em R$ e %** ao vivo no cadastro
- [ ] Categoria do produto: select com "Outro…" que abre campo para escrever, e a nova categoria passa a aparecer no select
- [ ] Item vendido grava o custo do momento; **lucro total (R$ e %)** aparece em todo lugar que mostra total vendido (dashboard, vendas, relatório, cliente)
- [ ] Compras com **forma de pagamento** (select + "Outro…"), filtro e gráfico por forma de pagamento no relatório
- [ ] Funil com arrastar e soltar (e alternativa por seletor)
- [ ] Card **Virar Pro** na sidebar leva a `/planos` com 3 cards de plano e a aba "Só módulos"
- [ ] Transições fluidas entre páginas, indicador deslizante na sidebar, skeletons, count-up
- [ ] Tour, checklist de primeiros passos, estados vazios e dicas contextuais
- [ ] Responsivo, teclado, `prefers-reduced-motion`, build sem erros
