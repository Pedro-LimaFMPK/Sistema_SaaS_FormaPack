# Porte — Gerenciamento de Contas e Representantes (D-028)

Módulo Comercial. Referência: MVP "Hub Comercial" do S1 (formapackorc, 21/12/2026:
`src/lib/hub-comercial.ts`, `hub-comercial.$marca.tsx`, `BrandContacts.tsx`, migração
`0020_create_cliente_contatos`). Pedido do Júlio de 22/12/2026.

## Onde está

| O quê | Rota | Arquivo |
|---|---|---|
| Overview (carteira por marca, KPIs, radar, repique, abas) | `/comercial/contas` | `src/telas/comercial/contas/TelaContas.tsx` |
| Dossiê da marca (visão 360°) | `/comercial/contas/<chave da marca>` | `TelaConta.tsx` |
| Painéis compartilhados (radar, repique, funil, motivo de perda, faturamento, ABC, preço × custo, carteira, métricas) | — | `blocos.tsx` |
| Matriz de contatos por função | aba "Razões sociais e contatos" | `ContatosMarca.tsx` |
| Regras puras (porte do MVP + regras novas) e testes | — | `contas.ts`, `contas.test.ts` |
| Leitura dos dados (RLS do usuário) | — | `dados.ts` |
| Cadastro de representantes | `/cadastros/representantes` | `src/components/cadastros/TelaRepresentantes.tsx` |
| Escolha do representante (cliente, S.O.D., pedido) | — | `src/components/cadastros/SeletorRepresentante.tsx` |
| Banco | — | `supabase/migrations/20261222000000_representantes_contas.sql` |

A chave da marca é o nome fantasia sem acentos, em caixa alta (`clientBrandKey`); razões sociais
com o mesmo nome fantasia formam uma só conta. As seções `clientes` e `metricas` saíram do menu do
Comercial (a busca universal lê o menu de `src/lib/modulos.ts`).

## Banco (migração 20261222000000)
- `representantes`: nome único (sem diferenciar maiúsculas), e-mail, telefone, comissão padrão %,
  meta mensal, ativo. Lê e grava quem tem Comercial ou Cadastros; só o admin exclui.
- `clientes.representante_id` (+ `alerta_operacional`). Carga dos textos `vendedor`/`representante`:
  vendedor, senão representante (Embalaê); Plaza → Rodrigo Plaza; Sara → Formapack (criado como
  conta da casa). Clientes sem nenhum dos dois ficam sem representante. Depois, as colunas de texto
  são removidas. Nas S.O.D. cujo JSON do cliente cita Sara ou Plaza, o texto vira Formapack /
  Rodrigo Plaza (gatilhos desligados durante a correção, sem mudar `updated_at`).
  Sobre o seed de 17/12 o resultado é: Domenico 20, Embalaê 14, Goffredo 12, Formapack 4 (os de
  Sara), Claudio 3, Giba 3, Giorgio 2, Jeane 2, Rodrigo Plaza 2, Alexandre, Alicia, Caue, Duran,
  Luiz e Ricardo 1 cada; 194 clientes sem representante.
- `resolve_cliente_for_request`: cliente criado pela S.O.D. recebe o representante escolhido
  (`representanteId`) ou o de mesmo nome.
- `cliente_contatos` (marca, razão social opcional, nome, função `comercial_compras` /
  `marketing_agencia` / `financeiro`, e-mail, telefone, principal, observações). RLS do Comercial.
- `requests.motivo_perda` (gravado por `registrarMotivoPerdaFn`, só em S.O.D. cancelada ou sem retorno).
- `supabase/seed.sql` ainda tem as colunas antigas: `npm run verificar-migracoes` aplica o seed
  antes desta migração (como aconteceu na nuvem) e valida a carga sobre ele.

## Representante no restante do sistema
- O JSON `client` da S.O.D. continua com o texto `representante` (nome do cadastro) e ganha
  `representanteId`. As leituras de clientes usam `SELECT_CLIENTE` (`*, representantes(id, nome)`).
- Formulários de cliente (Cadastros, S.O.D., pedido) escolhem o representante numa lista do
  cadastro. As funções de servidor resolvem pelo nome quando só houver o texto.
- Importação de clientes: a coluna "Negociante", "Representante" ou "Vendedor" vira um nome de
  representante (com os apelidos acima), ligado ao cadastro pelo nome; os que não existem são
  criados antes de gravar os clientes (a mensagem final lista os criados).

## Especificação × o que entrou

### 1. Visão 360° da marca (dossiê)
- ✅ **Mapa de razões sociais e regras fiscais**: CNPJ, condição de pagamento, % comissão,
  representante titular, faturamento/UF/IE e alerta operacional por razão social; o alerta também
  aparece no topo do dossiê e no cartão da marca. Edição/cadastro de razão social da marca ali mesmo.
