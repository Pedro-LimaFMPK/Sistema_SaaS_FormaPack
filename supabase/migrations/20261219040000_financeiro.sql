-- Frente D — Financeiro/Administrativo (porte do S2, "controledevigencias").
--
-- Mantém a estrutura operacional do S2 (faturamento_notas, bancos_faturamento,
-- documents, document_versions, document_subitems, issuers, delivery_receipts,
-- delivery_receipt_items). O que muda em relação ao legado:
--   * Acesso pelo modelo novo: módulo `financeiro` (pode_acessar_modulo) ou admin.
--     No S2 qualquer usuário logado lia tudo e só "admin" (papel automático do
--     primeiro acesso) gravava.
--   * Notas fiscais são dado fiscal (LGPD): leitura só para quem tem o módulo e
--     toda inclusão/alteração/exclusão fica em `auditoria`, inclusive as feitas
--     pela integração (service_role, sem usuário).
--   * Buckets `faturamento-documentos`, `documentos` e `notas-fiscais` PRIVADOS,
--     acesso por link assinado.
--   * Romaneios: tabelas compartilhadas com a frente E (Expedição) — criadas com
--     `if not exists`. Leitura por Financeiro, Expedição e Comercial; gravação
--     por Financeiro e Expedição.
--   * `delivery_requests` (solicitações de entrega) é da frente E; aqui só é
--     criada se ainda não existir, porque a API pública `notas-fiscais` grava nela.

