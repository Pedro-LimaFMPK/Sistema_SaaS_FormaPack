-- D-025: o Monday foi descontinuado; todas as informações ficam no banco do
-- sistema. Remove os vínculos com itens/subitens do Monday das solicitações.
alter table public.requests
  drop column if exists monday_item_id,
  drop column if exists monday_subitem_ids,
  drop column if exists monday_pedido_item_ids;

-- Limpa as marcas de sincronização guardadas no JSON do pedido.
update public.requests
   set pedido = pedido - 'mondayBoardId' - 'mondaySyncedAt'
 where pedido is not null and (pedido ? 'mondayBoardId' or pedido ? 'mondaySyncedAt');
