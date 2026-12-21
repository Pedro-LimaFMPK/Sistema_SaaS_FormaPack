> Cotações e avaliação foram retiradas de Compras em 21/12/2026 (D-029).

# Porte do S2 — Expedição, Compras (cotações), Estoque (produtos) e Configurações

Frente E da importação das funcionalidades. Legado: S2 (controledevigencias).
Migração: `supabase/migrations/20261219050000_expedicao_compras_estoque.sql`.

## Telas: legado → sistema novo

| S2 | Sistema novo | Arquivo |
|---|---|---|
| `/logistica` (painel, calendário, bipe de NF) | Expedição → Solicitações e entregas (`/expedicao/entregas`) | `src/telas/expedicao/s2/TelaLogistica.tsx` |
| `/logistica/nova-solicitacao` (nova e edição) | `/expedicao/entregas/nova` e `/expedicao/entregas/<id>` | `src/telas/expedicao/s2/TelaSolicitacao.tsx` |
| `/logistica/nova-rota` (FleetManager) + cadastros de motoristas e veículos | Expedição → Rotas, motoristas e veículos (`/expedicao/rotas`), abas Nova rota / Motoristas / Veículos | `src/telas/expedicao/s2/TelaRotas.tsx` |
| `/motorista` | Expedição → Motorista (`/expedicao/motorista`), uma coluna, celular | `src/telas/expedicao/s2/TelaMotorista.tsx` |
| `/assinados` | Expedição → Notas e romaneios assinados (`/expedicao/assinados`) | `src/telas/expedicao/s2/TelaAssinados.tsx` |
| `/comercial` do S2 (previsões de entrega) | Comercial → Previsões de entrega (`/comercial/previsao-entrega`, edição em `/comercial/previsao-entrega/<id>`) | `src/telas/comercial/s2/TelaPrevisoesEntrega.tsx` |
| `api/public/solicitacoes-entrega` (Apps Script) | `POST /api/public/solicitacoes-entrega` | `src/routes/api/public/solicitacoes-entrega.ts` |
| `/fornecedores` (cotações e avaliações) | Compras → Cotações e avaliação (`/compras/cotacoes`) | `src/telas/compras/s2/TelaCotacoes.tsx` |
| Produtos + extrato Kardex (aba do Financeiro do S2) | Estoque → Itens ativos e inativos (`/estoque/itens`) | `src/telas/estoque/s2/TelaItens.tsx` |
| `/configuracoes` → Usuários | Configurações → Usuários | `src/telas/configuracoes/s2/TelaUsuarios.tsx` |
| `/configuracoes` → Setores | Configurações → Setores e acessos | `src/telas/configuracoes/s2/TelaSetores.tsx` |
| `/configuracoes` → Auditoria | Configurações → Auditoria | `src/telas/configuracoes/s2/TelaAuditoria.tsx` |

Seções novas em `src/lib/modulos.ts`: Expedição → `motorista` e `assinados`;
Comercial → `previsao-entrega` (o Comercial não tem acesso ao módulo Expedição,
e no S2 tinha a própria tela de previsões).

Regras puras e testes: `src/lib/s2/logistica.ts`, `solicitacoes-api.ts`,
`configuracoes.ts` (+ `*.test.ts`). Consultas: `src/lib/s2/dados.ts`.
Funções de servidor: `src/lib/s2/usuarios.functions.ts` (só admin, `service_role`
apenas no servidor) e `src/lib/s2/auditoria.functions.ts` (IP e dispositivo).

## Tabelas

Mesma estrutura do S2, para o código portado funcionar sem adaptação.

| Tabela | Uso | Acesso (RLS) |
|---|---|---|
| `delivery_requests` | solicitações de entrega, rotas (campos `driver_name`, `vehicle_name`, `route_created_at`) e canhoto (`signature_photo_url`, `signed_at`) | lê/cria/altera: `pode_trabalhar_entregas()` = Expedição **ou** Comercial **ou** Financeiro; exclui: admin |
| `drivers`, `vehicles` | frota | lê: `pode_trabalhar_entregas()`; grava: Expedição; exclui: admin. Frota inicial do S2 só se vazias |
| `products` | catálogo dos romaneios | lê: Estoque, Financeiro ou Expedição; grava: Estoque ou Financeiro; exclui: admin |
| `delivery_receipts`, `delivery_receipt_items` | romaneios (Kardex e comprovantes) | só leitura aqui (Estoque, Expedição, Financeiro); gravação é da frente D |
| `quotes`, `evaluations` | cotações e avaliações | Compras ou Financeiro; exclui: admin |

**Tabelas compartilhadas** (criadas com `create table if not exists`, políticas com
nome próprio): `delivery_requests` (a API de notas da frente D também grava),
`delivery_receipts`/`delivery_receipt_items` e `products` (donos: frente D),
bucket `notas-fiscais`. Ao juntar as frentes, conferir se a frente D cria as
mesmas tabelas com estrutura diferente ou gatilhos com o mesmo nome
(`delivery_requests_status_unico`, `delivery_requests_updated_at`,
`products_updated_at`).