-- ---------------------------------------------------------------------------
-- Bancos (cadastro usado no faturamento)
-- ---------------------------------------------------------------------------
create table if not exists public.bancos_faturamento (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  ativo       boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index if not exists bancos_faturamento_nome_unico
  on public.bancos_faturamento (lower(btrim(nome)));

-- ---------------------------------------------------------------------------
-- Notas fiscais (faturamento)
-- ---------------------------------------------------------------------------
create table if not exists public.faturamento_notas (
  id                          uuid primary key default gen_random_uuid(),
  numero_nf                   text not null,
  serie                       text,
  tipo_nota                   text not null,
  categoria_operacao          text,
  cfop                        text,
  empresa_emissora            text,
  cnpj_emissor                text not null,
  regime_tributario           text,
  cliente_nome                text,
  cliente_cnpj                text,
  segmento_obs                text,
  data_emissao                date,
  data_vencimento             date,
  valor_produtos_servicos     numeric not null default 0,
  valor_icms                  numeric not null default 0,
  valor_icms_st               numeric not null default 0,
  valor_ipi                   numeric not null default 0,
  valor_pis                   numeric not null default 0,
  valor_cofins                numeric not null default 0,
  valor_iss                   numeric not null default 0,
  valor_ibs                   numeric not null default 0,
  valor_cbs                   numeric not null default 0,
  valor_is                    numeric not null default 0,
  total_impostos              numeric not null default 0,
  valor_total_nf              numeric not null default 0,
  valor_liquido               numeric not null default 0,
  status_nota                 text default 'Autorizada',
  chave_acesso                text,
  protocolo                   text,
  protocolo_autorizacao       text,
  nome_imposto                text,
  justificativa_cancelamento  text,
  data_cancelamento           timestamptz,
  pdf_path                    text,
  pdf_name                    text,
  pdf_url                     text,
  xml_path                    text,
  xml_name                    text,
  xml_url                     text,
  xml_hash                    text,
  xml_cancelamento_url        text,
  cartas_correcao             jsonb not null default '[]'::jsonb,
  observacoes_adicionais      text,
  dados_especiais             boolean not null default false,
  banco_id                    uuid references public.bancos_faturamento(id) on delete restrict,
  criado_em                   timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

-- Duplicidade (S2 0008): mesmo número (sem zeros à esquerda), mesmo CNPJ (só
-- dígitos) e mesmo tipo é a mesma nota; chave de acesso é única quando existe.
create unique index if not exists faturamento_notas_nf_normalizada_unica
  on public.faturamento_notas (ltrim(btrim(numero_nf), '0'), regexp_replace(cnpj_emissor, '\D', '', 'g'), tipo_nota);
create unique index if not exists faturamento_notas_chave_acesso_unica
  on public.faturamento_notas (chave_acesso)
  where chave_acesso is not null and chave_acesso <> '';
create index if not exists faturamento_notas_data_emissao on public.faturamento_notas (data_emissao desc);
create index if not exists faturamento_notas_empresa_emissora on public.faturamento_notas (empresa_emissora);
create index if not exists faturamento_notas_status_nota on public.faturamento_notas (status_nota);
create index if not exists faturamento_notas_tipo_nota on public.faturamento_notas (tipo_nota);
create index if not exists faturamento_notas_banco_id on public.faturamento_notas (banco_id);

create trigger faturamento_notas_updated_at before update on public.faturamento_notas
  for each row execute function public.atualizar_updated_at();

-- Quem trabalha com o financeiro (módulo liberado ou admin).
create or replace function public.pode_acessar_financeiro()
returns boolean language sql stable security definer set search_path = public
as $$
  select public.eh_admin() or public.pode_acessar_modulo('financeiro');
$$;
revoke execute on function public.pode_acessar_financeiro() from public, anon;
grant execute on function public.pode_acessar_financeiro() to authenticated, service_role;

-- Auditoria (LGPD): toda gravação em nota fiscal vira registro em `auditoria`,
-- inclusive as feitas pela integração (auth.uid() nulo = "integração").
create or replace function public.auditar_faturamento_nota()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  _linha public.faturamento_notas;
  _campos text[];
begin
  _linha := coalesce(new, old);
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}')
      into _campos
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o on o.key = n.key
     where n.value is distinct from o.value and n.key not in ('updated_at');
    if cardinality(_campos) = 0 then
      return new;
    end if;
  end if;
  insert into public.auditoria (user_id, acao, entidade, detalhes)
  values (
    auth.uid(),
    case tg_op when 'INSERT' then 'CRIOU' when 'UPDATE' then 'EDITOU' else 'EXCLUIU' end,
    'faturamento_notas',
    jsonb_build_object(
      'id', _linha.id,
      'numero_nf', _linha.numero_nf,
      'tipo_nota', _linha.tipo_nota,
      'cnpj_emissor', _linha.cnpj_emissor,
      'origem', case when auth.uid() is null then 'integração' else 'usuário' end
    ) || case when tg_op = 'UPDATE' then jsonb_build_object('campos', to_jsonb(_campos)) else '{}'::jsonb end
  );
  return coalesce(new, old);
end;
$$;
create trigger faturamento_notas_auditoria after insert or update or delete on public.faturamento_notas
  for each row execute function public.auditar_faturamento_nota();

alter table public.bancos_faturamento enable row level security;
alter table public.faturamento_notas enable row level security;
grant select, insert, update, delete on public.bancos_faturamento, public.faturamento_notas to authenticated;
grant all on public.bancos_faturamento, public.faturamento_notas to service_role;

create policy "bancos_faturamento: lê quem tem Financeiro" on public.bancos_faturamento
  for select to authenticated using ((select public.pode_acessar_financeiro()));
create policy "bancos_faturamento: cria quem tem Financeiro" on public.bancos_faturamento
  for insert to authenticated with check ((select public.pode_acessar_financeiro()));
create policy "bancos_faturamento: altera quem tem Financeiro" on public.bancos_faturamento
  for update to authenticated using ((select public.pode_acessar_financeiro()))
  with check ((select public.pode_acessar_financeiro()));
create policy "bancos_faturamento: exclui admin" on public.bancos_faturamento
  for delete to authenticated using ((select public.eh_admin()));

create policy "faturamento_notas: lê quem tem Financeiro" on public.faturamento_notas
  for select to authenticated using ((select public.pode_acessar_financeiro()));
create policy "faturamento_notas: cria quem tem Financeiro" on public.faturamento_notas
  for insert to authenticated with check ((select public.pode_acessar_financeiro()));
create policy "faturamento_notas: altera quem tem Financeiro" on public.faturamento_notas
  for update to authenticated using ((select public.pode_acessar_financeiro()))
  with check ((select public.pode_acessar_financeiro()));
create policy "faturamento_notas: exclui quem tem Financeiro" on public.faturamento_notas
  for delete to authenticated using ((select public.pode_acessar_financeiro()));

insert into public.bancos_faturamento (nome)
select v.nome from (values ('Olam'), ('New Trade'), ('Bandeirantes'), ('Asaas'), ('Itaú')) as v(nome)
where not exists (select 1 from public.bancos_faturamento b where lower(btrim(b.nome)) = lower(btrim(v.nome)));

-- ---------------------------------------------------------------------------
-- Emissores (empresas que assinam documentos e romaneios)
-- ---------------------------------------------------------------------------
create table if not exists public.issuers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  cnpj        text,
  logo_url    text,
  logo_name   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Documentos, versões (histórico/laudos) e subelementos — vencimentos
-- ---------------------------------------------------------------------------
create table if not exists public.documents (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null,
  category             text not null,
  issue_date           date,
  expiry_date          date,
  status               text not null default 'Vigente',
  file_url             text,
  file_name            text,
  notes                text,
  purpose              text,
  issuer_id            uuid references public.issuers(id) on delete set null,
  inactivation_reason  text,
  renewal_frequency    text not null default 'Anual',
  renewal_custom_days  integer,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index if not exists documents_expiry_date on public.documents (expiry_date);

create table if not exists public.document_versions (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.documents(id) on delete cascade,
  year         integer,
  issue_date   date,
  expiry_date  date,
  file_url     text,
  file_name    text,
  notes        text,
  created_at   timestamptz not null default now()
);
create index if not exists document_versions_document on public.document_versions (document_id);

create table if not exists public.document_subitems (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.documents(id) on delete cascade,
  name         text not null,
  issue_date   date,
  expiry_date  date,
  status       text not null default 'Vigente',
  file_url     text,
  file_name    text,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists document_subitems_document on public.document_subitems (document_id);

create trigger issuers_updated_at before update on public.issuers
  for each row execute function public.atualizar_updated_at();
create trigger documents_updated_at before update on public.documents
  for each row execute function public.atualizar_updated_at();
create trigger document_subitems_updated_at before update on public.document_subitems
  for each row execute function public.atualizar_updated_at();

alter table public.issuers enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.document_subitems enable row level security;
grant select, insert, update, delete on public.issuers, public.documents, public.document_versions, public.document_subitems to authenticated;
grant all on public.issuers, public.documents, public.document_versions, public.document_subitems to service_role;

do $$
declare t text;
begin
  foreach t in array array['documents', 'document_versions', 'document_subitems'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.pode_acessar_financeiro()))', t || ': lê quem tem Financeiro', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.pode_acessar_financeiro()))', t || ': cria quem tem Financeiro', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.pode_acessar_financeiro())) with check ((select public.pode_acessar_financeiro()))', t || ': altera quem tem Financeiro', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.pode_acessar_financeiro()))', t || ': exclui quem tem Financeiro', t);
  end loop;
