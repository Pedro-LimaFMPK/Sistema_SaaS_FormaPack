# Mapa de módulos do sistema (HUB Formapack)

> Fonte: "sessões_sistema.pdf", desenhado pelo Júlio César (17/12/2026), com os ajustes combinados no mesmo dia. Sugestões do Claude ainda não aprovadas estão marcadas com 💡.
> Whiteboard do mapa: https://claude.ai/artifact/9eQqxheNUBJdzc7SSDpS42
> Última atualização: 17/12/2026 — por Júlio César; etapa 3 (wireframe + HUB) concluída em 17/12/2026 por Pedro, com o Claude
> Origem: 🟢 aproveitar e otimizar o que existe nos sistemas Lovable (S1 = formapackorc, S2 = controledevigencias) · 🆕 construir do zero

## 1. HUB Formapack
Tela inicial com acesso aos módulos. Cada usuário vê só os módulos do seu perfil. **Regras de permissão: pendentes (D-009).** Base técnica: o modelo de acesso do S2 (papéis + setores + módulos por usuário), ver `07-analise-sistema-vigencias.md`.

## 2. Módulos

| Módulo | Seções | Origem |
|---|---|---|
| **Comercial** | **Gerenciamento de contas** (área principal: carteira por marca, radar de pendências, funil, faturamento e comissões, com Clientes e Métricas comerciais em abas — D-028), Sistema S.O.D. (abertura da solicitação), Item de repetição, Sistema de Orçamento, Gestão de Pedidos, Previsões de entrega | 🟢 S1 |
| **Compras** | Cadastro de fornecedores e Cadastro de insumos 🟢 planilha CADASTRO_FORNECEDORES, Cotações e avaliação de fornecedores (o S2 tem telas para isso, sem dados em uso: confirmar se aproveita), Facilities 🆕, Compras e empenho de substratos 🆕 | Misto |
| **Produção** | **Pré-Impressão / Desenvolvimento** 🟢 S1 (recebe as S.O.D. do Comercial; prototipagem, ficha F8, catálogo de facas, aprovação de arte), **PCP** 🟢 S1 (ordens, HUB O.S., métricas, painel de TV), Almoxarifado, Qualidade, Corte/Refile, Impressão Offset, Impressão Silk (inclui Verniz), Laminação, Corte e Vinco, Hotstamping, **Fresa**, Colagem Automática, **Montagem de Caixa Rígida**, Acabamento 🆕. Cada setor com apontamento por QR Code | Misto |
| **Estoque** | Controle de estoque (entrada e retirada) 🟢 S1 (tela existente), Lista de itens ativos/inativos 🟢 S2 (produtos e histórico de movimentação) | 🟢 parcial |
| **Expedição** | Solicitações e controle de entregas 🟢 S2, Rotas, motoristas e veículos 🟢 S2, Paletização 💡🆕 | Misto |
| **Financeiro / Administrativo** | Faturamento (notas recebidas da integração, bancos, remessa) 🟢 S2, Etiquetas e romaneios 🟢 S2, Documentos e controle fiscal / vencimentos 🟢 S2, Emissão de NF-e 🆕, Pagamentos 🆕, DHO/RH e registro de funcionários 🆕 | Misto |

## 3. Bancos de dados (cadastros mestres)
Dados tratados no pacote `Formapack_cadastros_mestres_v2` (ver `08-cadastros-mestres.md`).

| Cadastro | Fonte |
|---|---|
| Clientes | S1 (tratado); S2 (`clients`) ainda a exportar e mesclar |
| Representantes comerciais | Nomes do cadastro de clientes do S1 (D-028: Sara → Formapack, Plaza → Rodrigo Plaza) |
| Fornecedores e insumos | Só a planilha CADASTRO_FORNECEDORES.xlsx (tratada) |
| Substratos, Acabamentos, Maquinários | S1 (tratados) |
| Usuários, papéis e setores | S2 (a exportar) |
| Ferramentais (facas, clichês etc.) | Fora por ora: dados com muitos conflitos, a equipe vai filtrar |
| Tintas / Pantones | S1 (paleta) |
| Transportadoras, motoristas e veículos | S2 |

## 4. Decisões e pendências deste mapa
- ✅ **D-008:** Pré-Impressão e Desenvolvimento ficam juntos dentro de Produção. O Comercial abre a S.O.D.; a solicitação chega nessa seção.
- ✅ **D-010:** Verniz faz parte de Impressão Silk; Fresa e Montagem de Caixa Rígida têm seção própria de apontamento em Produção.
- ⏳ **D-009:** permissões por perfil a definir. O HUB passa a filtrar os módulos assim que as regras estiverem definidas.
- ❓ Romaneios e etiquetas: hoje estão no S2 junto do faturamento. Ficam em Expedição ou Financeiro? (💡 gerar em Expedição, consultar em Financeiro)
- ❓ Almoxarifado × Estoque (💡 Estoque guarda o saldo; Almoxarifado é a retirada para a O.S. no chão de fábrica).

## 5. Sugestões de inclusão 💡
**Caminho de um pedido:** Comercial (S.O.D. e orçamento) → Pré-Impressão/Desenvolvimento → Comercial (pedido aprovado) → PCP (O.S.) → setores produtivos (QR Code) → Estoque (baixa) → Expedição (romaneio e entrega) → Financeiro (NF e recebimento). Compras abastece o Estoque e empenha substrato para a O.S.

**Outras inclusões:** Configurações do sistema (usuários, papéis, setores, auditoria, parâmetros de custo; base no S2), painel da diretoria no HUB, comprovante de entrega, pedido de compra e recebimento, contas a pagar/receber. Emissão de NF-e exige emissor integrado e certificado digital. DHO/RH e Financeiro com acesso restrito e registrado (LGPD).

**Cadastros a criar:** clichês, operadores, condições de pagamento.

## 6. Etapa 3 no Claude Code: wireframe inicial + HUB — ✅ concluída (17/12/2026)
> Implementação em `docs/11-plano-etapa-3.md`. Paletização ficou fora (decisão do Pedro); as cores dos módulos seguem a D-020.

**Escopo:** estrutura navegável de telas, sem regras de negócio.
1. Criar o repositório novo do sistema (TanStack Start + Supabase, mesma stack dos legados), com `CLAUDE.md` e `docs/` (D-003).
2. Migração dos cadastros mestres (`schema.sql`) e carga (`seed.sql`) do pacote v2.
3. HUB com os 6 módulos + Cadastros + Configurações. Filtro por perfil já preparado (modelo do S2), com perfil de administrador vendo tudo até a D-009.
4. Um frame por módulo com a navegação das seções da tabela 2, incluindo as subáreas de Produção.
5. Reaproveitar login, layout e componentes de interface dos legados (shadcn/Radix, Tailwind 4).
6. Cores por módulo do mapa (Comercial verde, Compras roxo, Produção magenta, Estoque azul-marinho, Expedição laranja, Financeiro/Administrativo azul), a validar com a Daniela.
