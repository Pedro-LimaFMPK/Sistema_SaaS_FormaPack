-- D-031: solicitações de compra (Compras › Substratos e Facilities).
-- Um produto por solicitação. Status em sequência:
--   aguardando_aprovacao → em_andamento → aguardando_pagamento → aguardando_chegada → finalizado
-- e "cancelado" a partir de qualquer status aberto.
-- Regras garantidas no banco (não só na tela):
-- * quem abriu vê as suas; gestor, administrador e Compras veem todas;
-- * quem abriu edita e cancela só enquanto aguarda aprovação;
-- * Compras (por ora o administrador; depois o setor "compras") muda o status, um passo por vez,
--   informa o fornecedor (obrigatório a partir de "aguardando pagamento") e pode cancelar;
-- * datas de abertura, aprovação (entrada em andamento), finalização e cancelamento são do banco.

-- Permissões --------------------------------------------------------------------------
create or replace function public.pode_gerir_compras()
returns boolean language sql stable security definer set search_path = public
as $$
  select public.eh_admin() or exists (
    select 1 from public.perfis p join public.setores_acesso s on s.id = p.setor_id
    where p.id = auth.uid() and s.slug = 'compras'
  );
$$;

create or replace function public.pode_ver_todas_solicitacoes()
returns boolean language sql stable security definer set search_path = public
as $$ select public.pode_gerir_compras() or public.tem_papel('gestor'); $$;

create or replace function public.minhas_permissoes_compras()
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'gerir', public.pode_gerir_compras(),
    'ver_todas', public.pode_ver_todas_solicitacoes(),
    'usuario', auth.uid()
  );
$$;

revoke all on function public.pode_gerir_compras() from public, anon;
revoke all on function public.pode_ver_todas_solicitacoes() from public, anon;
revoke all on function public.minhas_permissoes_compras() from public, anon;
grant execute on function public.pode_gerir_compras() to authenticated;
grant execute on function public.pode_ver_todas_solicitacoes() to authenticated;
grant execute on function public.minhas_permissoes_compras() to authenticated;

-- Tabela ------------------------------------------------------------------------------
create table public.solicitacoes_compra (
  id                   uuid primary key default gen_random_uuid(),
  numero               bigint generated always as identity unique,
  tipo                 text not null check (tipo in ('producao','facilities')),
  insumo_id            uuid references public.insumos(id),
  descricao            text,
  quantidade           numeric(14,3) not null check (quantidade > 0),
  unidade              text not null,
  medida               text,
  tem_os               boolean not null default false,
  numero_os            text,
  prioridade           text not null check (prioridade in ('baixa','media','alta','urgente')),
  data_ideal           date,
  observacao           text,
  status               text not null default 'aguardando_aprovacao' check (status in (
                         'aguardando_aprovacao','em_andamento','aguardando_pagamento',
                         'aguardando_chegada','finalizado','cancelado')),
  fornecedor_id        uuid references public.fornecedores(id),
  motivo_cancelamento  text,
  solicitante_id       uuid not null default auth.uid() references auth.users(id),
  solicitante_nome     text,
  created_at           timestamptz not null default now(),
  aprovado_em          timestamptz,
  aprovado_por         uuid references auth.users(id),
  finalizado_em        timestamptz,
  cancelado_em         timestamptz,
  cancelado_por        uuid references auth.users(id),
  updated_at           timestamptz not null default now(),
  constraint produto_informado check (
    (tipo = 'producao' and insumo_id is not null) or
    (tipo = 'facilities' and nullif(btrim(descricao), '') is not null)
  ),
  constraint os_informada check (not tem_os or nullif(btrim(numero_os), '') is not null),
  constraint fornecedor_na_compra check (
    status not in ('aguardando_pagamento','aguardando_chegada','finalizado') or fornecedor_id is not null
  )
);
create index solicitacoes_compra_solicitante on public.solicitacoes_compra (solicitante_id);
create index solicitacoes_compra_status on public.solicitacoes_compra (status);

-- Regras de abertura e de mudança -----------------------------------------------------
create or replace function public.solicitacoes_compra_ao_abrir()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  new.solicitante_id := auth.uid();
  new.solicitante_nome := (select coalesce(p.nome, p.email) from public.perfis p where p.id = auth.uid());
  new.status := 'aguardando_aprovacao';
  new.fornecedor_id := null;
  new.motivo_cancelamento := null;
  new.created_at := now();
  new.updated_at := now();
  new.aprovado_em := null; new.aprovado_por := null;
  new.finalizado_em := null;
  new.cancelado_em := null; new.cancelado_por := null;
  if new.tipo = 'producao' then new.descricao := null; else new.insumo_id := null; end if;
  if not new.tem_os then new.numero_os := null; end if;
  return new;
