# Sistema Interno Formapack

Sistema de gestão da Formapack, indústria gráfica de embalagens (caixas rígidas, cartuchos, sacolas, food box). Unifica dois sistemas legados feitos no Lovable e cobre orçamento, pedidos, produção, estoque, expedição e financeiro.

Idioma: interface, documentação e mensagens de commit em português do Brasil.

## Onde está o contexto
- `docs/01-decisoes.md` — decisões tomadas (D-001 a D-028). Não contrariar uma decisão sem registrar uma nova.
- `docs/06-mapa-modulos.md` — módulos, seções e o escopo da etapa atual.
- `docs/03-glossario.md` — termos do negócio (S.O.D., F8, O.S., Guia O.P., setores).
- `docs/08-cadastros-mestres.md` e `docs/dados/` — cadastros mestres tratados (schema, seed, dicionário de dados).
- `docs/09-pendencias.md` — o que depende da equipe.
- `docs/10-design-system.md` — padrão visual: cores, tipografia, raios, temas, componentes e botões do terminal (D-012 a D-018).
- `design-system/` — cópia dos arquivos do design system (tokens.css, tokens.json, components/bundle.css, documentação de cada componente e previews). `public/brand/` — logos em SVG.
- Os documentos-fonte ficam no Projeto "Sistema Interno Formapack" no claude.ai; ao mudar uma decisão aqui, avisar para atualizar lá.

## Stack (D-004)
- **TanStack Start** (React 19, funções de servidor), TanStack Router, React Query, Tailwind CSS 4, componentes shadcn/Radix. Mesma stack dos legados, para reaproveitar código.
- **Supabase** (Postgres, Auth, Storage, Realtime), região São Paulo. Migrações em `supabase/migrations`, carga em `supabase/seed.sql`.
- **Vercel** para a aplicação, funções na região São Paulo. Funções de servidor do TanStack Start rodam no Vercel; Edge Functions do Supabase só para rotinas agendadas e webhooks (D-005, em revisão).
- Ambiente: um único projeto Supabase na nuvem, sem Supabase local nem homologação (D-019). Antes de publicar, mostrar prévia local (`npm run dev`) para validação.

## Interface (D-012 a D-018)
- Seguir `docs/10-design-system.md`. Copiar `design-system/tokens.css` para o `globals.css` (trocar `[data-theme="dark"]` por `.dark`) e expor os tokens no `@theme inline` do Tailwind 4.
- As classes `fp-*` de `design-system/components/bundle.css` e os `preview.html` são a referência visual; no app, aplicar os mesmos tokens nas variantes dos componentes shadcn (ex.: variante `destaque` no Button).
- Nenhuma cor, fonte, raio ou espaçamento fixo no código: sempre pelos tokens (nomes no padrão shadcn: `background`, `foreground`, `primary`, `destaque`, `status-*`…).
- Helvetica Bold em títulos e botões de destaque, Regular no texto base, sem Arimo e sem outra fonte (D-014, D-023); raio de 15px; temas fundo branco e fundo preto; terminal de chão de fábrica sempre no fundo branco, com os botões de símbolo (D-016).
- Logos em `public/brand/`: colorida sobre fundo claro, branca sobre a barra lateral e o tema escuro; símbolo para favicon e cabeçalho do terminal. Não recolorir nem redesenhar.
- Ícones Lucide; status sempre com a palavra, nunca só pela cor.
- A fonte oficial é o design system no claude.ai (link em `docs/10-design-system.md`); se ele mudar, atualizar a cópia em `design-system/`.

## Sistemas legados (código de referência, não alterar)
- **S1 — formapackorc:** S.O.D., orçamento (motor de cálculo, markup divisor, alocação de equipamentos), pedidos com Guia O.P., ficha F8, catálogo de facas, PCP, aprovação de arte por link, PDFs gerados no navegador (jsPDF), integração com Monday e Resend. Tem testes do motor de orçamento.
- **S2 — controledevigencias:** HUB e **modelo de acesso** (papéis `app_role`, setores com módulos padrão, `profiles.allowed_modules`, funções `has_role`/`can_*` no banco, auditoria), faturamento por integração de notas, romaneios, etiquetas, logística (rotas, motoristas, veículos), documentos e vencimentos.
- Reaproveitar funções e componentes; otimizar o que puder. Os dois usam projetos Supabase e logins diferentes: o sistema novo tem um só.
- Dependência do Lovable a trocar: o FormaFinder (S1) usa o gateway de IA do Lovable.

## Regras de segurança
- RLS ligado em todas as tabelas. Políticas por perfil ainda pendentes (D-009); enquanto isso, só usuários logados leem, e o perfil administrador vê tudo.
- Buckets do Storage **privados**, com links assinados (no S1 havia um bucket público: não repetir).
- Nenhuma chave ou senha com valor padrão no código (no S2 havia uma): variáveis de ambiente obrigatórias, falhar se faltarem.
- A chave `service_role` só em código de servidor.
- DHO/RH e Financeiro guardam dados pessoais e fiscais (LGPD): acesso restrito e auditado.

## Regras de dados
- IDs dos cadastros do S1 (clientes, substratos, acabamentos, equipamentos) são mantidos: pedidos antigos apontam para eles.
- Não renomear substratos sem migrar os pedidos que guardam o nome.
- Facas e ferramentais ainda não entram (dados em revisão pela equipe).
- Correções de dados entram como migração, nunca editando o seed à mão.

## Módulos (D-007)
HUB → Comercial · Compras · Produção · Estoque · Expedição · Financeiro/Administrativo, mais Cadastros e Configurações. Produção tem as seções: Pré-Impressão/Desenvolvimento (recebe as S.O.D. do Comercial, D-008), PCP, Almoxarifado, Qualidade, Corte/Refile, Impressão Offset, Impressão Silk (inclui verniz), Laminação, Corte e Vinco, Hotstamping, Fresa, Colagem Automática, Montagem de Caixa Rígida, Acabamento (D-010). Cada setor terá apontamento por QR Code no tablet.

## Como trabalhar
- Comandos: `npm run dev` (prévia em http://localhost:3000), `npm run build`, `npm run typecheck`, `npm run lint`, `npm run verificar-tokens` (barra cor, fonte ou raio fixo em `src/`). Ver `README.md`.
- Etapas pequenas e validadas: antes de codar uma etapa, mostrar o plano (pastas, rotas, tabelas) e esperar a validação do Júlio.
- Ao concluir uma etapa, atualizar `docs/` e listar o que precisa ser registrado no Projeto.
