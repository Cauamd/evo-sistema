# PROMPT PARA O CLAUDE CODE: App mobile da Evo (instalável no celular)

Você é um engenheiro mobile/front-end sênior com olho de designer de produto. Construa a **versão app para celular** do sistema de gestão da Evo: um app que a pessoa **baixa e instala** e usa com conforto no polegar, tão bonito quanto a versão de PC.

## 0. Base e arquivos

- Este documento **complementa** o `prompt-evo-sistema.md` (versão PC). **Leia os dois.** Tudo o que está lá continua valendo: identidade visual (cores, Evo Sans, IBM Plex Mono, logo, regras do coral e do glow), os 9 módulos com os mesmos campos e funções, **regras de lucro (seção 4.0)**, `CreatableSelect`, forma de pagamento nas compras, planos e "Virar Pro", login com fundo fluido e card liquid glass, tom de voz, tour, checklist e dados de exemplo. Aqui você define **só a adaptação ao celular** e o empacotamento.
- Arquivos na pasta do projeto: `prompt-evo-sistema.md`, este arquivo e `referencia/quantro.png` (referência de linguagem visual).
- Brand book: `C:\Temp\videos\motion\indentidade\Evo — Brand Book-png\`. Logo e fonte Evo Sans: mesma busca descrita no prompt da versão PC.
- **Projeto novo `evo-app`**, separado do `evo-sistema`. Se a pasta `evo-sistema` existir ao lado, **reaproveite** `lib/` (stores, `profit.ts`, `format.ts`, `validators.ts`, `seed.ts`, `plans.ts`), `components/brand/` e os tokens de cor/tipografia, e **reescreva toda a camada de interface para mobile**. Se não existir, crie `lib/` do zero conforme o prompt da versão PC.

## 1. Estratégia de entrega (faça os dois)

| Entrega | Para quê | Como |
|---|---|---|
| **PWA instalável** | iPhone e Android, sem loja; link para o cliente abrir e "Instalar" | manifest, service worker, ícones, banner de instalação |
| **APK Android (Capacitor)** | arquivo `.apk` para baixar e instalar | Capacitor sobre o mesmo build estático |

iOS nativo (App Store) exige Mac e conta Apple Developer paga: **não faça**. No iPhone o caminho é o PWA ("Adicionar à Tela de Início"). Escreva isso no README.

## 2. Stack e restrições (importante)

- **Next.js 14+ (App Router), TypeScript, Tailwind**, framer-motion, zustand (persist), react-hook-form + zod, recharts (import dinâmico), lucide-react (`strokeWidth={1.75}`), sonner, `@dnd-kit` (funil).
- **Export estático obrigatório** (o Capacitor serve arquivos, não um servidor Node): `next.config.js` com `output: 'export'`, `images: { unoptimized: true }`, `trailingSlash: true`.
  - **Nada de** rotas de API, middleware, server actions, `next/image` otimizado nem dados dinâmicos no servidor. Guard de autenticação 100% no cliente.
  - **Sem segmentos dinâmicos** (`[id]`): a página do cliente vira `/clientes/detalhe?id=...`, lendo com `useSearchParams` dentro de `<Suspense>`.
- Plugins Capacitor: `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/app` (botão voltar do Android), `@capacitor/status-bar`, `@capacitor/splash-screen`, `@capacitor/haptics`, `@capacitor/keyboard`, `@capacitor/share`, `@capacitor/filesystem`. Código que usa plugin deve checar `Capacitor.isNativePlatform()` e ter alternativa no navegador.
- Dados continuam no `localStorage` (zustand persist). Camada `lib/store/*` com a mesma forma de uma API, para ligar um servidor depois.

## 3. Princípios de design mobile

- **Zona do polegar:** ações principais embaixo. Navegação em **barra inferior**, criar/confirmar em botões na parte de baixo. Nada importante só no topo.
- **Alvos de toque ≥ 48px**, espaçamento ≥ 8px entre alvos. Nenhuma função depende de hover.
- **Inputs com 16px ou mais** (evita zoom automático no iPhone), `inputMode` correto (`numeric`, `decimal`, `tel`, `email`), `autocomplete` e `enterkeyhint`. Teclado nunca cobre o campo nem o botão de salvar (use `visualViewport` / plugin Keyboard; botão fixo acima do teclado).
- **Safe areas:** `env(safe-area-inset-*)` em barra superior, barra inferior e sheets; `100dvh`, nunca `100vh`. `viewport-fit=cover`, `theme-color #0A0B1E`.
- **Sem rolagem horizontal da página** (só em carrosséis e chips de propósito). Bloquear o "bounce" do corpo e manter rolagem dentro do conteúdo.
- **Mesma identidade:** casca escura `#0A0B1E` e **folha de conteúdo em Lavanda Clara `#EAEDFE`** com cantos superiores de 28px, cards brancos, gráficos em índigo e lavanda, coral só no CTA principal. Mesma tipografia em escala reduzida (Número 40/40, H1 32/36, H2 26/30, H3 22/28, corpo 16/24, legenda 13/18), títulos em dois tons.
- **Um coral por tela.** Em telas com o botão central da barra inferior, esse botão é o coral e os demais botões são secundários. Em formulários, o botão Salvar é o coral e a barra inferior some.
- Animações **a 60fps** (só `transform` e `opacity`), duração 180 a 320ms, mola suave. Respeitar `prefers-reduced-motion`. Háptica leve (`Haptics.impact(Light)`) em: trocar de aba, concluir venda, arrastar e soltar no funil, excluir.

## 4. Estrutura de navegação

**Barra inferior** (fixa, fundo `#12143A` com borda `rgba(168,163,227,.16)`, indicador que desliza entre abas com `layoutId`, ícones de linha, rótulo de 11px):

```
 Início | Vendas | ( + ) | Clientes | Mais
```
- **Início:** dashboard. **Vendas:** lista de vendas. **( + )** botão central **coral** elevado: abre o menu rápido (folha inferior) com **Nova venda**, Novo cliente, Novo produto, Nova compra. **Clientes:** lista de clientes. **Mais:** folha com **Funil de clientes, Produtos, Fornecedores, Compras, Relatório de Vendas, Relatório de Compras, Virar Pro, Configurações, Sair**.
- Produtos e Funil também ganham atalhos no dashboard (cards "Estoque" e "Funil") para ficarem a um toque.
- **Barra superior:** título grande que encolhe ao rolar (collapsing), botão de busca (abre busca em tela cheia com resultados agrupados), sino com contador e avatar. Em telas internas: botão voltar à esquerda.
- **Transições estilo nativo:** trocar de aba = fade com leve deslocamento; entrar em detalhe = deslizar da direita (push) com a tela anterior recuando; sair = gesto de arrastar da borda esquerda ou botão voltar. **Cada aba lembra a posição de rolagem.**
- **Botão voltar do Android** (`@capacitor/app`): fecha sheet ou modal aberto, depois volta uma tela, e na raiz pede confirmação "Sair do app?" com toque duplo.
- **Folhas inferiores (bottom sheets)** no lugar de modais: arrastar para fechar, alça visível, cantos de 28px, fundo escurecido com blur, mola. Formulários longos abrem em folha de altura total.

## 5. Adaptação de cada módulo

- **Login e cadastro:** card liquid glass centralizado, com o fundo fluido WebGL. No celular: resolução 0.5x, limite de ~30fps, pausa em segundo plano, fallback em CSS se o aparelho for fraco. Campos grandes, "Criar conta" faz a mesma transformação do card. Opcional: botão "Entrar com biometria" (simulado, marcado como tal).
- **Dashboard:** saudação por horário; **KPIs em carrossel horizontal com snap** (cards de ~85% da largura, o próximo "espia" na borda), com lucro em R$ e % em cada card de arrecadado. Seletor de mês e ano em **chip que abre sheet** com seletor tipo roda. Gráfico de vendas por mês compacto (altura ~200px) com alternância Faturamento | Lucro e **tooltip ao tocar e arrastar**. Top 5 produtos em lista. Rosca com legenda embaixo. Banner dispensável "Virar Pro". Checklist de primeiros passos recolhível.
- **Funil:** **abas fixas no topo** (Conversando | Em andamento | Finalizado, com contadores) e **colunas em carrossel com snap**; deslizar de lado troca de coluna. Mover cartão: **pressionar e segurar para arrastar** (auto-rolagem lateral nas bordas) **ou** deslizar o cartão e escolher "Mover para…". Toque abre o cliente.
- **Vendas:** lista em cards (data, cliente, itens, total e lucro), busca fixa e chips de filtro (Hoje, 7 dias, Mês, Personalizado). **Nova venda em passos** dentro de folha de altura total: 1) cliente (busca com lista grande), 2) produtos com **stepper − / + de quantidade** e preço editável por linha, 3) revisão com total e **lucro (R$ e %)** ao vivo, 4) confirmar. Barra de total fixa embaixo com botão coral.
- **Clientes:** lista com avatar de iniciais, busca e **ações por deslize** (esquerda: excluir; direita: nova venda). Cadastro em folha com CEP que preenche endereço pelo ViaCEP, máscaras e validação. **Detalhe do cliente:** cabeçalho com contato (toque para ligar, WhatsApp e e-mail), resumo com lucro gerado e histórico de compras em cartões expansíveis (itens, quantidades, preço unitário, subtotal e lucro).
- **Produtos:** cards com categoria, custo, preço, lucro (R$ e %) e barra de estoque. Cadastro em folha com **lucro ao vivo**, `CreatableSelect` de categoria (opção "Outro…" abre campo de texto) e steppers. Chips de filtro por categoria. Aviso "Vendendo abaixo do custo".
- **Fornecedores:** cards recolhíveis; item e link por linha; **tocar no link abre o navegador**; compartilhar link pelo `Share`. Busca por fornecedor ou item.
- **Compras:** lista em cards com status (Pendente/Pago), vencimento e **forma de pagamento**; deslizar para marcar como pago; cadastro em folha com `CreatableSelect` de forma de pagamento e parcelas no cartão de crédito; pergunta sobre entrada no estoque e atualização do preço de compra.
- **Relatórios (vendas e compras):** filtros em chips e sheet; resumo em cards com lucro; gráficos compactos; lista detalhada em cards (sem tabela larga); **exportar CSV pelo menu Compartilhar do celular** (`Filesystem` + `Share` no app; download no navegador).
- **Planos (Virar Pro):** os **3 planos em carrossel com snap** e indicador de pontos, plano Pro no centro e destacado; aba "Só módulos" com lista de checkboxes grandes e **barra fixa** com a contagem e o botão coral "Pedir orçamento no WhatsApp" (abre `https://wa.me/5514991121573` com a mensagem pronta).
- **Configurações:** perfil, dados do negócio, categorias e formas de pagamento criadas, tour, restaurar dados de exemplo, "Instalar app", sobre.

## 6. App instalável

**PWA**
- `manifest.webmanifest`: nome "Evo", `short_name` "Evo", `display: "standalone"`, `orientation: "portrait"`, `background_color` e `theme_color` `#0A0B1E`, `start_url: "/"`.
- Ícones **192, 512 e maskable 512** gerados a partir do **cubo da Evo** (sem alterá-lo) sobre `#0A0B1E`, mais `apple-touch-icon` 180 e favicon. Splash do iOS pelas meta tags.
- **Service worker** (Workbox ou `next-pwa` compatível com export estático) com cache do app inteiro: **funciona offline**. Aviso discreto "Nova versão disponível. Atualizar".
- **Banner "Instalar app":** no Android/Chrome captura `beforeinstallprompt` e mostra botão; no iPhone mostra um guia de 3 passos ("Compartilhar" → "Adicionar à Tela de Início"). Aparece depois do tour, pode ser dispensado e fica em Configurações.

**Capacitor (APK)**
- `capacitor.config.ts`: `appId: "br.com.evo.app"`, `appName: "Evo"`, `webDir: "out"`, `android.backgroundColor: "#0A0B1E"`, splash com o cubo sobre `#0A0B1E` (fundo escuro, 1,2s, fade).
- Status bar escura com ícones claros; barra de navegação do Android na cor `#0A0B1E`.
- Scripts no `package.json`:
```json
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "cap:sync": "npm run build && npx cap sync android",
  "cap:open": "npx cap open android",
  "apk:debug": "npm run cap:sync && cd android && gradlew assembleDebug"
}
```
- Gerar o projeto Android com `npx cap add android`, ícones e splash adaptativos a partir do cubo.
- Saída do APK de teste: `android/app/build/outputs/apk/debug/app-debug.apk`. No README, explique **como gerar o APK assinado de release** (criar keystore com `keytool`, configurar em `android/app/build.gradle`, `gradlew assembleRelease`) e avise para **guardar a keystore com segurança**.
- Requisitos do APK: JDK 17 e Android Studio (SDK). Documente a instalação no celular: copiar o `.apk`, permitir "instalar de fontes desconhecidas" e abrir.

## 7. Desempenho e qualidade

- Primeira tela interativa em menos de 2s em celular médio. Importar gráficos, WebGL e `framer-motion` features pesadas com `dynamic()`. Fontes em `woff2`, subset latino, `display: swap`. Listas longas virtualizadas.
- Testes visuais obrigatórios com **Playwright** emulando **iPhone 14 (390x844)**, **Pixel 7 (412x915)** e um aparelho pequeno (**360x640**), com capturas de: login, cadastro, dashboard, funil, nova venda, cliente, produto com lucro, compras, planos, Mais. Corrija sobreposição, texto cortado, alvo pequeno e qualquer rolagem horizontal.
- Acessibilidade: rótulos, foco, contraste AA ou melhor, `prefers-reduced-motion`, fonte do sistema respeitada (layout não quebra com texto 130%).
- Estados de tudo: carregando (skeletons), vazio, erro, sucesso, sem conexão (banner "Você está offline. Seus dados continuam salvos aqui").

## 8. Ordem de trabalho

1. Ler os dois prompts e o brand book; plano curto (tokens, componentes base, navegação).
2. Base: projeto com export estático, tokens, fontes, logo, `BottomNav`, `TopBar`, `Sheet`, `PageTransition`, componentes de formulário mobile, safe areas.
3. Login e cadastro (fundo fluido + liquid glass).
4. Dashboard, Produtos, Clientes, Vendas, Funil, Fornecedores, Compras, Relatórios, Planos, Configurações, tour e checklist.
5. PWA (manifest, ícones, service worker, banner de instalar).
6. Capacitor: `cap add android`, plugins, botão voltar, status bar, splash, compartilhar CSV.
7. Testes com Playwright nos três tamanhos, correções, `npm run build` sem erros.
8. `README.md`: como rodar no navegador, **como instalar o PWA** (Android e iPhone), **como gerar o APK de teste e o de release**, como instalar o APK, e o que está simulado.

## 9. Checklist de aceite

- [ ] Barra inferior com 5 posições e botão central coral; "Mais" com todos os outros módulos
- [ ] Todos os 9 módulos funcionando, com campos, lucro (R$ e %), categoria com "Outro…" e forma de pagamento
- [ ] Nada de tabela larga: tudo vira cards, listas ou carrosséis; sem rolagem horizontal na página
- [ ] Formulários em folhas, botão de salvar acima do teclado, teclado numérico nos campos certos
- [ ] Alvos ≥ 48px, safe areas respeitadas, `100dvh`, inputs ≥ 16px
- [ ] Funil com abas e colunas em carrossel, mover por arrastar ou por "Mover para…"
- [ ] Nova venda em passos, com lucro ao vivo
- [ ] Planos em carrossel, aba "Só módulos" e pedido pelo WhatsApp
- [ ] Login com fundo fluido e card liquid glass em desempenho aceitável no celular
- [ ] Mesma identidade da versão PC (cores, fontes, logo, coral só no CTA)
- [ ] PWA instalável e funcionando offline
- [ ] `app-debug.apk` gerado e instruções de release no README
- [ ] Capturas Playwright nos 3 tamanhos revisadas e corrigidas