end $$;

create or replace function public.solicitacoes_compra_ao_alterar()
returns trigger language plpgsql set search_path = public
as $$
declare
  gerir   boolean := public.pode_gerir_compras();
  dono    boolean := old.solicitante_id = auth.uid();
  proximo text;
begin
  -- Campos que ninguém altera
  new.id := old.id; new.numero := old.numero; new.tipo := old.tipo;
  new.solicitante_id := old.solicitante_id; new.solicitante_nome := old.solicitante_nome;
  new.created_at := old.created_at;
  new.aprovado_em := old.aprovado_em; new.aprovado_por := old.aprovado_por;
  new.finalizado_em := old.finalizado_em;
  new.cancelado_em := old.cancelado_em; new.cancelado_por := old.cancelado_por;

  if old.status in ('finalizado','cancelado') then
    raise exception 'Solicitação encerrada não pode ser alterada.' using errcode = '42501';
  end if;

  -- Produto, quantidade e demais dados: só quem abriu, e só enquanto aguarda aprovação
  if (new.insumo_id, new.descricao, new.quantidade, new.unidade, new.medida, new.tem_os,
      new.numero_os, new.prioridade, new.data_ideal, new.observacao)
     is distinct from
     (old.insumo_id, old.descricao, old.quantidade, old.unidade, old.medida, old.tem_os,
      old.numero_os, old.prioridade, old.data_ideal, old.observacao) then
    if not (dono and old.status = 'aguardando_aprovacao') then
      raise exception 'Só quem abriu pode editar, e só enquanto aguarda aprovação.' using errcode = '42501';
    end if;
    if not new.tem_os then new.numero_os := null; end if;
  end if;

  -- Fornecedor: só Compras
  if new.fornecedor_id is distinct from old.fornecedor_id and not gerir then
    raise exception 'Só Compras informa o fornecedor.' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'cancelado' then
      if not (gerir or (dono and old.status = 'aguardando_aprovacao')) then
        raise exception 'Depois de aprovada, só Compras pode cancelar.' using errcode = '42501';
      end if;
      new.cancelado_em := now(); new.cancelado_por := auth.uid();
    else
      if not gerir then
        raise exception 'Só Compras muda o status.' using errcode = '42501';
      end if;
      proximo := case old.status
        when 'aguardando_aprovacao' then 'em_andamento'
        when 'em_andamento' then 'aguardando_pagamento'
        when 'aguardando_pagamento' then 'aguardando_chegada'
        when 'aguardando_chegada' then 'finalizado'
      end;
      if new.status <> proximo then
        raise exception 'Siga a ordem dos status: o próximo é %.', proximo using errcode = '23514';
      end if;
      if new.status = 'em_andamento' then new.aprovado_em := now(); new.aprovado_por := auth.uid(); end if;
      if new.status = 'finalizado' then new.finalizado_em := now(); end if;
    end if;
  elsif new.motivo_cancelamento is distinct from old.motivo_cancelamento then
    new.motivo_cancelamento := old.motivo_cancelamento;
  end if;

  new.updated_at := now();
  return new;
end $$;

create trigger solicitacoes_compra_abrir before insert on public.solicitacoes_compra
  for each row execute function public.solicitacoes_compra_ao_abrir();
create trigger solicitacoes_compra_alterar before update on public.solicitacoes_compra
  for each row execute function public.solicitacoes_compra_ao_alterar();

-- RLS ---------------------------------------------------------------------------------
alter table public.solicitacoes_compra enable row level security;

create policy "solicitacoes: vê as suas, ou todas (gestor, admin, Compras)"
  on public.solicitacoes_compra for select to authenticated
  using (solicitante_id = auth.uid() or public.pode_ver_todas_solicitacoes());

create policy "solicitacoes: qualquer usuário abre"
  on public.solicitacoes_compra for insert to authenticated
  with check (true);  -- o gatilho grava o solicitante como o usuário logado

create policy "solicitacoes: altera quem abriu ou Compras"
  on public.solicitacoes_compra for update to authenticated
  using (solicitante_id = auth.uid() or public.pode_gerir_compras())
  with check (solicitante_id = auth.uid() or public.pode_gerir_compras());
-- Sem exclusão: cancela-se.
