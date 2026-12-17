# Plano da etapa 3 — wireframe inicial + HUB

> Proposto pelo Claude em 17/12/2026, a pedido do Pedro. **Validado pelo Pedro em 17/12/2026**, com as respostas da seção 8. **Implementado em 17/12/2026** (seção 9).
> Escopo: `docs/06-mapa-modulos.md` §6. Sem regras de negócio.

## 1. Ambiente encontrado
| Item | Situação | Consequência |
|---|---|---|
| Node 24 / npm 11 | ok | Gerenciador: **npm** (o bun dos legados não está instalado) |
| Docker | não instalado | Não é necessário: o banco é o projeto Supabase na nuvem |
| Supabase CLI | via `npx supabase` | ok |
| Legados | usam `@lovable.dev/vite-tanstack-config` (alvo Cloudflare) | O app novo usa `vite.config.ts` próprio, com o preset **vercel** do Nitro |

## 2. Estrutura de pastas
```
/
├─ CLAUDE.md, docs/, design-system/, public/brand/   (já no repo)
├─ legado/                      (fora do git e do build)
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/
│  │  ├─ 20261217000000_cadastros_mestres.sql   (já existe)
│  │  └─ 20261217010000_acesso.sql              (novo: papéis, setores, módulos, auditoria)
│  └─ seed.sql                                   (já existe; + módulos e setores de acesso)
├─ src/
│  ├─ styles/globals.css        tokens.css (.dark) + @theme inline + barra de rolagem
│  ├─ components/
│  │  ├─ ui/                    shadcn ajustado aos tokens (button, input, label, table, dropdown, tooltip…)
│  │  ├─ ds/                    componentes do design system (lista na seção 4)
│  │  └─ layout/                AppShell, Sidebar, Topo, TrocaTema
│  ├─ lib/
│  │  ├─ modulos.ts             mapa de módulos e seções (fonte única da navegação)
│  │  ├─ acesso.ts              useAcesso(): papel, setor, módulos liberados (porta do S2)
│  │  ├─ tema.ts                claro/escuro (classe .dark, salvo no navegador)
│  │  └─ supabase/              cliente do navegador e do servidor; env obrigatória
│  └─ routes/                   (seção 3)
├─ .env.example                 VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY — sem valores
└─ package.json, vite.config.ts, tsconfig.json, eslint.config.js, .prettierrc
```

## 3. Rotas (TanStack Router, arquivos)
| Rota | Tela | Observação |
|---|---|---|
| `/login` | Login (e-mail + senha, Supabase Auth) | Logo colorida, tema do escritório |
| `/` | → `/hub` | |
| `/hub` | HUB: um cartão por módulo liberado | Admin vê os 8 |
| `/$modulo` | → primeira seção do módulo | `$modulo` validado contra `lib/modulos.ts` (404 se não existir) |
| `/$modulo/$secao` | Frame da seção: título, descrição, origem (S1/S2/novo), "Em construção" | Bloqueado se o módulo não estiver liberado → volta ao HUB |
| `/cadastros/$secao` | Lista somente leitura (DataTable) | clientes, fornecedores, insumos, substratos, acabamentos, equipamentos, setores produtivos, categorias |
| `/configuracoes/$secao` | Frames: usuários, setores e acessos, auditoria, aparência | Só admin nesta etapa |
| `/terminal` | Escolha do setor produtivo | Sempre tema claro, sem barra lateral |
| `/terminal/$setor` | Esqueleto do apontamento: cabeçalho com símbolo, O.S. exemplo, BotaoSimbolo | Dados fictícios fixos, sem gravar |

Todas as rotas, menos `/login`, exigem sessão.

### Seções por módulo (`lib/modulos.ts`, a partir de `06-mapa-modulos.md`)
- **Comercial:** Gerenciamento de contas · Clientes · S.O.D. · Orçamentos · Pedidos · Métricas
- **Compras:** Fornecedores · Insumos · Cotações e avaliação · Facilities · Compras e empenho de substratos
- **Produção:** Pré-Impressão/Desenvolvimento · PCP · Almoxarifado · Qualidade · Corte/Refile · Impressão Offset · Impressão Silk · Laminação · Corte e Vinco · Hotstamping · Fresa · Colagem Automática · Montagem de Caixa Rígida · Acabamento (agrupados no menu em "Planejamento e apoio" e "Setores produtivos")
- **Estoque:** Controle de estoque · Itens ativos e inativos
- **Expedição:** Entregas · Rotas, motoristas e veículos
- **Financeiro/Administrativo:** Faturamento · Etiquetas e romaneios · Documentos e vencimentos · Emissão de NF-e · Pagamentos · DHO/RH
- **Cadastros** e **Configurações:** acima

