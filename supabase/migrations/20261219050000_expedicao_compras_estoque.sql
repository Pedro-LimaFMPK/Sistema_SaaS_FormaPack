-- =============================================================================
-- Frente E — Expedição, Compras (cotações), Estoque (S2) e Configurações
-- Porte das tabelas operacionais do S2 (controledevigencias) com a MESMA
-- estrutura, para o código portado funcionar sem adaptação. Acesso pelo modelo
-- de módulos do sistema novo (pode_acessar_modulo / eh_admin), não pelos
-- papéis do S2 (has_role/can_manage_romaneios).
--
-- Tabelas compartilhadas com a frente D (Financeiro): delivery_requests (a API
-- de notas também grava), delivery_receipts e delivery_receipt_items (romaneios),
-- products e o bucket notas-fiscais → `create table if not exists` e políticas
-- com nome próprio. Ver docs/porte/expedicao-compras-config.md.
--
-- Defeitos corrigidos (docs/12 §5):
--   5.5 "Em Trânsito" (nova rota) e "Em Rota" (bipe de NF) → status único "Em Rota".
--   5.6 Solicitações só para admin → leitura/gravação por Expedição, Comercial
--       e Financeiro.
-- =============================================================================

-- Funções de acesso ------------------------------------------------------------
create or replace function public.pode_trabalhar_entregas()
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.pode_acessar_modulo('expedicao')
      or public.pode_acessar_modulo('comercial')
      or public.pode_acessar_modulo('financeiro');
$$;
revoke all on function public.pode_trabalhar_entregas() from public, anon;
grant execute on function public.pode_trabalhar_entregas() to authenticated;

-- Solicitações de entrega (S2 delivery_requests) -------------------------------
create table if not exists public.delivery_requests (
  id uuid primary key default gen_random_uuid(),
  client_name text not null,
  order_code text,
  invoice_number text,
  city text,
  state text,
  address text,
  contact text,
  phone text,
  carrier text,
  volumes integer,
  pcp_date date,
  delivery_date date,
  status text not null default 'Previsão PCP',
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cargo_segment text,
  delivery_window text,
  mes integer generated always as (extract(month from delivery_date)::int) stored,
  semana_do_ano integer generated always as (extract(week from delivery_date)::int) stored,
  trade_name text,
  requester_name text,
  cep text,
  address_number text,
  complement text,
  neighborhood text,
  transport_type text,
  carrier_cnpj text,
  driver_name text,
  vehicle_name text,
  route_created_at timestamptz,
  pdf_url text,
  xml_url text,
  origem text not null default 'manual',
  emission_date date,
  signature_photo_url text,
  signed_at timestamptz
);
create index if not exists delivery_requests_status on public.delivery_requests (status);
create index if not exists delivery_requests_entrega on public.delivery_requests (delivery_date);
create index if not exists delivery_requests_nf on public.delivery_requests (invoice_number);

-- Defeito 5.5: um só status para "saiu para entrega".
create or replace function public.normalizar_status_entrega()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if new.status = 'Em Trânsito' then new.status := 'Em Rota'; end if;
  return new;
end;
$$;
revoke all on function public.normalizar_status_entrega() from public, anon, authenticated;

drop trigger if exists delivery_requests_status_unico on public.delivery_requests;
create trigger delivery_requests_status_unico before insert or update of status on public.delivery_requests
  for each row execute function public.normalizar_status_entrega();
drop trigger if exists delivery_requests_updated_at on public.delivery_requests;
create trigger delivery_requests_updated_at before update on public.delivery_requests
  for each row execute function public.atualizar_updated_at();

update public.delivery_requests set status = 'Em Rota' where status = 'Em Trânsito';

alter table public.delivery_requests enable row level security;
drop policy if exists "delivery_requests: lê Expedição, Comercial ou Financeiro" on public.delivery_requests;
create policy "delivery_requests: lê Expedição, Comercial ou Financeiro" on public.delivery_requests
  for select to authenticated using (public.pode_trabalhar_entregas());
