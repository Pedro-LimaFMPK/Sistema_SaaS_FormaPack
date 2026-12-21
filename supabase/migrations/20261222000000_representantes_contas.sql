-- =============================================================================
-- Representantes comerciais e Gerenciamento de Contas (D-028)
--
-- * Cadastro de representantes (`representantes`). Lê e grava quem tem
--   Comercial ou Cadastros (pode_gravar_clientes); exclui só o administrador
--   (o normal é desativar).
-- * `clientes.representante_id` substitui os textos `vendedor` e `representante`
--   do cadastro v2. Carga a partir dos nomes existentes:
--     - representante do cliente = vendedor, se houver; senão o texto de
--       representante (parceiro Embalaê);
--     - "Plaza" e "Rodrigo Plaza" viram um só cadastro, "Rodrigo Plaza";
--     - "Sara" não é criada: os clientes dela vão para "Formapack" (conta da
--       casa, criada aqui);
--     - clientes sem vendedor nem representante ficam sem representante.
--   Depois da carga as colunas de texto são removidas. `negociante_original`
--   (valor bruto do legado), `empresa` e `comissao_pct` continuam.
--   As S.O.D. que citam Sara ou Plaza no texto do cliente (JSON) passam a citar
--   "Formapack" / "Rodrigo Plaza", sem mexer na data de atualização.
-- * `clientes.alerta_operacional`: aviso para o comercial (ex.: "cliente paga o
--   papel direto ao fornecedor"), mostrado no dossiê da conta.
-- * `cliente_contatos`: Matriz de Contatos por Função da marca (porte do MVP
--   Hub Comercial do S1, 0020_create_cliente_contatos), ligada à marca (nome
--   fantasia normalizado) e, opcionalmente, a uma razão social.
-- * `requests.motivo_perda`: motivo registrado quando a S.O.D. é cancelada ou
--   fica sem retorno (Pipeline de Conversão).
--
-- Observação: `supabase/seed.sql` (gerado em 17/12) ainda tem as colunas antigas.
-- Ele já foi carregado na nuvem antes desta migração; `npm run verificar-migracoes`
-- aplica o seed antes desta migração para validar a carga sobre os dados reais.
-- =============================================================================

-- 1. Representantes -----------------------------------------------------------
create table if not exists public.representantes (
  id                   uuid primary key default gen_random_uuid(),
  nome                 text not null check (btrim(nome) <> ''),
  email                text,
  telefone             text,
  comissao_padrao_pct  numeric(5,2) not null default 0 check (comissao_padrao_pct between 0 and 100),
  meta_mensal          numeric(14,2) check (meta_mensal is null or meta_mensal >= 0),
  ativo                boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
comment on table public.representantes is
  'Representantes comerciais (D-028). "Formapack" é a conta da casa.';
create unique index if not exists representantes_nome_unico
  on public.representantes (lower(btrim(nome)));

drop trigger if exists representantes_updated_at on public.representantes;
create trigger representantes_updated_at before update on public.representantes
  for each row execute function public.atualizar_updated_at();

alter table public.representantes enable row level security;
drop policy if exists "representantes: lê quem tem Comercial ou Cadastros" on public.representantes;
drop policy if exists "representantes: cria quem tem Comercial ou Cadastros" on public.representantes;
drop policy if exists "representantes: altera quem tem Comercial ou Cadastros" on public.representantes;
drop policy if exists "representantes: exclui admin" on public.representantes;
create policy "representantes: lê quem tem Comercial ou Cadastros" on public.representantes
  for select to authenticated using (public.pode_gravar_clientes());
create policy "representantes: cria quem tem Comercial ou Cadastros" on public.representantes
  for insert to authenticated with check (public.pode_gravar_clientes());
create policy "representantes: altera quem tem Comercial ou Cadastros" on public.representantes
  for update to authenticated using (public.pode_gravar_clientes())
  with check (public.pode_gravar_clientes());
create policy "representantes: exclui admin" on public.representantes
  for delete to authenticated using (public.eh_admin());
grant select, insert, update, delete on public.representantes to authenticated;

-- 2. Clientes: representante e alerta operacional ------------------------------
alter table public.clientes
  add column if not exists representante_id uuid references public.representantes (id) on delete set null,
  add column if not exists alerta_operacional text;
create index if not exists clientes_representante on public.clientes (representante_id);

-- Conta da casa
insert into public.representantes (nome) values ('Formapack')
on conflict do nothing;

-- Carga a partir dos textos (só se as colunas antigas ainda existirem).
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'clientes' and column_name = 'vendedor') then

    create temporary table _rep_cliente on commit drop as
    select c.id as cliente_id,
           case
             when lower(n.nome) in ('plaza', 'rodrigo plaza') then 'Rodrigo Plaza'
             when lower(n.nome) = 'sara' then 'Formapack'
             else n.nome
           end as nome
    from public.clientes c
    cross join lateral (
      select coalesce(nullif(btrim(c.vendedor), ''), nullif(btrim(c.representante), '')) as nome
    ) n
    where n.nome is not null;

    insert into public.representantes (nome)
    select distinct on (lower(nome)) nome from _rep_cliente order by lower(nome), nome
    on conflict do nothing;

    update public.clientes c
       set representante_id = r.id
      from _rep_cliente x
      join public.representantes r on lower(btrim(r.nome)) = lower(x.nome)
     where c.id = x.cliente_id and c.representante_id is null;

    alter table public.clientes drop column vendedor;
    alter table public.clientes drop column representante;
  end if;
end $$;

-- Texto do representante nas S.O.D. (JSON do cliente) que citam Sara ou Plaza.
-- Gatilhos de updated_at, vínculo de cliente e número de pedido ficam desligados
-- durante a correção para não alterar datas nem criar clientes.
alter table public.requests disable trigger requests_updated_at;
alter table public.requests disable trigger requests_vincula_cliente;
alter table public.requests disable trigger trg_assign_pedido_numeros;
update public.requests
   set client = jsonb_set(client, '{representante}', to_jsonb(
         case when client->>'representante' ~* '\msara\M' then 'Formapack' else 'Rodrigo Plaza' end))
 where client->>'representante' ~* '\m(sara|plaza)\M'
   and client->>'representante' not in ('Formapack', 'Rodrigo Plaza');
alter table public.requests enable trigger requests_updated_at;
alter table public.requests enable trigger requests_vincula_cliente;
alter table public.requests enable trigger trg_assign_pedido_numeros;

-- Vínculo S.O.D. → cliente: o cliente criado pela S.O.D. recebe o representante
-- escolhido (id no JSON) ou, se não houver, o de mesmo nome.
create or replace function public.resolve_cliente_for_request(p_client jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  v_name   text := btrim(coalesce(p_client->>'name', ''));
  v_fant   text := nullif(btrim(coalesce(p_client->>'nomeFantasia', '')), '');
  v_digits text := regexp_replace(coalesce(p_client->>'cnpj', ''), '\D', '', 'g');
  v_doc    text;
  v_fat    text := nullif(btrim(coalesce(p_client->>'faturamento', '')), '');
  v_rep    uuid;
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
    select r.id into v_rep from public.representantes r
     where r.id::text = coalesce(p_client->>'representanteId', '')
        or lower(btrim(r.nome)) = lower(btrim(coalesce(p_client->>'representante', '')))
     order by (r.id::text = coalesce(p_client->>'representanteId', '')) desc
     limit 1;
    begin
      insert into public.clientes (
        razao_social, nome_fantasia, tipo_documento, documento, endereco_fiscal, negociante_original,
        representante_id, condicao_pagamento, faturamento_original, tipo_faturamento, uf_faturamento,
        emails, inscricao_estadual, endereco_entrega)
      values (
        v_name, coalesce(v_fant, v_name),
        case length(v_doc) when 14 then 'cnpj' when 11 then 'cpf' end, v_doc,
        nullif(btrim(coalesce(p_client->>'address', '')), ''),
        nullif(btrim(coalesce(p_client->>'representante', '')), ''),
        v_rep,
        nullif(btrim(coalesce(p_client->>'condicaoPagamento', '')), ''),
        v_fat,
        case when v_fat ~* 'romaneio' then 'romaneio' when v_fat ~* 'nota|venda' then 'nota_venda' end,
        nullif(upper(left(btrim(coalesce(p_client->>'estadoFaturamento', '')), 2)), ''),
        coalesce(array(select distinct x from unnest(regexp_split_to_array(lower(coalesce(p_client->>'email', '')), '[;,\s]+')) x where x like '%@%'), '{}'),
        nullif(btrim(coalesce(p_client->>'inscricaoEstadual', '')), ''),
        nullif(btrim(coalesce(p_client->>'enderecoEntrega', '')), ''))
      returning * into v_row;
    exception when unique_violation then
      insert into public.clientes (razao_social, nome_fantasia, representante_id)
      values (v_name, coalesce(v_fant, v_name), v_rep)
      returning * into v_row;
    end;
  end if;
  return p_client || jsonb_build_object('clienteId', v_row.id::text, 'codigoCliente', v_row.codigo);
end $$;
revoke all on function public.resolve_cliente_for_request(jsonb) from public, anon;
grant execute on function public.resolve_cliente_for_request(jsonb) to authenticated;

-- 3. Matriz de Contatos por Função ----------------------------------------------
create table if not exists public.cliente_contatos (
  id            uuid primary key default gen_random_uuid(),
  -- Chave da marca: nome fantasia sem acentos, espaços simples, caixa alta
  -- (mesma regra de clientBrandKey em src/lib/s1/client-mapping.ts).
  marca         text not null check (btrim(marca) <> '' and marca = upper(marca)),
  cliente_id    uuid references public.clientes (id) on delete set null,
  nome          text not null check (btrim(nome) <> ''),
  funcao        text not null default 'comercial_compras'
                check (funcao in ('comercial_compras', 'marketing_agencia', 'financeiro')),
  email         text,
  telefone      text,
  principal     boolean not null default false,
  observacoes   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on column public.cliente_contatos.funcao is
  'comercial_compras: recebe propostas e fecha pedidos; marketing_agencia: recebe o link do '
  'Portal de Aprovação de Arte; financeiro: recebe boletos e cobrança.';
create index if not exists cliente_contatos_marca on public.cliente_contatos (marca);
create index if not exists cliente_contatos_cliente on public.cliente_contatos (cliente_id);

drop trigger if exists cliente_contatos_updated_at on public.cliente_contatos;
create trigger cliente_contatos_updated_at before update on public.cliente_contatos
  for each row execute function public.atualizar_updated_at();

alter table public.cliente_contatos enable row level security;
drop policy if exists "cliente_contatos: lê quem tem Comercial" on public.cliente_contatos;
drop policy if exists "cliente_contatos: cria quem tem Comercial" on public.cliente_contatos;
drop policy if exists "cliente_contatos: altera quem tem Comercial" on public.cliente_contatos;
drop policy if exists "cliente_contatos: exclui quem tem Comercial" on public.cliente_contatos;
create policy "cliente_contatos: lê quem tem Comercial" on public.cliente_contatos
  for select to authenticated using (public.pode_acessar_modulo('comercial'));
create policy "cliente_contatos: cria quem tem Comercial" on public.cliente_contatos
  for insert to authenticated with check (public.pode_acessar_modulo('comercial'));
create policy "cliente_contatos: altera quem tem Comercial" on public.cliente_contatos
  for update to authenticated using (public.pode_acessar_modulo('comercial'))
  with check (public.pode_acessar_modulo('comercial'));
create policy "cliente_contatos: exclui quem tem Comercial" on public.cliente_contatos
  for delete to authenticated using (public.pode_acessar_modulo('comercial'));
grant select, insert, update, delete on public.cliente_contatos to authenticated;

-- 4. Motivo de perda da S.O.D. --------------------------------------------------
alter table public.requests add column if not exists motivo_perda text;
comment on column public.requests.motivo_perda is
  'Por que a S.O.D. foi cancelada ou ficou sem retorno (Gerenciamento de Contas, D-028).';