- `delivery_receipts.client_id` aponta para `clientes` (cadastro novo); `issuer_id` fica sem FK.
- `quotes.document_id` ficou **opcional e sem FK**: no S2 a cotação exigia um
  documento (frente D). A tela lista os documentos se a tabela `documents` existir.
- `quotes.supplier_id` → cadastro mestre `fornecedores` (antes eram fornecedores
  do próprio S2). A tela lê os fornecedores ativos e leva para Cadastros → Fornecedores.
- O gatilho de histórico de itens (`historico_movimentacao_itens`) fica com a frente D.

## Storage

Bucket `notas-fiscais` **privado** (no S2 o anônimo lia e enviava: não repetido).
Leitura por quem trabalha com entregas; envio só na pasta `canhotos/` pela
Expedição. Arquivos abertos por link assinado de 5 minutos. Os romaneios
assinados abrem do bucket `documentos` (frente D), também por link assinado.

## API pública de solicitações (Apps Script)

- Cabeçalho `x-api-token` comparado em tempo constante com `APPS_SCRIPT_API_TOKEN`
  (sem valor padrão; sem a variável, toda chamada recebe 401).
- Corpo: um objeto ou `{ items: [...] }` (1 a 500), mesmos campos do S2;
  `client_name` obrigatório; status padrão "Previsão PCP"; "Em Trânsito" vira "Em Rota".
- Grava com `service_role` (servidor). Resposta igual ao S2: `{ ok, inserted, records }`.

## Defeitos corrigidos

1. **"Em Rota" × "Em Trânsito"** (nova rota gravava "Em Trânsito"; o bipe de NF,
   "Em Rota"; cada tela filtrava um). Status único: **"Em Rota"**. O gatilho
   `normalizar_status_entrega` converte qualquer "Em Trânsito" gravado (inclusive
   por integrações antigas) e a migração atualiza os registros existentes. O
   formulário não oferece mais "Em Trânsito".
2. **Solicitações só para admin** (RLS do S2 era `has_role(admin)`, o Comercial e a
   Logística não conseguiam usar). Agora pelo modelo de módulos:
   Expedição, Comercial e Financeiro leem, criam e alteram; excluir segue só admin.
3. **Usuário alterava o próprio setor/módulos/papel** (política `profiles_update_own`).
   Agora bloqueado em três camadas: gatilhos no banco (`bloquear_alteracao_propria_perfil`
   e `bloquear_alteracao_propria_papel`, valem até para admin; sem sessão passam),
   a função de servidor `atualizarUsuarioFn` e a tela (campos desabilitados).
   Também não é possível desativar a própria conta.
4. **Bucket público de notas e canhotos** → privado com link assinado.
5. **Usuário criado com senha definida pelo admin** → convite por e-mail
   (`auth.admin.inviteUserByEmail`, só admin, `service_role` só no servidor). O
   admin ainda pode redefinir a senha, com as regras do S2.

## D-024 e D-009

`D024_TODOS_ADMIN = true` em `src/lib/s2/usuarios.functions.ts`: enquanto valer, o
servidor sempre mantém o papel admin (a tela mostra o aviso e trava a caixa
Administrador). Os outros papéis escolhidos são gravados normalmente, então quando
a D-009 entrar basta trocar a constante para `false` (junto com a migração que muda
o gatilho `novo_usuario`).

## Auditoria

Usa a tabela `auditoria` e a função `registrar_auditoria` existentes. A função de
servidor acrescenta em `detalhes`: texto, nome, e-mail, IP e dispositivo (como o
S2). Ações: CRIOU, EDITOU, EXCLUIU, DESATIVOU, REATIVOU, CONVIDOU. Só admin lê.

## Fora do porte (e por quê)

- **HUB do S2**: substituído pelo HUB do sistema novo.
- **Aba Clientes do S2 em Logística**: os clientes estão em Cadastros → Clientes.
- **Setores do S2 `can_manage_romaneios` / `is_system`**: não existem no modelo novo;
  a permissão de romaneio é o módulo Financeiro (frente D).
- **Calendário em popover** do filtro de datas: trocado por campos De/Até nativos.
- **Emojis dos tipos de movimento no Kardex**: trocados por ícones Lucide com a palavra.

## Verificado e não verificado

- Verificado: `npm test`, `typecheck`, `lint`, `verificar-tokens`, `verificar-migracoes`,
  `vite build`; em PGlite: gatilho "Em Trânsito" → "Em Rota", bloqueio de alteração
  do próprio perfil e papéis, bucket privado, Compras gravando cotação.
- **Não verificado** (sem banco/Auth reais nesta frente): convite por e-mail, banimento
  ao desativar, upload e link assinado do canhoto, chamada real da API pelo Apps Script.