## 4. Componentes do design system
Tokens: `design-system/tokens.css` copiado para `globals.css` (`[data-theme="dark"]` → `.dark`), todos expostos no `@theme inline` (`--color-destaque`, `--color-status-*`, `--radius-*`, `--spacing-*`, tipografia). Fonte Arimo empacotada no app (`@fontsource/arimo`, sem CDN), pilha Helvetica → Arimo → Arial.

| Componente | Base | O que muda |
|---|---|---|
| Button | shadcn `button` | Variantes `primary`, `destaque`, `secondary`, `outline`, `ghost`, `destructive`; tamanhos `default` 40px, `sm` 32px, `chao` 72px |
| Field | `label` + `input` | Rótulo sempre visível (estilo `rotulo`), ajuda e erro embaixo |
| StatusBadge | novo | Palavra + marcador de forma; 5 status |
| Card / CardKpi | shadcn `card` | Borda sem sombra; KPI em `display` |
| DataTable | shadcn `table` | Cabeçalho `muted` + `rotulo`, linhas 44px, números à direita, busca simples |
| Sidebar | própria | Verde-escura, logo branca, módulos liberados, item ativo com quadrado laranja de 6px |
| BotaoSimbolo | novo | 96px com rótulo (terminal) e 40px sem rótulo |
| ApontamentoTerminal | novo | Esqueleto da tela do operador |
| Logo | novo | Colorida / branca / símbolo de `public/brand/` |
| TrocaTema | novo | Claro ↔ escuro no escritório |

Nenhum valor fixo de cor, fonte, raio ou espaço: uma regra de lint/grep confere `#hex`, `rgb(`, `px` soltos em `src/`.

## 5. Tabelas de acesso (migração `acesso.sql`, modelo do S2 com nomes em português)
| Tabela / objeto | Campos | Para quê |
|---|---|---|
| `papel_app` (enum) | `admin`, `gestor`, `usuario`, `operador` | Papel do usuário (ver pergunta 3) |
| `modulos` | `slug` pk, `nome`, `ordem` | Os 8 módulos; chave das permissões |
| `setores_acesso` | `id`, `nome`, `slug`, `papel_base`, `ativo` | Setores da empresa para acesso (≠ `setores_produtivos`) |
| `setor_modulos` | `setor_id`, `modulo_slug` | Módulos padrão de cada setor |
| `perfis` | `id` (= `auth.users`), `nome`, `email`, `setor_id`, `modulos_liberados text[]` (nulo = herda do setor), `ativo` | Dados do usuário |
| `usuario_papeis` | `user_id`, `papel` | Papel de cada usuário |
| `auditoria` | `id`, `user_id`, `acao`, `entidade`, `detalhes jsonb`, `criado_em` | Registro de ações (só admin lê; grava por função) |
| `tem_papel(papel)`, `eh_admin()`, `pode_acessar_modulo(slug)` | funções `security definer`, `search_path` fixo | Usadas nas políticas RLS e no app |
| gatilho `novo_usuario` | cria o perfil | **Sem** virar admin automaticamente (no S2 o 1º cadastro virava admin) |

Regra desta etapa (D-009 pendente): admin vê tudo; os demais veem `modulos_liberados` ou, se nulo, os do setor. Sem setores de acesso preenchidos além de um exemplo, até a equipe exportar os do S2.
Cadastro público desligado: usuários são criados pelo admin. O primeiro admin é criado por um script de servidor (`npm run criar-admin`), com a `service_role` lida do `.env.local`.