drop policy if exists "delivery_requests: cria Expedição, Comercial ou Financeiro" on public.delivery_requests;
create policy "delivery_requests: cria Expedição, Comercial ou Financeiro" on public.delivery_requests
  for insert to authenticated with check (public.pode_trabalhar_entregas());
drop policy if exists "delivery_requests: altera Expedição, Comercial ou Financeiro" on public.delivery_requests;
create policy "delivery_requests: altera Expedição, Comercial ou Financeiro" on public.delivery_requests
  for update to authenticated using (public.pode_trabalhar_entregas())
  with check (public.pode_trabalhar_entregas());
-- Excluir continua só com administrador, como no S2.
drop policy if exists "delivery_requests: admin exclui" on public.delivery_requests;
create policy "delivery_requests: admin exclui" on public.delivery_requests
  for delete to authenticated using (public.eh_admin());

-- Motoristas e veículos (S2 drivers / vehicles) --------------------------------
create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  cnh text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plate text,
  capacity text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['drivers', 'vehicles'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop trigger if exists %1$s_updated_at on public.%1$I', t);
    execute format('create trigger %1$s_updated_at before update on public.%1$I for each row execute function public.atualizar_updated_at()', t);
    execute format('drop policy if exists "%1$s: lê quem trabalha com entregas" on public.%1$I', t);
    execute format('create policy "%1$s: lê quem trabalha com entregas" on public.%1$I for select to authenticated using (public.pode_trabalhar_entregas())', t);
    execute format('drop policy if exists "%1$s: grava Expedição" on public.%1$I', t);
    execute format('create policy "%1$s: grava Expedição" on public.%1$I for insert to authenticated with check (public.pode_acessar_modulo(''expedicao''))', t);
    execute format('drop policy if exists "%1$s: altera Expedição" on public.%1$I', t);
    execute format('create policy "%1$s: altera Expedição" on public.%1$I for update to authenticated using (public.pode_acessar_modulo(''expedicao'')) with check (public.pode_acessar_modulo(''expedicao''))', t);
    execute format('drop policy if exists "%1$s: admin exclui" on public.%1$I', t);
    execute format('create policy "%1$s: admin exclui" on public.%1$I for delete to authenticated using (public.eh_admin())', t);
  end loop;
end $$;

-- Frota inicial do S2 (migração 20260903184326), só se as tabelas estiverem vazias.
insert into public.drivers (name)
select n from (values ('Anderson'), ('Jaime')) v(n)
where not exists (select 1 from public.drivers);
insert into public.vehicles (name)
select n from (values ('HR'), ('SPRINTER')) v(n)
where not exists (select 1 from public.vehicles);

-- Produtos (S2 products) — Estoque → Itens ativos e inativos ------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text,
  name text not null,
  description text,
  unit text not null default 'un',
  default_box_qty numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists products_sku_unique on public.products (lower(sku))
  where sku is not null and sku <> '';
drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at before update on public.products
  for each row execute function public.atualizar_updated_at();

create or replace function public.pode_trabalhar_produtos()
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.pode_acessar_modulo('estoque')
      or public.pode_acessar_modulo('financeiro')
      or public.pode_acessar_modulo('expedicao');
$$;
revoke all on function public.pode_trabalhar_produtos() from public, anon;
grant execute on function public.pode_trabalhar_produtos() to authenticated;

alter table public.products enable row level security;
drop policy if exists "products: lê Estoque, Financeiro ou Expedição" on public.products;
create policy "products: lê Estoque, Financeiro ou Expedição" on public.products
  for select to authenticated using (public.pode_trabalhar_produtos());
drop policy if exists "products: grava Estoque ou Financeiro" on public.products;
create policy "products: grava Estoque ou Financeiro" on public.products
  for insert to authenticated
  with check (public.pode_acessar_modulo('estoque') or public.pode_acessar_modulo('financeiro'));
drop policy if exists "products: altera Estoque ou Financeiro" on public.products;
create policy "products: altera Estoque ou Financeiro" on public.products
  for update to authenticated
  using (public.pode_acessar_modulo('estoque') or public.pode_acessar_modulo('financeiro'))
  with check (public.pode_acessar_modulo('estoque') or public.pode_acessar_modulo('financeiro'));
drop policy if exists "products: admin exclui" on public.products;
create policy "products: admin exclui" on public.products
  for delete to authenticated using (public.eh_admin());

-- Romaneios (S2 delivery_receipts / delivery_receipt_items) --------------------
-- Donos: frente D (Financeiro → Etiquetas e romaneios). Criadas aqui só se não
-- existirem, com a estrutura do S2, porque o Kardex e os comprovantes leem delas.
-- client_id aponta para o cadastro novo (clientes); issuer_id fica sem FK
-- (emissores são da frente D).
create table if not exists public.delivery_receipts (
  id uuid primary key default gen_random_uuid(),
  number text not null default '',
  issue_date date not null default current_date,
  issued_by uuid,
  issued_by_name text,
  receiver_name text not null,
  receiver_cnpj text,
  address text,
  client_id uuid references public.clientes(id) on delete set null,
  cep text,
  address_number text,
  complement text,
  neighborhood text,
  city text,
  state text,
  phone text,
  invoice_number text,
  invoices jsonb not null default '[]'::jsonb,
  invoice_mode text not null default 'single',
  issuer_id uuid,
  issuer_name text,
  issuer_logo_url text,
  status text not null default 'Pendente Assinatura',
  signed_file_url text,
  signed_file_name text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.delivery_receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.delivery_receipts(id) on delete cascade,
  item_name text not null,
  item_code text,
  order_code text,
  quantity numeric not null default 0,
  invoiced_quantity numeric,
  product_id uuid references public.products(id) on delete set null,
  volumes jsonb not null default '[]'::jsonb,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists delivery_receipt_items_receipt_idx on public.delivery_receipt_items (receipt_id);
create index if not exists delivery_receipt_items_product_idx on public.delivery_receipt_items (product_id);

alter table public.delivery_receipts enable row level security;
alter table public.delivery_receipt_items enable row level security;
-- Leitura para quem usa o Kardex (Estoque) e os comprovantes (Expedição).
-- A gravação dos romaneios é definida pela frente D.
drop policy if exists "delivery_receipts: lê Estoque, Expedição ou Financeiro" on public.delivery_receipts;
create policy "delivery_receipts: lê Estoque, Expedição ou Financeiro" on public.delivery_receipts
  for select to authenticated using (public.pode_trabalhar_produtos());
drop policy if exists "delivery_receipt_items: lê Estoque, Expedição ou Financeiro" on public.delivery_receipt_items;
create policy "delivery_receipt_items: lê Estoque, Expedição ou Financeiro" on public.delivery_receipt_items
  for select to authenticated using (public.pode_trabalhar_produtos());

-- Cotações e avaliações (S2 quotes / evaluations) — Compras --------------------
-- Ligadas ao cadastro mestre de fornecedores. document_id aponta para os
-- documentos da frente D (sem FK aqui; no S2 era obrigatório, no sistema novo
-- a cotação também pode ser lançada pela tela de Compras sem documento).
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  document_id uuid,
  supplier_id uuid references public.fornecedores(id) on delete set null,
  supplier_name text,
  contact text,
  amount numeric,
  status text not null default 'Pendente' check (status in ('Pendente', 'Aprovado', 'Recusado')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists quotes_supplier_idx on public.quotes (supplier_id);
create index if not exists quotes_document_idx on public.quotes (document_id);
drop trigger if exists quotes_updated_at on public.quotes;
create trigger quotes_updated_at before update on public.quotes
  for each row execute function public.atualizar_updated_at();

create table if not exists public.evaluations (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.fornecedores(id) on delete cascade,
  document_id uuid,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);
create index if not exists evaluations_supplier_idx on public.evaluations (supplier_id);

do $$
declare t text;
begin
  foreach t in array array['quotes', 'evaluations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%1$s: lê Compras ou Financeiro" on public.%1$I', t);
    execute format('create policy "%1$s: lê Compras ou Financeiro" on public.%1$I for select to authenticated using (public.pode_acessar_modulo(''compras'') or public.pode_acessar_modulo(''financeiro''))', t);
    execute format('drop policy if exists "%1$s: grava Compras ou Financeiro" on public.%1$I', t);
    execute format('create policy "%1$s: grava Compras ou Financeiro" on public.%1$I for insert to authenticated with check (public.pode_acessar_modulo(''compras'') or public.pode_acessar_modulo(''financeiro''))', t);
    execute format('drop policy if exists "%1$s: altera Compras ou Financeiro" on public.%1$I', t);
    execute format('create policy "%1$s: altera Compras ou Financeiro" on public.%1$I for update to authenticated using (public.pode_acessar_modulo(''compras'') or public.pode_acessar_modulo(''financeiro'')) with check (public.pode_acessar_modulo(''compras'') or public.pode_acessar_modulo(''financeiro''))', t);
    execute format('drop policy if exists "%1$s: admin exclui" on public.%1$I', t);
    execute format('create policy "%1$s: admin exclui" on public.%1$I for delete to authenticated using (public.eh_admin())', t);
  end loop;
end $$;

-- Bucket privado notas-fiscais (PDF/XML das notas e fotos dos canhotos) --------
-- No S2 havia leitura e envio para anon: não repetir. Links assinados.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public)
    values ('notas-fiscais', 'notas-fiscais', false)
    on conflict (id) do update set public = false;

    drop policy if exists "notas-fiscais (entregas): lê quem trabalha com entregas" on storage.objects;
    create policy "notas-fiscais (entregas): lê quem trabalha com entregas" on storage.objects
      for select to authenticated
      using (bucket_id = 'notas-fiscais' and public.pode_trabalhar_entregas());
    -- Canhotos: só a pasta canhotos/, por quem tem Expedição.
    drop policy if exists "notas-fiscais (entregas): Expedição envia canhoto" on storage.objects;
    create policy "notas-fiscais (entregas): Expedição envia canhoto" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'notas-fiscais'
                  and (storage.foldername(name))[1] = 'canhotos'
                  and public.pode_acessar_modulo('expedicao'));
  end if;
end $$;

-- Configurações: ninguém altera o próprio setor, módulos, situação ou papéis ---
-- (no S2 a política profiles_update_own permitia). Vale também para admin;
-- gatilhos sem sessão (auth.uid() nulo: cadastro do Auth, scripts) passam.
create or replace function public.bloquear_alteracao_propria_perfil()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if auth.uid() is not null and auth.uid() = old.id and (
       new.setor_id is distinct from old.setor_id
    or new.modulos_liberados is distinct from old.modulos_liberados
    or new.ativo is distinct from old.ativo) then
    raise exception 'Você não pode alterar o próprio setor, módulos ou situação.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.bloquear_alteracao_propria_perfil() from public, anon, authenticated;
drop trigger if exists perfis_sem_alteracao_propria on public.perfis;
create trigger perfis_sem_alteracao_propria before update on public.perfis
  for each row execute function public.bloquear_alteracao_propria_perfil();

create or replace function public.bloquear_alteracao_propria_papel()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if auth.uid() is not null and auth.uid() = coalesce(new.user_id, old.user_id) then
    raise exception 'Você não pode alterar os próprios papéis.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function public.bloquear_alteracao_propria_papel() from public, anon, authenticated;
drop trigger if exists usuario_papeis_sem_alteracao_propria on public.usuario_papeis;
create trigger usuario_papeis_sem_alteracao_propria before insert or update or delete on public.usuario_papeis
  for each row execute function public.bloquear_alteracao_propria_papel();
