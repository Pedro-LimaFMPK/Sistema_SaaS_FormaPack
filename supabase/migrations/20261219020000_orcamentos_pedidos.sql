-- =============================================================================
-- Frente B — Orçamentos e Pedidos (porte do S1)
--
-- 1. save_request_equipamentos: grava as alocações de máquinas de UM item do
--    orçamento sem sobrescrever as dos outros itens (S1: 0019).
-- 2. assign_pedido_numeros: número do pedido (00001…) e Guia O.P. por item
--    (AAAA-MM-001…) gerados pelo banco ao salvar um pedido (S1: 0006 + 0007).
-- 3. orcamentos: NOVO. No S1 o cálculo do orçamento não era salvo (só a
--    alocação de máquinas); ao reabrir a tela tudo voltava ao padrão. Agora a
--    simulação (entradas) e o resultado por tiragem ficam guardados por item.
--
-- Acesso: igual à tabela requests (quem tem Comercial ou Produção).
-- =============================================================================

-- 1. Alocação de equipamentos por item -----------------------------------------
create or replace function public.save_request_equipamentos(
  p_request_id text,
  p_item_id text,
  p_allocations jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_current jsonb;
  v_other_items jsonb;
begin
  if jsonb_typeof(p_allocations) <> 'array' then
    raise exception 'As alocações devem ser uma lista.';
  end if;

  select equipamentos_alocados into v_current
    from public.requests where id = p_request_id for update;
  if not found then
    raise exception 'Solicitação não encontrada.';
  end if;

  select coalesce(jsonb_agg(entry), '[]'::jsonb) into v_other_items
    from jsonb_array_elements(coalesce(v_current, '[]'::jsonb)) as entry
    where entry->>'itemId' is distinct from p_item_id;

  update public.requests
     set equipamentos_alocados = v_other_items || p_allocations, updated_at = now()
   where id = p_request_id;

  return v_other_items || p_allocations;
end;
$$;
revoke all on function public.save_request_equipamentos(text, text, jsonb) from public, anon;
grant execute on function public.save_request_equipamentos(text, text, jsonb) to authenticated;

-- 2. Número do pedido e Guia O.P. ----------------------------------------------
create or replace function public.assign_pedido_numeros()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_num text; v_next int; v_prefix text; v_seq int;
  v_items jsonb := '[]'::jsonb; v_it jsonb; v_old_guia text;
begin
  if new.pedido is null or jsonb_typeof(new.pedido) <> 'object' then return new; end if;
  perform pg_advisory_xact_lock(hashtext('requests_pedido_numeros'));
  v_num := btrim(coalesce(new.pedido->>'numeroPedido', ''));
  if v_num = '' and tg_op = 'UPDATE' and old.pedido is not null then
    v_num := btrim(coalesce(old.pedido->>'numeroPedido', ''));
  end if;
  if v_num = '' then
    select coalesce(max((pedido->>'numeroPedido')::int), 0) + 1 into v_next
      from public.requests where pedido->>'numeroPedido' ~ '^\d{1,9}$';
    v_num := lpad(v_next::text, 5, '0');
  end if;
  new.pedido := jsonb_set(new.pedido, '{numeroPedido}', to_jsonb(v_num));

  v_prefix := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM') || '-';
  select coalesce(max(substring(it->>'guiaOP' from '^\d{4}-\d{2}-(\d+)$')::int), 0) into v_seq
    from public.requests r,
         jsonb_array_elements(case when jsonb_typeof(r.items) = 'array' then r.items else '[]'::jsonb end) it
   where it->>'guiaOP' like v_prefix || '%';
  select greatest(v_seq, coalesce(max(substring(it->>'guiaOP' from '^\d{4}-\d{2}-(\d+)$')::int), 0)) into v_seq
    from jsonb_array_elements(case when jsonb_typeof(new.items) = 'array' then new.items else '[]'::jsonb end) it
   where it->>'guiaOP' like v_prefix || '%';

  if jsonb_typeof(new.items) = 'array' then
    for v_it in select * from jsonb_array_elements(new.items) loop
      if btrim(coalesce(v_it->>'guiaOP', '')) = '' then
        v_old_guia := null;
        if tg_op = 'UPDATE' and jsonb_typeof(old.items) = 'array' then
          select o->>'guiaOP' into v_old_guia from jsonb_array_elements(old.items) o
           where o->>'itemId' = v_it->>'itemId' and btrim(coalesce(o->>'guiaOP', '')) <> '' limit 1;
        end if;
        if v_old_guia is null then
          v_seq := v_seq + 1;
          v_old_guia := v_prefix || lpad(v_seq::text, 3, '0');
        end if;
        v_it := jsonb_set(v_it, '{guiaOP}', to_jsonb(v_old_guia));
      end if;
      v_items := v_items || jsonb_build_array(v_it);
    end loop;
    new.items := v_items;
  end if;
  return new;
end;
$$;
revoke all on function public.assign_pedido_numeros() from public, anon, authenticated;

drop trigger if exists trg_assign_pedido_numeros on public.requests;
create trigger trg_assign_pedido_numeros before insert or update on public.requests
  for each row execute function public.assign_pedido_numeros();

create index if not exists requests_numero_pedido on public.requests ((pedido->>'numeroPedido'))
  where pedido is not null;

-- 3. Orçamentos salvos ----------------------------------------------------------
create table public.orcamentos (
  id               uuid primary key default gen_random_uuid(),
  request_id       text not null references public.requests(id) on delete cascade,
  item_id          text not null,
  -- Simulação da tela: quantidades, componentes, taxas do markup, parâmetros,
  -- acessórios etc. (formato versionado em src/telas/comercial/orcamentos-pedidos/orcamento-salvo.ts).
  entradas         jsonb not null,
  -- Resultado por tiragem (custo industrial, preço total e unitário…).
  resultados       jsonb not null default '[]',
  quantidades      integer[] not null default '{}',
  preco_unitario   numeric(14,4),   -- da primeira tiragem
  preco_total      numeric(14,2),   -- da primeira tiragem
  custo_industrial numeric(14,2),   -- da primeira tiragem
  atualizado_por   uuid default auth.uid() references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (request_id, item_id),
  constraint entradas_objeto check (jsonb_typeof(entradas) = 'object'),
  constraint resultados_lista check (jsonb_typeof(resultados) = 'array')
);
comment on table public.orcamentos is
  'Cálculo do orçamento por item da S.O.D. (no S1 não era salvo). Um registro por item.';

create index orcamentos_updated_at on public.orcamentos (updated_at desc);

create trigger orcamentos_updated_at before update on public.orcamentos
  for each row execute function public.atualizar_updated_at();

create or replace function public.orcamentos_autor()
returns trigger language plpgsql set search_path = public as $$
begin
  new.atualizado_por := coalesce(auth.uid(), new.atualizado_por);
  return new;
end $$;
revoke all on function public.orcamentos_autor() from public, anon, authenticated;
create trigger orcamentos_autor before insert or update on public.orcamentos
  for each row execute function public.orcamentos_autor();

alter table public.orcamentos enable row level security;
create policy "orcamentos: lê quem tem Comercial ou Produção" on public.orcamentos
  for select to authenticated using (public.pode_trabalhar_solicitacoes());
create policy "orcamentos: cria quem tem Comercial ou Produção" on public.orcamentos
  for insert to authenticated with check (public.pode_trabalhar_solicitacoes());
create policy "orcamentos: altera quem tem Comercial ou Produção" on public.orcamentos
  for update to authenticated using (public.pode_trabalhar_solicitacoes())
  with check (public.pode_trabalhar_solicitacoes());
create policy "orcamentos: exclui quem tem Comercial ou Produção" on public.orcamentos
  for delete to authenticated using (public.pode_trabalhar_solicitacoes());

grant select, insert, update, delete on public.orcamentos to authenticated;
