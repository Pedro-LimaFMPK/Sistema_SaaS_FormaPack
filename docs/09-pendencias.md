# Pendências para regularizar

> Lista única de tudo que depende da equipe. Responsáveis sugeridos: confirmar e ajustar. Ao resolver um item, marcar [x] e registrar a data.
> Última atualização: 17/12/2026 — por Júlio César; seção "Design system" incluída em 17/12/2026 por Daniela Novais; seção "Sistema novo — etapa 3" incluída em 17/12/2026 por Pedro, com o Claude
> Tarefas separadas por pessoa: [`docs/tarefas/`](tarefas/) (gerado desta lista; ao concluir, marque aqui e lá).
> Detalhes de cada registro: planilha `Revisao_cadastros_Formapack.xlsx` (pacote de cadastros v2).

## Segurança — urgente (sistemas em produção)
- [x] (conferido em 21/12/2026: os buckets `request-files`, `system-assets` e `plantas-tecnicas` do S1 estão privados e não há política para anônimos; no S2 também não) **S1: arquivos públicos.** O armazenamento `request-files` foi criado público: quem tiver o link de uma arte ou anexo baixa sem login. Conferir no painel do Supabase e tornar privado. — Pedro
- [ ] **S2: chave padrão na API de notas fiscais.** O endpoint `receber-nota-fiscal` aceita uma chave escrita no código se a variável `FATURAMENTO_API_KEY` não estiver configurada. Conferido em 21/12/2026: o valor padrão continua no código (`src/routes/api/public/receber-nota-fiscal.ts`, linha 187) e o S2 recebeu notas nesse dia, provavelmente pelo Google Apps Script. Antes de remover: (1) ver nos Secrets do projeto Lovable "Sistema administrativo" se `FATURAMENTO_API_KEY` existe; (2) ver no Apps Script qual chave ele envia no cabeçalho `x-api-key`; (3) se usar a padrão, cadastrar um valor novo nos Secrets e no script; (4) só então remover o valor padrão do código. — Pedro
- [ ] Confirmar dono (Formapack ou Lovable Cloud) e região dos dois projetos Supabase. — Pedro

## Clientes — Comercial
- [ ] Decidir quais dos **83 prováveis cadastros de teste** (lote de 02/10/2026 com CNPJs inválidos) excluir e quais corrigir. — Jackeline
- [ ] Completar CNPJ/CPF dos demais clientes sem documento válido (107). — Jackeline
- [ ] Buscar de novo as **13 inscrições estaduais** perdidas pelo Excel. — Jackeline
- [ ] Resolver os **10 possíveis duplicados** (ex.: Aline Cafeteria CLI-0002 × CLI-0006; Di Cunto CLI-0189 × CLI-0251). — Jackeline
- [ ] Revisar os 19 valores do campo "faturamento" que não são nota de venda nem romaneio. — Jackeline
- [ ] Exportar clientes do S2 (`clients`) para a mescla. — Júlio

## Fornecedores e insumos — Compras
- [ ] Completar CNPJ de 26 fornecedores e documentação cadastral de 21. — a definir
- [ ] Completar o cadastro dos 5 fornecedores que só aparecem na aba de insumos. — a definir
- [ ] Confirmar duplicados: "Agabê" × "Agabê/ screen"; "Progresso Fitas" × "COMPLEMENTUM / Progresso". — a definir
- [ ] Nomear os 32 insumos sem nome e classificar os 13 do grupo "Não encontrado". — a definir
- [ ] Explicar a coluna "FRETE" da planilha (0, 100, Retirada). — a definir
- [ ] Planilha de bobinas de hot stamping (fabricante, código, cor) para Crown, MP do Brasil e Kurz. — Compras
- [ ] Regra dos papéis no cadastro de insumos (juntar ou não, como o BOPP). — Pedro, Júlio, Compras
- [ ] Vários produtos por solicitação de compra? — Pedro

## Compras — ligações com outros módulos (módulo fechado em 22/12/2026)
- [ ] **Estoque:** ao mover uma solicitação para Finalizado, o Almoxarifado dá entrada do insumo no estoque; consultar o estoque antes de abrir solicitação (D-031). — próxima etapa
- [ ] **Financeiro:** usar a tela Pagamentos (D-033) no fluxo de pagamento; Financeiro mover "Aguardando pagamento" → "Aguardando chegada". — próxima etapa
- [ ] **Usuários e setores:** cadastrar os setores `pcp`, `compras`, `financeiro` (e Almoxarifado) e os cargos; até lá, todos são administradores e veem tudo, inclusive valores (D-024, D-032). — Júlio
- [ ] Ligar o número da O.S. da solicitação à tabela de O.S. quando existir. — a definir
- [ ] Esconder do menu as seções restritas (Pagamentos) para quem não tem acesso. — a definir
- [ ] Cadastro e edição de insumos pela tela (hoje só consulta). — a definir

