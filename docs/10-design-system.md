# Design System Formapack

> Padrão visual e de interface do sistema interno. Decisões D-012 a D-018 (`01-decisoes.md`).
> Responsável: Daniela Novais (UI Designer). Registrado em 17/12/2026 — por Daniela Novais, com o Claude.
> Fonte oficial dos valores: o design system no claude.ai, https://claude.ai/artifact/Q6oBWJ2CsF7qhurbsj518E (arquivos `project/tokens.json`, `project/tokens.css`, `project/components/bundle.css`). Se este documento e o design system divergirem, vale o design system.
> Telas de referência: canvas "Formapack — Programação da produção", https://claude.ai/artifact/6GN86gysxgHdvqQW7bExSa (fundo branco, fundo preto e esboço interativo).
> **No repositório:** cópia dos arquivos do design system (versão 1797507560-0303, conferida em 17/12/2026) em `design-system/` (tokens, componentes, documentação e previews) e logos em `public/brand/`.

## 1. Como aplicar no código
- A stack já usa Tailwind 4 + shadcn/Radix. Os nomes das cores seguem os do shadcn (`background`, `foreground`, `primary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, `sidebar`, `chart-1`…), então `tokens.css` entra direto no `globals.css`.
- Trocar o seletor `[data-theme="dark"]` por `.dark` se o projeto usar a classe do shadcn.
- Expor os tokens no `@theme inline` do Tailwind 4 (`--color-primary: var(--primary);`, `--color-destaque: var(--destaque);`, `--color-status-producao: var(--status-producao);`…).
- As classes `fp-*` do `bundle.css` são a referência visual de cada componente; no app, aplicar os mesmos tokens nas variantes dos componentes shadcn (ex.: nova variante `destaque` no `buttonVariants`).
- Nenhuma cor, fonte, raio ou espaçamento fixo no código: sempre pelos tokens.

## 2. Marca e logo
- Logo extraída do arquivo original `LogoFormaPack-curvas.pdf` (vetor, sem redesenho). Arquivos no design system, grupo Logos: `formapack-logo.svg` (colorida), `formapack-logo-branco.svg`, `formapack-simbolo.svg`, `formapack-simbolo-branco.svg` e o PDF original.
- Colorida sobre fundo claro; branca sobre a barra lateral, o verde da marca e o tema escuro.
- Símbolo sozinho só onde a logo não cabe (ícone do app, favicon, cabeçalho do terminal). Altura mínima: 24px.
- Não redesenhar, recolorir parcialmente, distorcer nem aplicar sombra. A tagline "Premium Packaging" pertence à logo.

## 3. Cores
Cores exatas da marca: laranja **#F36218**, verde **#176042**, cinza **#656262**.

Regras:
- **Verde age:** ação principal (`primary`), uma por tela.
- **Laranja chama:** logo, anel de foco, linha do "agora" no Gantt e o botão de criação/QR Code (`destaque`, laranja escurecido #C54A04 para o texto branco passar 4,5:1).
- **Texto principal:** azul-marinho **#031027** no tema claro (D-013).
- Status nunca só pela cor: sempre com a palavra.
- Escalas `laranja-*`, `verde-*`, `cinza-*` são primitivas; usar sempre os tokens semânticos.

| Token | Claro | Escuro |
|---|---|---|
| `background` | #ffffff | #121111 |
| `foreground` | #031027 | #fbfafa |
| `card` | #ffffff | #1b1a1a |
| `muted` / `muted-foreground` | #f2f1f1 / #656262 | #262424 / #b2b0b0 |
| `sidebar` / `sidebar-foreground` | #002415 / #e4f0e9 | #0f0e0e / #e5e4e4 |
| `sidebar-accent` | #094c32 | #262424 |
| `primary` / `primary-foreground` | #176042 / #ffffff | #8bae9b / #002415 |
| `secondary` / `secondary-foreground` | #e4f0e9 / #094c32 | #24312b / #ccded4 |
| `accent` / `accent-foreground` | #fee7df / #83340f | #3a2417 / #ffab8a |
| `destaque` / `destaque-foreground` | #c54a04 / #ffffff | #ff8554 / #411907 |
| `destructive` / `destructive-foreground` | #b42318 / #ffffff | #f97066 / #2b0805 |
| `border` | #e5e4e4 | #353232 |
| `input` | #888585 | #656262 |
| `ring` (foco) | #f36218 | #ff8554 |

### Status de produção (O.S.)
| Status | Sólido (Gantt) claro / escuro | Selo fundo / texto (claro) | Marcador |
|---|---|---|---|
| Aguardando | #656262 / #b2b0b0 | #f2f1f1 / #4f4c4c | círculo vazado |
| Em setup | #b7791f / #f0b54a (texto #2a1c00) | #fdf3d8 / #7a4e00 | círculo |
| Em produção | #1d5fb0 / #6ea8f2 | #e8f0fb / #174a8a | círculo |
| Parada (ocorrência) | #b42318 / #f97066 | #fdecea / #912018 | losango |
| Concluída | #176042 / #8bae9b | #e4f0e9 / #094c32 | círculo |

- Atraso não é status: é um aviso à parte (anel vermelho na barra do Gantt e "Atrasada" em texto).
- Gráficos usam `chart-1` a `chart-5` nessa ordem (verde, laranja, azul, cinza, âmbar).

## 4. Tipografia (D-014)
- Família única: **Helvetica** (`Helvetica, "Helvetica Neue", Arimo, Arial, sans-serif`).
- **Helvetica Bold (700):** títulos e números de destaque (`display`, `h1`, `h2`, `h3`, `chao-numero`, `chao-titulo`) e botões que precisam se destacar (`primary`, `destaque`, `destructive`, botões grandes do chão de fábrica e rótulo do botão de símbolo).
- **Helvetica Regular (400):** todo o texto base (`body-lg`, `body`, `small`, `rotulo`, `chao-corpo`), campos, tabelas, selos e botões neutros (`secondary`, `outline`, `ghost`).
- Sem outros pesos e sem itálico.
- Onde a Helvetica não vem instalada (Windows, Android, terminais) a pilha cai para Arimo (Google Fonts, mesmas medidas) e depois Arial. Uso da Helvetica em todos os aparelhos exige licença web (pendência).
- Números sempre tabulares (`font-variant-numeric: tabular-nums`) em tabelas, KPIs e terminais. Códigos (O.S., SKU, lote) em fonte mono.
- Formato brasileiro: 5.000 un. · R$ 1.234,50 · 11/12/2026 · 14h30.

| Estilo | Tamanho / linha | Peso | Uso |
|---|---|---|---|
| `display` | 40/44 | 700 | KPI principal |
| `h1` | 32/38 | 700 | título da página (um por tela) |
| `h2` | 24/30 | 700 | seção |
| `h3` | 19/26 | 700 | cartão, diálogo |
| `body-lg` | 17/26 | 400 | leitura longa |
| `body` | 15/22 | 400 | padrão da interface |
| `small` | 13/18 | 400 | metadados, ajuda |
| `rotulo` | 12/16, +0,08em, MAIÚSCULAS | 400 | cabeçalho de tabela, rótulo de campo, selo |
| `codigo` | 14/20, mono | 400 | O.S., SKU, lote |
| `chao-numero` | 64/68 | 700 | número da O.S. no terminal |
| `chao-titulo` | 32/38 | 700 | setor no terminal |
| `chao-corpo` | 22/30 | 400 | dados da O.S. no terminal |
| `chao-botao` | 24/28 | 700 | botões do terminal |

Fontes testadas e não adotadas: Futura Md BT (base inicial) e Gotham (algarismos sem largura fixa; arquivo vindo de site sem licença).

## 5. Espaço, formas e medidas
- Grade de 4px: `space-1` 4 · `space-2` 8 · `space-3` 12 · `space-4` 16 · `space-5` 20 · `space-6` 24 · `space-8` 32 · `space-10` 40 · `space-12` 48 · `space-16` 64.
- **Raio único de 15px** em `radius-none`, `radius-sm`, `radius-md` e `radius-lg` (D-015). `radius-full` só para pontos de status, círculos dos botões de símbolo e alça da barra de rolagem. Todo canto lê esses tokens; o componente AjusteRaios do design system simula outros valores.
- Bordas (`border`) separam superfícies; sombras só no que flutua (`shadow-md` menus e item arrastado, `shadow-lg` diálogos).
- Alvos de toque: 40px no escritório (`alvo-toque`), 72px no chão de fábrica (`alvo-toque-chao`), com pelo menos 12px entre botões.
- Linha de tabela densa: 44px. Barra lateral: 248px.
- Foco de teclado: 2px de folga na cor do fundo + anel sólido de 2px em `ring`. Nunca remover.

## 6. Barra de rolagem (D-017)
- Fina: 8px (`barra-rolagem`), alça em pílula com 2px de folga, sem setas.
- Alça `scrollbar-thumb` sobre trilho `scrollbar-track`; hover em `scrollbar-thumb-hover`. Na barra lateral, alça `scrollbar-sidebar-thumb` sobre a própria `sidebar`.
- Chrome, Edge e Safari via `::-webkit-scrollbar`; Firefox via `scrollbar-color` (espessura fina do próprio navegador).

## 7. Temas (D-018)
- Dois temas: **claro (fundo branco)** e **escuro (fundo preto)**, com os mesmos tokens. O escritório pode oferecer a troca.
- O **terminal de chão de fábrica usa sempre o tema claro**.

## 8. Componentes
| Componente | Resumo |
|---|---|
| Button | Variantes `primary` (verde), `destaque` (laranja, criar / Ler QR Code), `secondary`, `outline`, `ghost`, `destructive`; tamanhos padrão 40px, `sm` 32px, `chao` 72px. Rótulo começa com verbo, caixa de frase. |
| Field | Rótulo sempre visível (estilo `rotulo`), campo 40px, ajuda/erro embaixo; erro diz como corrigir. |
| StatusBadge | Selo com palavra + marcador de forma; cinco status (seção 3). |
| Card | Borda, não sombra; um KPI por cartão; sem faixa colorida lateral. |
| DataTable | Cabeçalho `muted` + `rotulo`, linhas 44px, número da O.S. clicável na 1ª coluna, números à direita, status sempre com selo. |
| Sidebar | Verde-escura, logo branca, módulos agrupados; item ativo com fundo `sidebar-accent` e quadrado laranja de 6px. Só mostra o que o perfil acessa. |
| GanttBar | Uma linha por máquina, uma barra por O.S. na cor do status; setup como barra própria; atraso = anel vermelho; linha laranja do "agora". |
| BotaoSimbolo | Botão redondo de 96px com símbolo e rótulo embaixo, para o terminal (ver abaixo). Versão 40px sem rótulo para o escritório. |
| ApontamentoTerminal | Tela do operador após ler o QR Code: setor, número da O.S. em 64px, dados, progresso e BotaoSimbolo. Sem digitação livre. |
| BarraRolagem | Seção 6. |
| AjusteRaios | Simulador de raio (só demonstração). |
| TelaPCP | Tela completa de exemplo com seletor fundo branco / fundo preto (só demonstração). |

### Botões de símbolo no chão de fábrica (D-016)
| Ação | Símbolo | Cor = status que a ação gera |
|---|---|---|
| Iniciar | ▶ | azul (`status-producao`) |
| Pausar | ❚❚ | âmbar (`status-setup`) |
| Próxima etapa | ▶❚ | contorno `foreground` |
| Finalizar | ✓ | verde (`status-concluida`) |
| Ocorrência | ! | vermelho (`destructive`) |

- O rótulo embaixo é obrigatório. Parada de máquina é sempre Ocorrência; o ✓ é só Finalizar.
- Só aparecem as ações válidas, sempre na mesma ordem:
  - Aguardando → Iniciar
  - Em setup → Próxima etapa, Ocorrência
  - Em produção → Pausar, Finalizar, Ocorrência
  - Pausada → Iniciar, Finalizar
  - Parada → Iniciar (retomar), Finalizar
- Finalizar e Ocorrência pedem confirmação em tela cheia (Finalizar: quantidade boa e refugo; Ocorrência: lista de motivos em botões). Cada ação pode ser desfeita por alguns segundos.

## 9. Iconografia e textos
- Ícones: Lucide (`lucide-react`, já no shadcn), traço 2px, 16/20/32px. Ícone sozinho só com `aria-label`. Sem emoji.
- Português do Brasil, direto. Botões com verbo ("Salvar orçamento"); no terminal, uma palavra em maiúsculas ("INICIAR"). Termos da equipe: O.S., S.O.D., Ficha F8, Guia O.P., faca, pose, apontamento, setup. Erros dizem o que fazer.

## 10. Pendências do design system
Ver `09-pendencias.md`, seção "Design system".
