# Porte — Orçamentos, Pedidos, Contas e Métricas (Frente B)

Módulo Comercial. Origem: S1 (formapackorc). Código em `src/telas/comercial/orcamentos-pedidos/`,
registro em `src/telas/comercial/orcamentos-pedidos.registro.ts`.

## Telas

| Legado (S1) | Rota nova | Arquivo |
|---|---|---|
| — (o orçamento só abria pela S.O.D.) | `/comercial/orcamentos` | `TelaOrcamentos.tsx` |
| `/orcamento/$id` | `/comercial/orcamentos/<id da S.O.D.>?item=<itemId>` | `TelaOrcamento.tsx` (+ `partes-orcamento.tsx`, `EquipamentosOrcamento.tsx`, `orcamento-tela.ts`) |
| `/pedidos` (+ UnifiedOrderGenerator) | `/comercial/pedidos` | `TelaPedidos.tsx`, `GeradorPedido.tsx` |
| `/pedido/$id` (PedidoForm, ClientForm) | `/comercial/pedidos/<id>` | `TelaPedido.tsx`, `FormularioCliente.tsx` |
| — (não existia) | `/comercial/contas` | `TelaContas.tsx` |
| — (não existia) | `/comercial/metricas` | `TelaMetricas.tsx` |

Links para a S.O.D. apontam para `/comercial/sod/<id>` (Frente A).

### O que foi mantido igual ao S1
- Motor de cálculo (`src/lib/s1/orcamento-calc.ts`), markup divisor, parâmetros, componentes,
  caixas de embarque, montagem manual, acessórios, faca nova e índice manual.
- Alocação de máquinas por item e componente (RPC `save_request_equipamentos`).
- Os 3 PDFs do orçamento (proposta, proposta unificada, dossiê de validação) e o PDF do pedido.
- Pedido: só confirma S.O.D. em status permitido (`canConfirmarPedido`), Guia O.P. e número
  gerados pelo banco, entrada (%/R$) e saldo, envio ao Monday (quadro do cliente no workspace
  PEDIDOS 2026, criado a partir do quadro modelo), exclusão levando as O.P. do PCP.

### Telas novas (sem legado)
- **Orçamentos**: um orçamento por item com ficha técnica, com filtro "com/sem orçamento salvo",
  tiragens e preço unitário da 1ª tiragem.
- **Gerenciamento de contas**: carteira dos clientes não arquivados do cadastro mestre, agrupada por
  vendedor, representante ou empresa, com S.O.D., S.O.D. em aberto, pedidos, valor vendido e última
  atividade. A S.O.D. é ligada ao cliente pelo id mestre, pelo código (CLI-0001) ou pelo CNPJ.
- **Métricas comerciais**: por período — S.O.D. abertas, conversão (pedidos ÷ S.O.D. encerradas),
  valor vendido com IPI, ticket médio, orçamentos salvos e itens sem orçamento, S.O.D. por status,
  pedidos por mês e resumo por vendedor. Pedidos cancelados ficam fora. Regras em `carteira.ts`.

## Defeitos do S1 corrigidos
1. **O cálculo do orçamento não era salvo** (só a alocação de máquinas): ao reabrir, tudo voltava ao
   padrão. Agora "Salvar orçamento" grava, por item, as entradas da simulação (JSON versionado) e o
   resultado por tiragem na tabela `orcamentos`; ao reabrir, a tela restaura o salvo e completa
   parâmetros criados depois com o padrão (`orcamento-salvo.ts`).
2. **Totais do pedido desatualizados**: ao editar itens no detalhe do pedido, o S1 mantinha subtotal,
   IPI e total da criação. Agora são recalculados a cada gravação.

## Banco
Migração `supabase/migrations/20261219020000_orcamentos_pedidos.sql`:
- `save_request_equipamentos(text, text, jsonb)` (security invoker) — S1 0019.
- Gatilho `trg_assign_pedido_numeros` em `requests` (número do pedido com 5 dígitos e Guia O.P.
  `AAAA-MM-NNN` no horário de São Paulo) — S1 0006/0007. **Atenção ao integrar:** a Frente A
  (S.O.D.) pode ter criado o mesmo gatilho; manter só uma versão.
- Tabela `orcamentos` (um registro por `request_id` + `item_id`), RLS por
  `pode_trabalhar_solicitacoes()` (mesmo acesso de `requests`), autor gravado por gatilho.

## Variáveis de ambiente
- `MONDAY_API_TOKEN` (obrigatória para enviar ao Monday; lida só no servidor; sem ela, a tela avisa).
- `MONDAY_PEDIDOS_WORKSPACE_ID`, `MONDAY_PEDIDOS_TEMPLATE_BOARD_ID` (opcionais; padrão = ids do S1,
  que não são segredos).

## Fora do escopo / pendente
- Tela de repetição de pedido (S1 `/repeticao/nova`): estava sem link e quebrada no S1; não portada.
  O gerador de pedidos cria pedido a partir de S.O.D.
- Anexos e subelementos das O.P. (`op_anexos`, `op_subelementos`) são da Produção (Frente C); a
  exclusão de pedido tenta removê-los e ignora se as tabelas ainda não existirem.
- `FormularioCliente` e o cliente do Monday são próprios desta frente; se a Frente A tiver versões
  equivalentes, unificar depois.
- Não verificado contra o banco real: as telas foram validadas por tipos, testes das regras e build;
  falta abrir com dados reais (prévia) e testar o envio ao Monday com token.

> **Atualização 21/12/2026 (D-025):** a sincronização de pedidos com o Monday foi retirada.
