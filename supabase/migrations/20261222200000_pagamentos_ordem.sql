-- D-033: tela Pagamentos (Compras). Lista o que aguarda pagamento, na ordem definida
-- por PCP ou Compras (0 = paga primeiro; vários itens podem ter o mesmo número).
-- Acesso: PCP, Compras e Financeiro (e administrador). O valor continua restrito à
-- coordenação para cima desses setores (D-032).

alter table public.solicitacoes_compra
  add column ordem_pagamento int check (ordem_pagamento >= 0);

create or replace function public.pode_ver_pagamentos()
returns boolean language sql stable security definer set search_path = public
as $$
  select public.eh_admin() or exists (
    select 1 from public.perfis p join public.setores_acesso s on s.id = p.setor_id
    where p.id = auth.uid() and s.slug in ('pcp', 'compras', 'financeiro')
  );
$$;

create or replace function public.pode_priorizar_pagamentos()
returns boolean language sql stable security definer set search_path = public
as $$
  select public.eh_admin() or exists (
    select 1 from public.perfis p join public.setores_acesso s on s.id = p.setor_id
    where p.id = auth.uid() and s.slug in ('pcp', 'compras')
  );
$$;

revoke all on function public.pode_ver_pagamentos() from public, anon;
revoke all on function public.pode_priorizar_pagamentos() from public, anon;
grant execute on function public.pode_ver_pagamentos() to authenticated;
grant execute on function public.pode_priorizar_pagamentos() to authenticated;

create or replace function public.minhas_permissoes_compras()
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'gerir', public.pode_gerir_compras(),
    'ver_todas', public.pode_ver_todas_solicitacoes(),
    'ver_valores', public.pode_ver_valores_compra(),
    'ver_pagamentos', public.pode_ver_pagamentos(),
    'priorizar_pagamentos', public.pode_priorizar_pagamentos(),
    'usuario', auth.uid()
  );
$$;

-- Quem tem acesso a Pagamentos vê tudo que aguarda pagamento
create policy "solicitacoes: pagamentos (PCP, Compras, Financeiro)"
  on public.solicitacoes_compra for select to authenticated
  using (status = 'aguardando_pagamento' and public.pode_ver_pagamentos());

-- PCP e Compras alteram a ordem (o gatilho só deixa mudar a ordem)
create policy "solicitacoes: ordem de pagamento (PCP, Compras)"
  on public.solicitacoes_compra for update to authenticated
  using (status = 'aguardando_pagamento' and public.pode_priorizar_pagamentos())
  with check (public.pode_priorizar_pagamentos());

create or replace function public.valores_solicitacoes_compra(ids uuid[])
returns table (id uuid, valor_total numeric)
language sql stable security definer set search_path = public
as $$
  select s.id, s.valor_total
  from public.solicitacoes_compra s
  where public.pode_ver_valores_compra()
    and s.id = any(ids)
    and (s.solicitante_id = auth.uid() or public.pode_ver_todas_solicitacoes()
         or (s.status = 'aguardando_pagamento' and public.pode_ver_pagamentos()));
$$;

grant select (ordem_pagamento) on public.solicitacoes_compra to authenticated;

create or replace function public.solicitacoes_compra_ao_abrir()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  new.solicitante_id := auth.uid();
  new.solicitante_nome := (select coalesce(p.nome, p.email) from public.perfis p where p.id = auth.uid());
  new.status := 'aguardando_aprovacao';
  new.fornecedor_id := null;
  new.fornecedor_outro := null;
  new.valor_total := null;
  new.ordem_pagamento := null;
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
  new.id := old.id; new.numero := old.numero; new.tipo := old.tipo;
  new.solicitante_id := old.solicitante_id; new.solicitante_nome := old.solicitante_nome;
  new.created_at := old.created_at;
  new.aprovado_em := old.aprovado_em; new.aprovado_por := old.aprovado_por;
  new.finalizado_em := old.finalizado_em;
  new.cancelado_em := old.cancelado_em; new.cancelado_por := old.cancelado_por;

  if old.status in ('finalizado','cancelado') then
    raise exception 'Solicitação encerrada não pode ser alterada.' using errcode = '42501';
  end if;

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

  new.fornecedor_outro := nullif(btrim(new.fornecedor_outro), '');
  if (new.fornecedor_id, new.fornecedor_outro, new.valor_total)
     is distinct from (old.fornecedor_id, old.fornecedor_outro, old.valor_total) then
    if not gerir then
      raise exception 'Só Compras informa o fornecedor e o valor.' using errcode = '42501';
    end if;
    if not (old.status = 'em_andamento' and new.status = 'aguardando_pagamento') then
      raise exception 'Fornecedor e valor são informados ao passar para aguardando pagamento e depois não mudam.'
        using errcode = '42501';
    end if;
  end if;

  if new.ordem_pagamento is distinct from old.ordem_pagamento then
    if not public.pode_priorizar_pagamentos() then
      raise exception 'Só PCP ou Compras define a ordem de pagamento.' using errcode = '42501';
    end if;
    if old.status <> 'aguardando_pagamento' or new.status is distinct from old.status then
      raise exception 'A ordem de pagamento só muda enquanto aguarda pagamento.' using errcode = '42501';
    end if;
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
