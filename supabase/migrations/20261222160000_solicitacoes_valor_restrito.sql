-- D-032: o valor das compras é restrito. Só leem o valor: administrador, e quem é do
-- setor PCP, Compras ou Financeiro com cargo de coordenação para cima (papel gestor).
-- A coluna valor_total sai do SELECT da tabela para todos os usuários; quem pode lê
-- pela função valores_solicitacoes_compra(). Compras continua gravando o valor.
-- Atenção: coluna nova nesta tabela precisa entrar no GRANT de colunas abaixo.

create or replace function public.pode_ver_valores_compra()
returns boolean language sql stable security definer set search_path = public
as $$
  select public.eh_admin() or (
    public.tem_papel('gestor') and exists (
      select 1 from public.perfis p join public.setores_acesso s on s.id = p.setor_id
      where p.id = auth.uid() and s.slug in ('pcp', 'compras', 'financeiro')
    )
  );
$$;
revoke all on function public.pode_ver_valores_compra() from public, anon;
grant execute on function public.pode_ver_valores_compra() to authenticated;

-- Valores das solicitações que o usuário já enxerga; vazio para quem não pode.
create or replace function public.valores_solicitacoes_compra(ids uuid[])
returns table (id uuid, valor_total numeric)
language sql stable security definer set search_path = public
as $$
  select s.id, s.valor_total
  from public.solicitacoes_compra s
  where public.pode_ver_valores_compra()
    and s.id = any(ids)
    and (s.solicitante_id = auth.uid() or public.pode_ver_todas_solicitacoes());
$$;
revoke all on function public.valores_solicitacoes_compra(uuid[]) from public, anon;
grant execute on function public.valores_solicitacoes_compra(uuid[]) to authenticated;

create or replace function public.minhas_permissoes_compras()
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'gerir', public.pode_gerir_compras(),
    'ver_todas', public.pode_ver_todas_solicitacoes(),
    'ver_valores', public.pode_ver_valores_compra(),
    'usuario', auth.uid()
  );
$$;

-- Leitura por coluna: tudo menos valor_total
revoke select on public.solicitacoes_compra from anon, authenticated;
grant select (
  id, numero, tipo, insumo_id, descricao, quantidade, unidade, medida, tem_os, numero_os,
  prioridade, data_ideal, observacao, status, fornecedor_id, fornecedor_outro,
  motivo_cancelamento, solicitante_id, solicitante_nome, created_at, aprovado_em,
  aprovado_por, finalizado_em, cancelado_em, cancelado_por, updated_at
) on public.solicitacoes_compra to authenticated;
