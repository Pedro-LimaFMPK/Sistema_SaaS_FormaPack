-- D-031 (ajuste de 22/12/2026): fornecedor "Outros". Peças de Facilities muitas vezes
-- são compradas em lojas sem cadastro (ex.: Mercado Livre): Compras escolhe "Outros"
-- e digita onde comprou. Vale a mesma trava: informado ao passar para aguardando
-- pagamento e depois não muda.
alter table public.solicitacoes_compra add column fornecedor_outro text;

alter table public.solicitacoes_compra drop constraint fornecedor_na_compra;
alter table public.solicitacoes_compra add constraint fornecedor_na_compra check (
  status not in ('aguardando_pagamento','aguardando_chegada','finalizado')
  or fornecedor_id is not null
  or nullif(btrim(fornecedor_outro), '') is not null
);
alter table public.solicitacoes_compra add constraint fornecedor_um_so check (
  fornecedor_id is null or fornecedor_outro is null
);

create or replace function public.solicitacoes_compra_ao_abrir()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  new.solicitante_id := auth.uid();
  new.solicitante_nome := (select coalesce(p.nome, p.email) from public.perfis p where p.id = auth.uid());
  new.status := 'aguardando_aprovacao';
  new.fornecedor_id := null;
  new.fornecedor_outro := null;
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
  if (new.fornecedor_id, new.fornecedor_outro) is distinct from (old.fornecedor_id, old.fornecedor_outro) then
    if not gerir then
      raise exception 'Só Compras informa o fornecedor.' using errcode = '42501';
    end if;
    if not (old.status = 'em_andamento' and new.status = 'aguardando_pagamento') then
      raise exception 'O fornecedor é informado ao passar para aguardando pagamento e depois não muda.'
        using errcode = '42501';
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
