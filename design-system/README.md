Sistema interno da Formapack: orçamento, pedidos, produção e expedição de uma indústria gráfica de embalagens rígidas, cartonadas e food box. A interface serve dois lugares bem diferentes, o escritório (comercial, PCP, desenvolvimento) e o chão de fábrica (terminais de apontamento por QR Code), e este sistema cobre os dois.

## Princípios

- **Clareza de produção.** A tela responde "o que está acontecendo agora?" antes de qualquer outra coisa. Status, quantidades e prazos ficam à vista; decoração não entra.
- **Geometria da caixa.** O símbolo é uma caixa vista em isometria, feita de faixas paralelas a 30°. A interface herda as linhas firmes e as faixas; os cantos seguem um raio único, definido nos tokens (hoje 15px).
- **Verde age, laranja chama.** O verde da marca é a cor das ações (`primary`); o laranja é a assinatura (logo, foco, "agora" no Gantt, chamadas de criação).
- **Feito para a fábrica.** Tudo que roda no terminal usa o grupo de tipos "Chão de fábrica", alvos de `alvo-toque-chao` (72px) e o tema claro.

## Marca e logo

- Use os arquivos de `assets/Logos/` como estão; nunca redesenhe, recolora parcialmente, distorça ou aplique sombra.
- `formapack-logo.svg` (colorida) sobre `background` claro. `formapack-logo-branco.svg` sobre `sidebar`, `marca-verde` e o tema escuro.
- `formapack-simbolo.svg` sozinho só onde não cabe a logo: ícone do app, favicon, cabeçalho do terminal. Tamanho mínimo do símbolo: 24px de altura; da logo horizontal: 24px de altura (o "Premium Packaging" deixa de ser legível abaixo disso).
- Área de proteção: em volta da logo, no mínimo a altura da letra "F" do símbolo.
- A tagline "Premium Packaging" pertence à logo; não a repita como texto na interface.

## Cor