- ✅ **Matriz de contatos por função** (CRUD): Comercial/Compras, Marketing/Agência, Financeiro,
  com contato principal e razão social opcional. ⏳ Os disparos automáticos de e-mail ainda não
  existem (D-026): a tabela é a base para eles.
- ✅ **Catálogo de SKUs e banco de ferramentais**: produtos das S.O.D. e fichas F8 da marca, com
  categoria, dimensões, substrato, código da faca, "faca existente", última REV da F8 e status.
  ⏳ Clichês não são registrados no sistema; o cadastro de facas está vazio/em revisão (D-011),
  então o código vem da engenharia da S.O.D. e da F8, sem ligação com a tabela `facas`.

### 2. Funil, gargalos e repiques
- ✅ **Pipeline de conversão** (geral, por representante e por conta): etapa atual de cada registro
  (S.O.D. em desenvolvimento → em orçamento → proposta enviada → em aprovação de arte → pedido
  confirmado), valor orçado das propostas e valor sem IPI dos pedidos, conversão = pedidos ÷
  (pedidos + perdidas) das S.O.D., e **motivo de perda** registrável na lista de perdidas.
  Regra de "proposta enviada": S.O.D. finalizada sem pedido ou em orçamento com orçamento salvo
  (não existe status "Proposta enviada" nem registro de envio da proposta).
  ⏳ O motivo é pedido no Gerenciamento de Contas; as telas da S.O.D. ainda não perguntam o motivo
  ao cancelar.
- ✅ **Radar de pendências e SLA**: arte com link de aprovação sem resposta há mais de 48 h;
  proposta sem retorno e S.O.D. em orçamento paradas há mais de X dias (3, 5, 7, 15 ou 30);
  S.O.D./pedido aguardando PCP com insumo de lead time longo — Cartão Paraná, Fita Gorgurão e
  PET/Janela PET identificados pelo substrato, acabamentos e detalhes do item, mais qualquer
  substrato/acabamento do cadastro com prazo de entrega ≥ 15 dias.
- ✅ **Alerta de repique**: SKUs (marca + produto) cujo último pedido confirmado tem mais de 60 ou
  90 dias, pela data de entrada do pedido.

### 3. Saúde financeira, margem e comissões
- ✅ **Faturamento e curva ABC**: sem e com IPI, ticket médio, entradas (% sobre o subtotal sem IPI,
  como no pedido) e saldo restante a faturar (total com IPI − entrada dos pedidos ainda não
  faturados/entregues), por período; ABC das contas (A até 80% acumulado, B até 95%, C o resto).
  Base: valores dos pedidos confirmados (não as notas fiscais: `faturamento_notas` é do Financeiro
  e a integração está adiada, D-027).
- ✅/⏳ **Preço × custo**: preço unitário do último pedido de cada SKU frente ao custo industrial
  unitário do orçamento salvo do item (ou do mesmo produto), com a margem e aviso "recalcular" para
  orçamento com mais de 90 dias. ⏳ Não é o custo "atualizado": recalcular com os preços atuais de
  papel, BOPP e tintas exige rodar o motor de orçamento para cada SKU; hoje mostra o custo da data
  do orçamento salvo. Pedidos sem valor unitário nos itens não aparecem.
- ✅ **Carteira e comissões por representante**: contas, pedidos, vendido sem IPI no período,
  margem média ponderada (itens com orçamento salvo), comissão prevista (subtotal sem IPI × % do
  cliente ou, sem ela, a comissão padrão do representante) e meta mensal × vendido no mês.
  ⏳ Comissão é previsão sobre pedidos confirmados, não sobre faturamento/recebimento.

### Clientes e métricas
- ✅ Aba **Clientes** (o mesmo cadastro de Cadastros › Clientes, com novo/editar/arquivar).
- ✅ Aba **Métricas** (o conteúdo da antiga seção Métricas comerciais, por período).

## Pendências
- Validar com o Júlio os clientes que ficaram sem representante (194 no seed; muitos têm empresa
  "Formapack" ou "Cubo In Box" sem vendedor — talvez devam ir para a conta da casa).
- Perguntar o motivo de perda ao cancelar/marcar "Sem retorno" na própria S.O.D.
- Clichês e cadastro de facas (D-011) para completar o banco de ferramentais.
- Custo industrial recalculado com preços atuais; disparos de e-mail pelos contatos (D-026).
- No modo prévia (sem Supabase) a tela abre com a carteira do CSV de clientes, mas S.O.D., pedidos,
  orçamentos, representantes e contatos não carregam.