end $$;

-- Emissores aparecem também no romaneio (Expedição).
create policy "issuers: lê quem tem Financeiro, Expedição ou Comercial" on public.issuers
  for select to authenticated using (
    (select public.pode_acessar_financeiro()) or (select public.pode_acessar_modulo('expedicao'))
    or (select public.pode_acessar_modulo('comercial')));
create policy "issuers: cria quem tem Financeiro" on public.issuers
  for insert to authenticated with check ((select public.pode_acessar_financeiro()));
create policy "issuers: altera quem tem Financeiro" on public.issuers
  for update to authenticated using ((select public.pode_acessar_financeiro()))
  with check ((select public.pode_acessar_financeiro()));
create policy "issuers: exclui quem tem Financeiro" on public.issuers
  for delete to authenticated using ((select public.pode_acessar_financeiro()));

-- ---------------------------------------------------------------------------
-- Romaneios (compartilhados com a frente E — Expedição)
-- ---------------------------------------------------------------------------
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

create table if not exists public.delivery_receipts (
  id                uuid primary key default gen_random_uuid(),
  number            text not null unique,
  issue_date        date not null default current_date,
  issued_by         uuid references auth.users(id) on delete set null,
  issued_by_name    text,
  receiver_name     text not null,
  receiver_cnpj     text,
  client_id         uuid references public.clientes(id) on delete set null,
  address           text,
  cep               text,
  address_number    text,
  complement        text,
  neighborhood      text,
  city              text,
  state             text,
  phone             text,
  invoice_number    text,
  invoices          jsonb not null default '[]'::jsonb,
  invoice_mode      text not null default 'Informar NF',
  issuer_id         uuid references public.issuers(id) on delete set null,
  issuer_name       text,
  issuer_logo_url   text,
  status            text not null default 'Pendente Assinatura',
  signed_file_url   text,
  signed_file_name  text,
  notes             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
alter table public.delivery_receipts alter column number set default public.next_delivery_receipt_number();
create index if not exists delivery_receipts_receiver_name on public.delivery_receipts (receiver_name);
create index if not exists delivery_receipts_status on public.delivery_receipts (status);
create index if not exists delivery_receipts_created_at on public.delivery_receipts (created_at desc);

create table if not exists public.delivery_receipt_items (
  id                 uuid primary key default gen_random_uuid(),
  receipt_id         uuid not null references public.delivery_receipts(id) on delete cascade,
  item_name          text not null,
  item_code          text,
  order_code         text,
  quantity           numeric not null default 1,
  invoiced_quantity  numeric,
  -- produto do cadastro de Produtos/Kardex (frente E); sem FK aqui para não
  -- depender da ordem das migrações das frentes.
  product_id         uuid,
  volumes            jsonb not null default '[]'::jsonb,
  notes              text,
  created_at         timestamptz not null default now()
);
create index if not exists delivery_receipt_items_receipt on public.delivery_receipt_items (receipt_id);

drop trigger if exists delivery_receipts_updated_at on public.delivery_receipts;
create trigger delivery_receipts_updated_at before update on public.delivery_receipts
  for each row execute function public.atualizar_updated_at();

create or replace function public.pode_ver_romaneios()
returns boolean language sql stable security definer set search_path = public
as $$
  select public.eh_admin() or public.pode_acessar_modulo('financeiro')
      or public.pode_acessar_modulo('expedicao') or public.pode_acessar_modulo('comercial');
$$;
create or replace function public.pode_gerir_romaneios()
returns boolean language sql stable security definer set search_path = public
as $$
  select public.eh_admin() or public.pode_acessar_modulo('financeiro') or public.pode_acessar_modulo('expedicao');
$$;
revoke execute on function public.pode_ver_romaneios(), public.pode_gerir_romaneios() from public, anon;
grant execute on function public.pode_ver_romaneios(), public.pode_gerir_romaneios() to authenticated, service_role;

alter table public.delivery_receipts enable row level security;
alter table public.delivery_receipt_items enable row level security;
grant select, insert, update, delete on public.delivery_receipts, public.delivery_receipt_items to authenticated;
grant all on public.delivery_receipts, public.delivery_receipt_items to service_role;

do $$
declare t text;
begin
  foreach t in array array['delivery_receipts', 'delivery_receipt_items'] loop
    execute format('drop policy if exists %I on public.%I', t || ': financeiro lê', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.pode_ver_romaneios()))', t || ': financeiro lê', t);
    execute format('drop policy if exists %I on public.%I', t || ': financeiro cria', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.pode_gerir_romaneios()))', t || ': financeiro cria', t);
    execute format('drop policy if exists %I on public.%I', t || ': financeiro altera', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.pode_gerir_romaneios())) with check ((select public.pode_gerir_romaneios()))', t || ': financeiro altera', t);
    execute format('drop policy if exists %I on public.%I', t || ': financeiro exclui', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.pode_gerir_romaneios()))', t || ': financeiro exclui', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Solicitações de entrega (tabela da frente E). Criada aqui só se ainda não
