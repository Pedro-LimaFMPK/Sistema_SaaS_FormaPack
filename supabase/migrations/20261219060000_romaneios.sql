-- Frente D — Romaneios (porte do S2 /romaneios).
--
-- As tabelas `delivery_receipts` e `delivery_receipt_items` são criadas pela
-- frente E em 20261219050000 (mesma estrutura do S2, só leitura definida lá).
-- Aqui, que roda depois, ficam as regras que eram do S2 e são da frente D:
--   * número sequencial ROM-001, ROM-002… (primeiro livre) e único;
--   * emissor (`issuer_id`) ligado a `issuers` (frente D);
--   * `updated_at` automático;
--   * gravação por Financeiro ou Expedição (no S2: Administrador e
--     Faturamento/Administrativo); leitura também pelo Comercial;
--   * histórico de movimentação dos itens por NF (S2 `historico_movimentacao_itens`),
--     visível só para admin, como no S2.

create or replace function public.next_delivery_receipt_number()
returns text language plpgsql set search_path = public
as $$
declare
  n integer := 1;
begin
  while exists (select 1 from public.delivery_receipts where number = 'ROM-' || lpad(n::text, 3, '0')) loop
    n := n + 1;
  end loop;
  return 'ROM-' || lpad(n::text, 3, '0');
end;
$$;

-- Número vazio (padrão da frente E) vira o próximo da sequência.
create or replace function public.numerar_romaneio()
returns trigger language plpgsql set search_path = public
as $$
begin
  if new.number is null or btrim(new.number) = '' then
    new.number := public.next_delivery_receipt_number();
  end if;
  return new;
end;
$$;
create trigger delivery_receipts_numero before insert on public.delivery_receipts
  for each row execute function public.numerar_romaneio();

alter table public.delivery_receipts alter column number set default public.next_delivery_receipt_number();
alter table public.delivery_receipts alter column invoice_mode set default 'Informar Número da NF';
create unique index if not exists delivery_receipts_numero_unico on public.delivery_receipts (number);
create index if not exists delivery_receipts_receiver_name on public.delivery_receipts (receiver_name);
create index if not exists delivery_receipts_status on public.delivery_receipts (status);
create index if not exists delivery_receipts_created_at on public.delivery_receipts (created_at desc);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'delivery_receipts_issuer_id_fkey') then
    alter table public.delivery_receipts
      add constraint delivery_receipts_issuer_id_fkey foreign key (issuer_id)
      references public.issuers(id) on delete set null;
  end if;
end $$;

create trigger delivery_receipts_updated_at before update on public.delivery_receipts
  for each row execute function public.atualizar_updated_at();

grant select, insert, update, delete on public.delivery_receipts, public.delivery_receipt_items to authenticated;
grant all on public.delivery_receipts, public.delivery_receipt_items to service_role;

do $$
declare t text;
begin
  foreach t in array array['delivery_receipts', 'delivery_receipt_items'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.pode_ver_romaneios()))', t || ': lê Financeiro, Expedição ou Comercial', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.pode_gerir_romaneios()))', t || ': cria Financeiro ou Expedição', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.pode_gerir_romaneios())) with check ((select public.pode_gerir_romaneios()))', t || ': altera Financeiro ou Expedição', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.pode_gerir_romaneios()))', t || ': exclui Financeiro ou Expedição', t);
  end loop;
end $$;

-- Histórico de movimentação dos itens (saldo por NF + item) ------------------
create table if not exists public.historico_movimentacao_itens (
  id                 uuid primary key default gen_random_uuid(),
  receipt_id         uuid,
  receipt_number     text,
  receipt_item_id    uuid,
  product_id         uuid,
  item_name          text,
  invoice_number     text,
  client_name        text,
  operation          text not null,
  quantity_before    numeric,
  quantity_after     numeric,
  invoiced_quantity  numeric,
  saldo_resultante   numeric,
  user_id            uuid,
  created_at         timestamptz not null default now()
);
create index if not exists historico_mov_product on public.historico_movimentacao_itens (product_id);
alter table public.historico_movimentacao_itens enable row level security;
grant select on public.historico_movimentacao_itens to authenticated;
grant all on public.historico_movimentacao_itens to service_role;
create policy "historico_movimentacao_itens: lê admin" on public.historico_movimentacao_itens
  for select to authenticated using ((select public.eh_admin()));

create or replace function public.log_movimentacao_item()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  r record;
  it record;
  inv text;
  faturado numeric;
  entregue numeric;