As cores exatas da marca estão em `marca-laranja` (#F36218), `marca-verde` (#176042) e `marca-cinza` (#656262). Na interface use os tokens semânticos, que já trazem o tema claro e o escuro:

- Fundo `background`, texto `foreground`; cartões `card`; áreas secundárias `muted` com texto `muted-foreground`.
- Ação principal `primary` / `primary-foreground` (verde, 7,5:1). Uma por tela.
- Chamadas de criação e o botão "Ler QR Code" em `destaque` / `destaque-foreground`: é o laranja da marca escurecido (#C54A04) para que o texto branco passe 4,5:1. O laranja exato (3,2:1 com branco) fica para logo, ícones, texto ≥24px e o anel de foco.
- Seleção e realce suave em `accent` / `accent-foreground` (laranja claro).
- Erro e exclusão em `destructive`.
- Status de produção: `status-aguardando`, `status-setup`, `status-producao`, `status-parada`, `status-concluida`, cada um com `-bg` e `-fg` para selos e a cor sólida para barras do Gantt e gráficos. Nunca comunique status só pela cor: sempre a palavra junto.
- Gráficos usam `chart-1` a `chart-5`, nessa ordem.
- As escalas `laranja-*`, `verde-*` e `cinza-*` são primitivas para casos que os tokens semânticos não cobrem; prefira sempre os semânticos.

## Tipografia

- Família única: Helvetica (`--font-sans`), em dois pesos.
  - **Helvetica Bold (700)** em títulos e números de destaque (`display`, `h1`, `h2`, `h3`, `chao-numero`, `chao-titulo`) e nos botões que precisam se destacar (`primary`, `destaque`, `destructive`, `fp-btn-chao`, rótulo do `BotaoSimbolo`).
  - **Helvetica Regular (400)** em todo o texto base: `body-lg`, `body`, `small`, `rotulo`, `chao-corpo`, campos, tabelas, selos e os botões neutros (`secondary`, `outline`, `ghost`).
  - Não use outros pesos nem itálico na interface.
- Onde a Helvetica não vem instalada (Windows, Android, terminais), a pilha cai para Arimo (Google Fonts), que tem as mesmas medidas, e depois Arial.
- Escritório: `display` (KPI), `h1` (um por tela), `h2`, `h3`, `body-lg`, `body` (padrão, 15px), `small`, `rotulo` (12px, MAIÚSCULAS, +0,08em: cabeçalhos de tabela, rótulos de campo, selos), `codigo` (mono, para O.S., SKU e lote).
- Chão de fábrica: `chao-numero` (64px), `chao-titulo`, `chao-corpo` (22px), `chao-botao` (24px, maiúsculas).
- Números sempre tabulares (`font-variant-numeric: tabular-nums`) em tabelas, KPIs e terminais.
- Formato brasileiro: 5.000 un. · R$ 1.234,50 · 11/12/2026 · 14h30.

## Espaço e layout

- Grade de 4px: `space-1` (4) a `space-16` (64). Padding de cartão `space-4`; margem de página `space-6`; entre seções `space-8`.
- Barra lateral com `sidebar-largura` (248px); conteúdo em grade de 12 colunas com gutter `space-6`.
- Tabelas densas com linhas de `linha-tabela` (44px).
- Alvos de toque: `alvo-toque` (40px) no escritório, `alvo-toque-chao` (72px) no terminal, com pelo menos `space-3` entre botões.

## Formas, bordas e sombras

- Raios pequenos e iguais, como a marca: `radius-none`, `radius-sm`, `radius-md` e `radius-lg` estão todos em 15px. Use `radius-md` em botões, campos e cartões; `radius-sm` em selos e barras do Gantt; `radius-lg` em diálogos e no terminal; `radius-none` em tabelas. `radius-full` só para pontos de status, o círculo do `BotaoSimbolo` e a alça da barra de rolagem.
- Todo canto do sistema lê esses tokens: mude o valor em Cantos e todos os componentes acompanham. Para comparar valores antes de gravar, use o simulador `AjusteRaios`.
- Barra de rolagem fina (`barra-rolagem`, 8px) com alça em pílula: `scrollbar-thumb` sobre `scrollbar-track`; na barra lateral, `scrollbar-sidebar-thumb` sobre `sidebar`. Ver `BarraRolagem`.
- Bordas `border` separam superfícies; sombras só para o que flutua: `shadow-md` em menus e itens arrastados, `shadow-lg` em diálogos.

## Estados e foco

- Foco de teclado: 2px de folga na cor do fundo e anel sólido de 2px em `ring` (laranja da marca), ≥3:1 em todas as superfícies. Nunca remova o foco.
- Hover escurece (`primary-hover`) ou preenche com `muted`. Desabilitado: 45% de opacidade, com texto de ajuda dizendo por quê.
- Carregando: esqueleto em `muted`, sem spinners no meio de tabelas.

## Chão de fábrica

- O terminal (ver `ApontamentoTerminal`) usa sempre o tema claro e os tipos `chao-*`. As ações do operador são `BotaoSimbolo`: círculo com símbolo universal (▶ iniciar, ❚❚ pausar, ▶❚ próxima etapa, ✓ finalizar, ! ocorrência) e o rótulo embaixo. `fp-btn-chao` fica para as telas de confirmação.
- Sem digitação livre: QR Code, botões grandes e listas de motivos.
- Cada toque muda o status na hora e pode ser desfeito por alguns segundos.

## Iconografia

- Use Lucide (`lucide-react`, já incluído no shadcn), traço 2px, nos tamanhos `icone-sm` (16), `icone-md` (20) e `icone-chao` (32). A cor do ícone acompanha o texto ao lado.
- Ícone acompanha um rótulo; ícone sozinho só com `aria-label` e tooltip.
- Sem emoji na interface.

## Conteúdo e voz

- Português do Brasil, direto e técnico, na segunda pessoa quando fala com o usuário ("Informe a quantidade").
- Botões começam com verbo, em caixa de frase: "Salvar orçamento", "Iniciar produção". No terminal, uma palavra em maiúsculas: "INICIAR", "PAUSAR".
- Use os termos do negócio como a equipe fala: O.S., S.O.D., Ficha F8, Guia O.P., faca, pose, apontamento, setup.
- Mensagens de erro dizem o que fazer: "Informe uma quantidade maior que zero", não "Valor inválido".
- Sem exclamações, sem emoji, sem jargão de TI para o operador.

## Uso com Tailwind 4 + shadcn

Os nomes dos tokens de cor seguem os do shadcn (`background`, `foreground`, `primary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, `sidebar`, `chart-1`…). Copie `tokens.css` para o `globals.css` do app, troque `[data-theme="dark"]` por `.dark` se o projeto usar a classe do shadcn, e exponha os tokens no `@theme inline` do Tailwind 4 (`--color-primary: var(--primary);`, `--color-destaque: var(--destaque);`, `--color-status-producao: var(--status-producao);`…). As classes `fp-*` de `components/bundle.css` são a referência visual dos componentes; no app, aplique os mesmos tokens nas variantes dos componentes shadcn.


---

## Consuming this system (generated — do not edit)

Every path named below is under `project/` in this design system: read `project/api/tokens.md`, not `api/tokens.md`.

11 components are documented without a runnable `components/bundle.js`: read each component’s card, and its README where it has one (`components/<Comp>/README.md`), and build to those guidelines. Tokens: the values are on `api/tokens.md`; a Slides deck or Design canvas also takes `tokens.json` by file path. On a Design canvas, also copy `tokens.css` to `project/ds/<folder>/tokens.css` in the call that installs this system, and link it in each artboard that uses this system, right after the `support.js` line and before the system’s other stylesheets: `<link rel="stylesheet" href="ds/<folder>/tokens.css">` (with one `../` in front for each folder the artboard is in).

**Read, per thing:** a component’s props, parts and examples: `api/components/<Comp>.md`; token values: `api/tokens.md`; stored assets and their paths: `api/assets/<Group>.md`. After this README, fetch the cards and fonts you need in ONE message as parallel calls — none depends on another.

**Two rules.** Before you use a thing — a component, a token group, an icon, an asset — read its card from the index below; a value you did not read from a card is a guess. `tokens.json`, `manifest.json` and `design-system.json` are sources for tools: hand them over. `components/<Comp>/README.md` and `assets/<Group>/README.md` are the long-form second read a card links to; `SKILL.md` and `artifact-type/` beside them are authoring guidance, not needed to consume the system.

## Index (generated — do not edit)

**Tokens**

- `api/tokens.md` — Every token: surface, text, fill, border, chart, palette, type, spacing, radius, shadow, size. (17.4k)

**Icons and assets**

- `api/assets/Logos.md` — 5 files, by asset id. (1.7k)

**Components** (`api/components/<Comp>.md`, 11)

- **Fundamentos**: `AjusteRaios` — Simulador para testar o raio dos cantos ao vivo: arraste o controle e botões, campos, selos, cartões e barras do Gantt mudam na hora
- **Chão de fábrica**: `ApontamentoTerminal` — Tela de apontamento que o operador vê depois de ler o QR Code da O.S.: entrada, saída e ocorrências com um toque · `BotaoSimbolo` — Botão redondo com símbolo universal de controle (iniciar, pausar, próxima etapa, finalizar, ocorrência) para o operador agir sem ler: é o botão do terminal de…
- **Navegação**: `BarraRolagem` — Barra de rolagem fina e discreta para páginas, tabelas, menus e a barra lateral: trilho em scrollbar-track, alça em pílula em scrollbar-thumb · `Sidebar` — Navegação principal do sistema, agrupada pelos quatro módulos
- **Ações**: `Button` — Botão de ação, em seis variantes e três tamanhos; uma ação primary por tela
- **Layout**: `Card` — Contêiner de conteúdo agrupado: indicadores (KPI), resumo de O.S., blocos de formulário
- **Dados**: `DataTable` — Tabela densa para listas de O.S., orçamentos, pedidos e cadastros
- **Formulários**: `Field` — Campo de formulário com rótulo, controle e texto de ajuda ou erro
- **Produção**: `GanttBar` — Linha do tempo da programação: uma linha por máquina, uma barra por O.S., colorida pelo status
- **Status**: `StatusBadge` — Selo com o status de uma O.S. ou etapa: sempre com a palavra, nunca só a cor
