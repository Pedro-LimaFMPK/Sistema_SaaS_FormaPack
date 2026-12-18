-- =============================================================================
-- S.O.D. — solicitações (porte da tabela `requests` do S1)
--
-- A estrutura é a mesma do S1 (cliente, embalagens, engenharia, F8 e pedido em
-- JSONB), para o código e os testes do S1 funcionarem sem adaptação. Mudanças:
--   * Acesso: S1 liberava tudo a qualquer usuário logado. Aqui trabalham com a
--     S.O.D. quem tem o módulo Comercial ou Produção (Pré-Impressão, PCP).
--   * O vínculo com o cadastro de clientes usa as colunas do cadastro v2
--     (codigo, documento, uf_faturamento…), não as do S1.
--   * faca_conjugada_id fica sem chave estrangeira até o cadastro de facas
--     entrar (D-011); a validação da F8 conjugada entra junto com as facas.
--   * Bucket `request-files` PRIVADO (no S1 foi criado público), acesso por
--     links assinados.
-- =============================================================================

create table public.requests (
  id                      text primary key,
  status                  text not null default 'Aguardando Análise',
  client                  jsonb not null default '{}',
  items                   jsonb not null default '[]',
  engineering             jsonb,
  f8                      jsonb,
  pedido                  jsonb,
  monday_item_id          text,
  monday_subitem_ids      jsonb,
  monday_pedido_item_ids  jsonb,
  equipamentos_alocados   jsonb not null default '[]',
  sem_sod                 boolean not null default false,
  origem_registro         text not null default 'SOD' check (origem_registro in ('SOD', 'F8_MANUAL', 'PEDIDO')),
  is_conjugada            boolean not null default false,
  titulo_conjugacao       text,
  itens_conjugados        jsonb not null default '[]',
  preview_montagem_url    text,
  faca_conjugada_id       uuid,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
comment on column public.requests.preview_montagem_url is
  'Caminho durável ou URL da montagem; arquivos privados são assinados apenas para exibição.';

create index requests_created_at on public.requests (created_at desc);
create index requests_status on public.requests (status);
create index requests_updated_at on public.requests (updated_at desc);
create index requests_cliente_id on public.requests ((client->>'clienteId'));

create trigger requests_updated_at before update on public.requests
  for each row execute function public.atualizar_updated_at();

-- Acesso ----------------------------------------------------------------------
create or replace function public.pode_trabalhar_solicitacoes()
returns boolean language sql stable security definer set search_path = public
as $$ select public.pode_acessar_modulo('comercial') or public.pode_acessar_modulo('producao'); $$;
revoke all on function public.pode_trabalhar_solicitacoes() from public, anon;
grant execute on function public.pode_trabalhar_solicitacoes() to authenticated;

alter table public.requests enable row level security;
create policy "requests: lê quem tem Comercial ou Produção" on public.requests
  for select to authenticated using (public.pode_trabalhar_solicitacoes());
create policy "requests: cria quem tem Comercial ou Produção" on public.requests
  for insert to authenticated with check (public.pode_trabalhar_solicitacoes());
create policy "requests: altera quem tem Comercial ou Produção" on public.requests
  for update to authenticated using (public.pode_trabalhar_solicitacoes()) with check (public.pode_trabalhar_solicitacoes());
create policy "requests: exclui quem tem Comercial ou Produção" on public.requests
  for delete to authenticated using (public.pode_trabalhar_solicitacoes());

-- Operações atômicas sobre UMA embalagem (S1: 0008_granular_request_items) -----
create or replace function public.patch_request_item(p_request_id text, p_item_id text, p_patch jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare v_items jsonb;
begin
  update public.requests r set items = case
    when exists (select 1 from jsonb_array_elements(coalesce(r.items,'[]'::jsonb)) e where e->>'itemId' = p_item_id)
    then (select jsonb_agg(case when e->>'itemId' = p_item_id then e || p_patch else e end order by ord)
          from jsonb_array_elements(r.items) with ordinality t(e, ord))
    else coalesce(r.items,'[]'::jsonb) || jsonb_build_array(p_patch || jsonb_build_object('itemId', p_item_id))
  end, updated_at = now()
  where r.id = p_request_id returning items into v_items;
  if v_items is null then raise exception 'Solicitação não encontrada'; end if;
  return v_items;
end $$;

create or replace function public.remove_request_item(p_request_id text, p_item_id text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare v_items jsonb;
begin
  update public.requests r set items = coalesce((select jsonb_agg(e order by ord)
      from jsonb_array_elements(r.items) with ordinality t(e, ord) where e->>'itemId' <> p_item_id), '[]'::jsonb),
    updated_at = now()
  where r.id = p_request_id returning items into v_items;
  return v_items;
end $$;

create or replace function public.insert_request_item_after(p_request_id text, p_after_item_id text, p_item jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare v_items jsonb;
begin
  update public.requests r set items = (
    select coalesce(jsonb_agg(x order by o1, o2), '[]'::jsonb) from (
      select e as x, ord as o1, 0 as o2 from jsonb_array_elements(coalesce(r.items,'[]'::jsonb)) with ordinality t(e, ord)
      union all
      select p_item, coalesce((select ord from jsonb_array_elements(coalesce(r.items,'[]'::jsonb)) with ordinality t(e, ord) where e->>'itemId' = p_after_item_id limit 1), 1000000), 1
    ) s), updated_at = now()
  where r.id = p_request_id returning items into v_items;
  return v_items;
end $$;

create or replace function public.reorder_request_items(p_request_id text, p_order text[])
returns jsonb language plpgsql security invoker set search_path = public as $$
declare v_items jsonb;
begin
  update public.requests r set items = (
    select coalesce(jsonb_agg(e order by coalesce(array_position(p_order, e->>'itemId'), 100000 + ord)), '[]'::jsonb)
    from jsonb_array_elements(coalesce(r.items,'[]'::jsonb)) with ordinality t(e, ord)), updated_at = now()
  where r.id = p_request_id returning items into v_items;
  return v_items;
end $$;

revoke all on function public.patch_request_item(text, text, jsonb) from public, anon;
revoke all on function public.remove_request_item(text, text) from public, anon;
revoke all on function public.insert_request_item_after(text, text, jsonb) from public, anon;
revoke all on function public.reorder_request_items(text, text[]) from public, anon;
grant execute on function public.patch_request_item(text, text, jsonb), public.remove_request_item(text, text),
  public.insert_request_item_after(text, text, jsonb), public.reorder_request_items(text, text[]) to authenticated;

-- Vínculo da S.O.D. com o cadastro de clientes (S1: 0004_link_request_clients) ---
-- Encontra o cliente por id, depois CNPJ/CPF, depois nome; se não houver, cria.
create or replace function public.resolve_cliente_for_request(p_client jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  v_name   text := btrim(coalesce(p_client->>'name', ''));
  v_fant   text := nullif(btrim(coalesce(p_client->>'nomeFantasia', '')), '');
  v_digits text := regexp_replace(coalesce(p_client->>'cnpj', ''), '\D', '', 'g');
  v_doc    text;
  v_fat    text := nullif(btrim(coalesce(p_client->>'faturamento', '')), '');
  v_row    public.clientes%rowtype;
begin
  if v_name = '' then return p_client; end if;
  if coalesce(p_client->>'clienteId', '') <> '' then
    select * into v_row from public.clientes where id::text = p_client->>'clienteId';
    if v_row.id is not null then
      return p_client || jsonb_build_object('codigoCliente', v_row.codigo);
    end if;
  end if;
  if length(v_digits) in (11, 14) then
    v_doc := v_digits;
    select * into v_row from public.clientes where documento = v_digits limit 1;
  end if;
  if v_row.id is null then
    select * into v_row from public.clientes
    where lower(btrim(razao_social)) = lower(v_name) or lower(btrim(nome_fantasia)) = lower(v_name)
       or (v_fant is not null and lower(btrim(nome_fantasia)) = lower(v_fant))
    order by arquivado, created_at limit 1;
  end if;
  if v_row.id is null then
    begin
      insert into public.clientes (
        razao_social, nome_fantasia, tipo_documento, documento, endereco_fiscal, negociante_original,
        condicao_pagamento, faturamento_original, tipo_faturamento, uf_faturamento, emails,
        inscricao_estadual, endereco_entrega)
      values (
        v_name, coalesce(v_fant, v_name),
        case length(v_doc) when 14 then 'cnpj' when 11 then 'cpf' end, v_doc,
        nullif(btrim(coalesce(p_client->>'address', '')), ''),
        nullif(btrim(coalesce(p_client->>'representante', '')), ''),
        nullif(btrim(coalesce(p_client->>'condicaoPagamento', '')), ''),
        v_fat,
        case when v_fat ~* 'romaneio' then 'romaneio' when v_fat ~* 'nota|venda' then 'nota_venda' end,
        nullif(upper(left(btrim(coalesce(p_client->>'estadoFaturamento', '')), 2)), ''),
        coalesce(array(select distinct x from unnest(regexp_split_to_array(lower(coalesce(p_client->>'email', '')), '[;,\s]+')) x where x like '%@%'), '{}'),
        nullif(btrim(coalesce(p_client->>'inscricaoEstadual', '')), ''),
        nullif(btrim(coalesce(p_client->>'enderecoEntrega', '')), ''))
      returning * into v_row;
    exception when unique_violation then
      insert into public.clientes (razao_social, nome_fantasia) values (v_name, coalesce(v_fant, v_name))
      returning * into v_row;
    end;
  end if;
  return p_client || jsonb_build_object('clienteId', v_row.id::text, 'codigoCliente', v_row.codigo);
end $$;
revoke all on function public.resolve_cliente_for_request(jsonb) from public, anon;
grant execute on function public.resolve_cliente_for_request(jsonb) to authenticated;

create or replace function public.link_request_cliente()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(new.client->>'name', '') <> '' then
    new.client := public.resolve_cliente_for_request(new.client);
  end if;
  return new;
end $$;
revoke all on function public.link_request_cliente() from public, anon, authenticated;

create trigger requests_vincula_cliente before insert or update of client on public.requests
  for each row execute function public.link_request_cliente();

-- Tempo real (S1: canal sod-{id}) ---------------------------------------------
alter table public.requests replica identity full;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.requests;
  end if;
end $$;

-- Arquivos da S.O.D. (anexos, desenhos técnicos, fotos de protótipo) ----------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public)
    values ('request-files', 'request-files', false)
    on conflict (id) do update set public = false;

    create policy "request-files: lê quem trabalha com S.O.D." on storage.objects
      for select to authenticated using (bucket_id = 'request-files' and public.pode_trabalhar_solicitacoes());
    create policy "request-files: envia quem trabalha com S.O.D." on storage.objects
      for insert to authenticated with check (bucket_id = 'request-files' and public.pode_trabalhar_solicitacoes());
    create policy "request-files: altera quem trabalha com S.O.D." on storage.objects
      for update to authenticated using (bucket_id = 'request-files' and public.pode_trabalhar_solicitacoes())
      with check (bucket_id = 'request-files' and public.pode_trabalhar_solicitacoes());
    create policy "request-files: apaga quem trabalha com S.O.D." on storage.objects
      for delete to authenticated using (bucket_id = 'request-files' and public.pode_trabalhar_solicitacoes());
  end if;
end $$;