-- existir, porque a API pública `notas-fiscais` (porte do S2) grava nela.
-- Políticas e telas ficam com a frente E; sem política, só o service_role grava.
-- ---------------------------------------------------------------------------
create table if not exists public.delivery_requests (
  id                   uuid primary key default gen_random_uuid(),
  client_name          text not null,
  trade_name           text,
  requester_name       text,
  invoice_number       text,
  order_code           text,
  address              text,
  cep                  text,
  address_number       text,
  complement           text,
  neighborhood         text,
  city                 text,
  state                text,
  contact              text,
  phone                text,
  carrier              text,
  carrier_cnpj         text,
  transport_type       text,
  cargo_segment        text,
  delivery_window      text,
  volumes              integer,
  notes                text,
  status               text not null default 'Pendente Administrativo',
  origem               text not null default 'manual',
  pdf_url              text,
  xml_url              text,
  emission_date        date,
  pcp_date             date,
  delivery_date        date,
  mes                  integer generated always as (extract(month from delivery_date)::integer) stored,
  semana_do_ano        integer generated always as (extract(week from delivery_date)::integer) stored,
  driver_name          text,
  vehicle_name         text,
  route_created_at     timestamptz,
  signature_photo_url  text,
  signed_at            timestamptz,
  created_by           uuid references auth.users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
alter table public.delivery_requests enable row level security;
grant all on public.delivery_requests to service_role;

-- ---------------------------------------------------------------------------
-- Storage: buckets privados, acesso por link assinado
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public)
    values ('faturamento-documentos', 'faturamento-documentos', false),
           ('documentos', 'documentos', false),
           ('notas-fiscais', 'notas-fiscais', false)
    on conflict (id) do update set public = false;

    create policy "faturamento-documentos: lê quem tem Financeiro" on storage.objects
      for select to authenticated using (bucket_id = 'faturamento-documentos' and public.pode_acessar_financeiro());
    create policy "faturamento-documentos: envia quem tem Financeiro" on storage.objects
      for insert to authenticated with check (bucket_id = 'faturamento-documentos' and public.pode_acessar_financeiro());
    create policy "faturamento-documentos: altera quem tem Financeiro" on storage.objects
      for update to authenticated using (bucket_id = 'faturamento-documentos' and public.pode_acessar_financeiro())
      with check (bucket_id = 'faturamento-documentos' and public.pode_acessar_financeiro());
    create policy "faturamento-documentos: apaga quem tem Financeiro" on storage.objects
      for delete to authenticated using (bucket_id = 'faturamento-documentos' and public.pode_acessar_financeiro());

    -- `documentos` guarda documentos de vigência, logos de emissores (pasta
    -- `logotipos/`) e canhotos assinados de romaneio (pasta `romaneios/`).
    create policy "documentos: lê quem tem Financeiro" on storage.objects
      for select to authenticated using (bucket_id = 'documentos' and (public.pode_acessar_financeiro()
        or ((storage.foldername(name))[1] in ('romaneios', 'logotipos') and public.pode_ver_romaneios())));
    create policy "documentos: envia quem tem Financeiro" on storage.objects
      for insert to authenticated with check (bucket_id = 'documentos' and (public.pode_acessar_financeiro()
        or ((storage.foldername(name))[1] = 'romaneios' and public.pode_gerir_romaneios())));
    create policy "documentos: altera quem tem Financeiro" on storage.objects
      for update to authenticated using (bucket_id = 'documentos' and public.pode_acessar_financeiro())
      with check (bucket_id = 'documentos' and public.pode_acessar_financeiro());
    create policy "documentos: apaga quem tem Financeiro" on storage.objects
      for delete to authenticated using (bucket_id = 'documentos' and public.pode_acessar_financeiro());

    -- `notas-fiscais`: PDF/XML das NFs recebidas pela API `notas-fiscais`
    -- (service_role) e canhotos da logística (frente E).
    create policy "notas-fiscais: lê quem tem Financeiro ou Expedição" on storage.objects
      for select to authenticated using (bucket_id = 'notas-fiscais' and public.pode_gerir_romaneios());
    create policy "notas-fiscais: envia quem tem Financeiro ou Expedição" on storage.objects
      for insert to authenticated with check (bucket_id = 'notas-fiscais' and public.pode_gerir_romaneios());
  end if;
end $$;