## Custos e prazos — Orçamento e PCP
- [ ] Informar **custo/hora e tempo de acerto dos 29 equipamentos** (sem isso o orçamento não calcula custo de máquina) e a produtividade das 3 guilhotinas. — Pedro
- [ ] Preço de 31 acabamentos. — Jackeline
- [ ] Prazo de entrega de 48 substratos. — a definir
- [ ] Padronizar a grafia "Couchê" × "Couché" (exige migrar pedidos antigos que guardam o nome). — Júlio

## Ferramentais (facas, clichês)
- [ ] Filtrar os dados de facas antes de entrarem no sistema novo: números repetidos com medidas diferentes (161), clientes sem vínculo (212 nomes), registros sem medidas ou número. — Júlio
- [ ] Copiar os arquivos das facas de `app.formapack.ind.br` (sistema antigo) antes que esse servidor saia do ar. — Pedro

## Design system
- [ ] **Licença web da Helvetica** (D-014): sem ela, Windows, Android e os terminais mostram a sans-serif do sistema no lugar (a Arimo foi descartada, D-023). Decidir a compra. — Giorgio, Daniela
- [ ] **Status "Pausada"**: o botão Pausar leva a O.S. a um estado que ainda não está entre os cinco status (hoje aparece com a cor de "Aguardando"). Decidir se vira status próprio, separado de "Parada". — Daniela, Pedro
- [ ] Validar com o Pedro o uso do fundo branco fixo nos terminais de chão de fábrica (D-018). — Daniela, Pedro
- [ ] Comparar com o `.lovable/design-system.json` do S1 e listar o que muda na migração das telas. — Daniela, Júlio
- [ ] Apresentar o design system à diretoria e validar. — Daniela, Giorgio

## Sistema novo — etapa 3
- [x] (21/12/2026) Criar (ou confirmar) o projeto Supabase da nuvem, região São Paulo, e preencher `.env.local` a partir de `.env.example`. — Pedro
- [x] (21/12/2026) Aplicar as migrações e o seed no projeto (`npx supabase link` + `npx supabase db push --include-seed`, ou pelo conector do Supabase no Claude). — Pedro, com o Claude
- [ ] No painel do Supabase (Authentication → Sign In / Providers), **desligar o cadastro público** (Allow new users to sign up): os usuários são convidados pelo admin. — Pedro
- [ ] Definir o primeiro administrador: `npm run criar-admin -- email@formapack.ind.br`. — Pedro
- [ ] Criar os setores de acesso e seus módulos padrão (exportar os do S2). — Júlio
- [ ] Tokens próprios de cor por módulo (hoje provisórios, D-020). — Daniela

## Sistema novo — porte concluído (21/12/2026)
- [x] (21/12/2026) Cadastrar na Vercel `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY` e `APP_URL`. — Pedro
- [ ] Integrações do Financeiro e robôs (D-027): só depois da infraestrutura e da segurança. Então gerar `FATURAMENTO_API_KEY` e `APPS_SCRIPT_API_TOKEN` novos, cadastrar na Vercel e configurar no Google Apps Script. — Pedro
- [ ] Migrar os dados antigos dos legados (S.O.D., pedidos, notas, entregas, documentos) para o banco novo. — Júlio, Pedro
- [ ] Validar as telas em uso e anotar diferenças em relação aos legados. — equipe
- [ ] Liberar o acesso da equipe ao sistema publicado: hoje a Vercel exige login no time Fmpk para abrir `sistemasaasformapack.vercel.app`. Desligar em Project Settings → Deployment Protection ou ligar um domínio próprio (ex.: `sistema.formapack.ind.br`). — Pedro
- [ ] Ligar "Leaked password protection" no Supabase Auth (alerta de segurança). — Pedro

## Decisões em aberto
- [ ] Permissões por perfil (D-009). — Júlio, Giorgio
- [ ] Romaneios e etiquetas: Expedição ou Financeiro? — Júlio
- [ ] Almoxarifado × Estoque: onde fica cada material? — Júlio, Pedro
- [ ] Revisar a D-005 (funções de servidor no Vercel). — Pedro
- [ ] Aprovação dos custos de infraestrutura (~US$ 55/mês). — Giorgio
- [ ] Exportar usuários, papéis e setores do S2. — Júlio

## Infraestrutura física
- [ ] Ativar o segundo HD do servidor e espelhar. — Pedro
- [ ] Configurar o desligamento automático pelo alerta do nobreak. — Pedro
- [ ] Confirmar o plano Google e o espaço para o backup externo. — Júlio