begin
  if tg_op = 'DELETE' then it := old; else it := new; end if;
  select number, invoice_number, receiver_name into r from public.delivery_receipts where id = it.receipt_id;
  inv := nullif(btrim(coalesce(r.invoice_number, '')), '');
  if inv is null then return null; end if;
  select max(i.invoiced_quantity), coalesce(sum(i.quantity), 0) into faturado, entregue
    from public.delivery_receipt_items i join public.delivery_receipts d on d.id = i.receipt_id
   where lower(btrim(d.invoice_number)) = lower(inv) and lower(btrim(i.item_name)) = lower(btrim(it.item_name));
  insert into public.historico_movimentacao_itens (receipt_id, receipt_number, receipt_item_id, product_id,
    item_name, invoice_number, client_name, operation, quantity_before, quantity_after, invoiced_quantity,
    saldo_resultante, user_id)
  values (it.receipt_id, r.number, it.id, it.product_id, it.item_name, inv, r.receiver_name,
    case tg_op when 'INSERT' then 'Emissão' when 'UPDATE' then 'Edição' else 'Exclusão' end,
    case when tg_op = 'INSERT' then 0 else old.quantity end,
    case when tg_op = 'DELETE' then 0 else new.quantity end,
    coalesce(faturado, it.invoiced_quantity),
    coalesce(faturado, it.invoiced_quantity) - entregue,
    auth.uid());
  return null;
end;
$$;
revoke execute on function public.log_movimentacao_item() from public, anon, authenticated;
create trigger historico_movimentacao_itens after insert or update or delete on public.delivery_receipt_items
  for each row execute function public.log_movimentacao_item();

-- Salvar romaneio e itens numa transação só (no S2 a edição apagava os itens e
-- depois inseria; se a inserção falhasse, o romaneio ficava sem itens).
create or replace function public.salvar_romaneio(_id uuid, _dados jsonb, _itens jsonb)
returns uuid language plpgsql security invoker set search_path = public
as $$
declare
  _rid uuid := _id;
begin
  if not public.pode_gerir_romaneios() then
    raise exception 'Sem permissão para gravar romaneios.' using errcode = '42501';
  end if;
  if _rid is null then
    insert into public.delivery_receipts (receiver_name, receiver_cnpj, client_id, cep, address, address_number,
      complement, neighborhood, city, state, invoice_mode, invoice_number, invoices, issuer_id, issuer_name,
      issuer_logo_url, issue_date, notes, issued_by, issued_by_name)
    values (_dados->>'receiver_name', _dados->>'receiver_cnpj', nullif(_dados->>'client_id', '')::uuid,
      _dados->>'cep', _dados->>'address', _dados->>'address_number', _dados->>'complement',
      _dados->>'neighborhood', _dados->>'city', _dados->>'state',
      coalesce(_dados->>'invoice_mode', 'Informar Número da NF'), _dados->>'invoice_number',
      coalesce(_dados->'invoices', '[]'::jsonb), nullif(_dados->>'issuer_id', '')::uuid,
      _dados->>'issuer_name', _dados->>'issuer_logo_url',
      coalesce(nullif(_dados->>'issue_date', '')::date, current_date), _dados->>'notes',
      auth.uid(), _dados->>'issued_by_name')
    returning id into _rid;
  else
    update public.delivery_receipts set
      receiver_name = _dados->>'receiver_name', receiver_cnpj = _dados->>'receiver_cnpj',
      client_id = nullif(_dados->>'client_id', '')::uuid, cep = _dados->>'cep', address = _dados->>'address',
      address_number = _dados->>'address_number', complement = _dados->>'complement',
      neighborhood = _dados->>'neighborhood', city = _dados->>'city', state = _dados->>'state',
      invoice_mode = coalesce(_dados->>'invoice_mode', invoice_mode), invoice_number = _dados->>'invoice_number',
      invoices = coalesce(_dados->'invoices', '[]'::jsonb), issuer_id = nullif(_dados->>'issuer_id', '')::uuid,
      issuer_name = _dados->>'issuer_name', issuer_logo_url = _dados->>'issuer_logo_url',
      issue_date = coalesce(nullif(_dados->>'issue_date', '')::date, issue_date), notes = _dados->>'notes'
    where id = _rid;
    if not found then
      raise exception 'Romaneio não encontrado.' using errcode = 'P0002';
    end if;
    delete from public.delivery_receipt_items where receipt_id = _rid;
  end if;
  insert into public.delivery_receipt_items (receipt_id, product_id, item_name, item_code, order_code,
    invoiced_quantity, volumes, quantity, notes)
  select _rid, nullif(i->>'product_id', '')::uuid, i->>'item_name', i->>'item_code', i->>'order_code',
    nullif(i->>'invoiced_quantity', '')::numeric, coalesce(i->'volumes', '[]'::jsonb),
    coalesce(nullif(i->>'quantity', '')::numeric, 1), i->>'notes'
  from jsonb_array_elements(coalesce(_itens, '[]'::jsonb)) as i;
  return _rid;
end;
$$;
revoke execute on function public.salvar_romaneio(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.salvar_romaneio(uuid, jsonb, jsonb) to authenticated;