## 6. Passos e commits
1. `chore: estrutura inicial do repositório` (CLAUDE.md, docs, design system, supabase, .gitignore)
2. `feat: app TanStack Start com Tailwind 4, lint e typecheck`
3. `feat: design system — tokens, fonte e componentes base`
4. `feat: supabase — cliente, variáveis de ambiente e migração de acesso`
5. `feat: login e proteção das rotas`
6. `feat: barra lateral, HUB e troca de tema`
7. `feat: frames dos módulos e seções`
8. `feat: cadastros mestres somente leitura`
9. `feat: terminal de apontamento (esqueleto)`
10. `docs: atualização da etapa 3`

Conferência final: `build`, `typecheck` e `lint` sem erros; migrações + seed aplicadas no projeto Supabase da nuvem; capturas de login, HUB, um módulo e terminal nos dois temas.

## 7. Fora desta etapa
Regras de negócio, orçamento, pedidos, O.S., migração de dados dos legados além do seed, facas, deploy em produção.

## 8. Respostas do Pedro (17/12/2026)
1. **Banco:** um único projeto Supabase na nuvem. Sem Supabase local, sem Docker e sem projeto de homologação. O repositório local só guarda os arquivos. Antes de publicar, mostrar uma prévia local para validação.
2. **Cores por módulo:** usar a paleta azul-marinho, verde, branco e laranja (tokens `foreground`, `primary`, `background`, `destaque` e derivados) até a Daniela definir tokens próprios.
3. **Papéis:** `admin`, `gestor`, `usuario`, `operador` aprovados como base até a D-009.
4. **Paletização:** fora desta etapa.

## 9. Como ficou (17/12/2026)
- **Rotas:** `/login`, `/hub`, `/$modulo/$secao` (frames), `/cadastros/$secao` (leitura), `/configuracoes/$secao` (frames), `/terminal` e `/terminal/$setor`. Paletização ficou fora.
- **Módulos e seções:** `src/lib/modulos.ts` é a fonte única da navegação (HUB, barra lateral, frames).
- **Acesso:** `meu_acesso()` no banco devolve papéis, setor e módulos; `useAcesso()` filtra HUB e barra lateral; telas de módulo não liberado voltam ao HUB. Quem garante o acesso é o RLS.
- **Design system:** tokens em `src/styles/globals.css` (escalas padrão do Tailwind removidas: só existem classes dos tokens); utilitários `texto-*` para a tipografia; `npm run verificar-tokens` barra valores fixos.
- **Modo prévia:** com `VITE_MODO_PREVIA=1` no `.env.local`, o `npm run dev` mostra as telas sem Supabase (admin fictício, cadastros lidos dos CSVs). Só existe no servidor de desenvolvimento; o build de produção não o contém (conferido).
- **Banco:** as duas migrações e o seed foram validados num Postgres limpo (PGlite), com testes das regras de acesso (admin vê os 8 módulos; usuário vê os do setor ou a lista própria; usuário comum não consegue se dar o papel admin). Ainda **não** foram aplicados no projeto Supabase da nuvem (pendência).
- **Verificação:** build, typecheck, lint e verificar-tokens sem erros; prévia conferida no navegador (login, HUB, módulo, cadastros, terminal; temas claro e escuro; celular).
- **Diferença do plano:** cadastros e configurações usam a mesma rota de frame; só Cadastros tem rota própria com tabela.

## 10. Fluidez (17/12/2026, pedido do Pedro)
- **Fonte:** Helvetica Bold/Regular da D-014, sem Arimo (D-023; a D-022 foi revogada).
- **Menu lateral:** ao deixar o mouse sobre um módulo (110 ms), a lista dele abre deslizando, com os itens em cascata; descer pela lista não a fecha; parar sobre outro módulo abre esse e fecha o anterior. Durante a animação (380 ms) nenhum outro módulo abre, para o item que passa sob o mouse não disparar sem querer. Ao sair do menu, volta ao módulo da tela atual.
- **Troca de tela ("varredura"):** View Transitions do TanStack Router. A tela anterior recua e esmaece; uma faixa verde com borda laranja atravessa a área de conteúdo e revela a tela nova (650 ms, faixa e revelação sincronizadas). Barra lateral e topo ficam parados.
- **Reduzir movimento:** as animações ficam ligadas mesmo com a opção do Windows ligada (esta máquina tem a opção ligada, por isso antes não se via animação nenhuma).
