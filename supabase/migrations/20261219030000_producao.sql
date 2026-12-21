-- =============================================================================
-- Produção (Frente C) — porte do S1: catálogo de facas (FormaFinder), F8
-- conjugada, Ordens de Produção do PCP (subelementos e anexos), aprovação de
-- arte pelo cliente e link público da F8 com token.
--
-- Mudanças em relação ao S1 (plano §4):
--   * Acesso: no S1 qualquer usuário logado lia e gravava tudo. Aqui:
--       - facas: lê quem tem Comercial ou Produção (vendedores usam o
--         FormaFinder); grava quem tem Produção.
--       - O.P. (subelementos/anexos): lê e exclui quem trabalha com S.O.D.
--         (Comercial ou Produção, pois excluir um pedido apaga as O.P.);
--         cria e altera quem tem Produção.
--       - aprovações de arte: quem trabalha com S.O.D.; o portal público do
--         cliente usa função de servidor que valida o token (service_role).
--   * F8 pública: no S1 bastava conhecer o ID da S.O.D. (fácil de adivinhar).
--     Agora o QR leva um token longo (tabela f8_links). O QR antigo por ID
--     continua funcionando (plano §4), resolvido só no servidor.
--   * Buckets `system-assets` (artes da F8) e `plantas-tecnicas` (plantas das
--     facas) PRIVADOS, com links assinados.
--   * Facas: estrutura criada vazia; a carga só entra quando a equipe liberar
--     os dados (D-011).
-- =============================================================================

-- Catálogo de facas (S1: tabela `facas` + buscar_facas_grupos) -----------------
create table public.facas (
  id                 uuid primary key default gen_random_uuid(),
  produto            text not null,
  referencia         text,
  numero             text,
  cliente            text,
  l                  numeric,
  a                  numeric,
  p                  numeric,
  ativo              text not null default 'Sim',
  pdf                text,
  categoria          text,
  tipo_componente    text,
  -- Conjunto: as peças compartilham o id (texto) da faca mestra.
  faca_mestra_id     text,
  verificacao_fisica boolean not null default false,
  total_poses        integer check (total_poses is null or total_poses > 0),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
comment on column public.facas.total_poses is 'Total real de posições da faca; não é o número de componentes.';
comment on column public.facas.pdf is 'Caminho da planta técnica no bucket privado plantas-tecnicas (ou URL antiga).';
create index facas_faca_mestra_id_idx on public.facas (faca_mestra_id);
create index facas_categoria_idx on public.facas (categoria);
create trigger facas_updated_at before update on public.facas
  for each row execute function public.atualizar_updated_at();

alter table public.facas enable row level security;
create policy "facas: lê quem tem Comercial ou Produção" on public.facas
  for select to authenticated using (public.pode_trabalhar_solicitacoes());
create policy "facas: cria quem tem Produção" on public.facas
  for insert to authenticated with check (public.pode_acessar_modulo('producao'));
create policy "facas: altera quem tem Produção" on public.facas
  for update to authenticated using (public.pode_acessar_modulo('producao'))
  with check (public.pode_acessar_modulo('producao'));
create policy "facas: exclui quem tem Produção" on public.facas
  for delete to authenticated using (public.pode_acessar_modulo('producao'));

create or replace function public.buscar_facas_grupos(
  p_l numeric default null, p_a numeric default null, p_p numeric default null,
  p_tol numeric default 5, p_categoria text default null, p_texto text default null,
  p_auditoria text default null, p_limit int default 12, p_offset int default 0
)
returns table (
  mestra_id text, produto text, categoria text, cliente text, numero text, referencia text,
  l numeric, a numeric, p numeric, componentes int, auditadas int, total_grupos bigint
)
language sql stable security invoker set search_path = public
as $$
  with filt as (
    select f.*, coalesce(f.faca_mestra_id, f.id::text) as k
    from public.facas f
    where (p_categoria is null or f.categoria = p_categoria)
      and (
        p_texto is null or p_texto = '' or
        f.produto ilike '%' || p_texto || '%' or
        coalesce(f.referencia, '') ilike '%' || p_texto || '%' or
        coalesce(f.numero, '') ilike '%' || p_texto || '%' or
        coalesce(f.cliente, '') ilike '%' || p_texto || '%'
      )
  ),
  matched as (
    select distinct k from filt
    where (p_l is null or abs(coalesce(filt.l, 0) - p_l) <= p_tol)
      and (p_a is null or abs(coalesce(filt.a, 0) - p_a) <= p_tol)
      and (p_p is null or abs(coalesce(filt.p, 0) - p_p) <= p_tol)
  ),
  grp as (
    select
      filt.k,
      (array_agg(filt.produto order by (coalesce(filt.l,0) * coalesce(filt.a,0)) desc))[1] as produto,
      (array_agg(filt.categoria order by (coalesce(filt.l,0) * coalesce(filt.a,0)) desc))[1] as categoria,
      (array_agg(filt.cliente order by (coalesce(filt.l,0) * coalesce(filt.a,0)) desc))[1] as cliente,
      (array_agg(filt.numero order by (coalesce(filt.l,0) * coalesce(filt.a,0)) desc))[1] as numero,
      (array_agg(filt.referencia order by (coalesce(filt.l,0) * coalesce(filt.a,0)) desc))[1] as referencia,
      max(filt.l) as l, max(filt.a) as a, max(filt.p) as p,
      count(*)::int as componentes,
      count(*) filter (where filt.verificacao_fisica)::int as auditadas
    from filt join matched m on m.k = filt.k
    group by filt.k
  )
  select grp.k as mestra_id, grp.produto, grp.categoria, grp.cliente, grp.numero, grp.referencia,
         grp.l, grp.a, grp.p, grp.componentes, grp.auditadas, count(*) over () as total_grupos
  from grp
  where (
    p_auditoria is null
    or (p_auditoria = 'auditadas' and grp.auditadas = grp.componentes)
    or (p_auditoria = 'pendentes' and grp.auditadas < grp.componentes)
  )
  order by grp.produto nulls last, grp.k
  limit p_limit offset p_offset;
$$;
revoke all on function public.buscar_facas_grupos(numeric, numeric, numeric, numeric, text, text, text, int, int) from public, anon;
grant execute on function public.buscar_facas_grupos(numeric, numeric, numeric, numeric, text, text, text, int, int) to authenticated;

-- Busca usada pelo FormaFinder (assistente de IA). SECURITY INVOKER: chamada com
-- a sessão do usuário, o RLS das facas vale (no S1 rodava com service_role).
create or replace function public.search_formafinder_tools(
  p_l numeric default null, p_a numeric default null, p_p numeric default null,
  p_tol numeric default 8, p_categoria text default null, p_texto text default null,
  p_limit integer default 6
)
returns table (
  mestra_id text, produto text, categoria text, cliente text, numero text, referencia text,
  l numeric, a numeric, p numeric, componentes integer, auditadas integer, total_grupos bigint
)
language sql stable security invoker set search_path = public
as $$
  select * from public.buscar_facas_grupos(
    p_l => p_l, p_a => p_a, p_p => p_p, p_tol => coalesce(p_tol, 8),
    p_categoria => p_categoria, p_texto => p_texto, p_auditoria => null,
    p_limit => least(coalesce(p_limit, 6), 12), p_offset => 0
  );
$$;
revoke all on function public.search_formafinder_tools(numeric, numeric, numeric, numeric, text, text, integer) from public, anon;
grant execute on function public.search_formafinder_tools(numeric, numeric, numeric, numeric, text, text, integer) to authenticated;

-- F8 conjugada (S1: 0012_f8_conjugada) ------------------------------------------
-- A tabela `requests` já tem as colunas; aqui entram a chave estrangeira da faca
-- e a validação das poses, que dependiam do catálogo de facas.
alter table public.requests
  add constraint requests_faca_conjugada_fk foreign key (faca_conjugada_id)
  references public.facas (id) on delete restrict;

create or replace function public.validate_f8_conjugada()
returns trigger language plpgsql set search_path = public as $$
declare total integer; distributed numeric; item jsonb;
begin
  if new.is_conjugada then
    select total_poses into total from public.facas where id = new.faca_conjugada_id;
    if total is null or total <= 0 then
      raise exception 'Cadastre o total de poses da faca antes de criar a conjugação.';
    end if;
    if new.titulo_conjugacao is null or btrim(new.titulo_conjugacao) = ''
       or jsonb_typeof(new.itens_conjugados) <> 'array' or jsonb_array_length(new.itens_conjugados) < 2 then
      raise exception 'Informe o título e pelo menos dois produtos.';
    end if;
    distributed := 0;
    for item in select value from jsonb_array_elements(new.itens_conjugados) loop
      if coalesce(btrim(item->>'produto_nome'), '') = '' or jsonb_typeof(item->'poses') <> 'number' then
        raise exception 'Produto e poses inválidos.';
      end if;
      if (item->>'poses')::numeric <= 0 or (item->>'poses')::numeric <> trunc((item->>'poses')::numeric) then
        raise exception 'As poses devem ser inteiras e positivas.';
      end if;
      distributed := distributed + (item->>'poses')::numeric;
    end loop;
    if distributed <> total then
      raise exception 'A soma das poses deve ser igual ao total da faca (%).', total;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.validate_f8_conjugada() from public, anon, authenticated;
create trigger validate_f8_conjugada
  before insert or update of is_conjugada, titulo_conjugacao, itens_conjugados, faca_conjugada_id
  on public.requests for each row execute function public.validate_f8_conjugada();

-- Ordens de Produção do PCP (S1: 0005 op_subelementos, 0006 op_anexos) ----------
create table public.op_subelementos (
  id               uuid primary key default gen_random_uuid(),
  op_id            text not null,
  request_id       text references public.requests (id) on delete cascade,
  ordem            integer not null default 0,
  nome             text not null,
  tipo             text not null default 'checklist'
                   check (tipo in ('materia_prima','ferramental','tinta','acabamento','checklist')),
  status           text not null default 'PENDENTE'
                   check (status in ('PENDENTE','ESTOQUE','SOLICITADO','CONFERIDO')),
  data_solicitacao date,
  data_prevista    date,
  data_chegada     date,
  conferencia      boolean not null default false,
  conferido_por    text,
  observacao       text,
  numero_os        text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index op_subelementos_op_idx on public.op_subelementos (op_id, ordem);
create index op_subelementos_request_idx on public.op_subelementos (request_id);
create trigger op_subelementos_updated_at before update on public.op_subelementos
  for each row execute function public.atualizar_updated_at();

create table public.op_anexos (
  id         uuid primary key default gen_random_uuid(),
  op_id      text not null,
  request_id text not null references public.requests (id) on delete cascade,
  nome       text not null,
  path       text not null,
  mime       text,
  size       bigint,
  created_at timestamptz not null default now()
);
create index op_anexos_op_id_idx on public.op_anexos (op_id);
create index op_anexos_request_idx on public.op_anexos (request_id);

alter table public.op_subelementos enable row level security;
alter table public.op_anexos enable row level security;
create policy "op_subelementos: lê quem trabalha com S.O.D." on public.op_subelementos
  for select to authenticated using (public.pode_trabalhar_solicitacoes());
create policy "op_subelementos: cria quem tem Produção" on public.op_subelementos
  for insert to authenticated with check (public.pode_acessar_modulo('producao'));
create policy "op_subelementos: altera quem tem Produção" on public.op_subelementos
  for update to authenticated using (public.pode_acessar_modulo('producao'))
  with check (public.pode_acessar_modulo('producao'));
create policy "op_subelementos: exclui quem trabalha com S.O.D." on public.op_subelementos
  for delete to authenticated using (public.pode_trabalhar_solicitacoes());
create policy "op_anexos: lê quem trabalha com S.O.D." on public.op_anexos
  for select to authenticated using (public.pode_trabalhar_solicitacoes());
create policy "op_anexos: cria quem tem Produção" on public.op_anexos
  for insert to authenticated with check (public.pode_acessar_modulo('producao'));
create policy "op_anexos: exclui quem trabalha com S.O.D." on public.op_anexos
  for delete to authenticated using (public.pode_trabalhar_solicitacoes());

-- Aprovação de arte pelo cliente (S1: 0016_aprovacoes_arte) ---------------------
create table public.aprovacoes_arte (
  id               uuid primary key default gen_random_uuid(),
  token            text not null unique check (token ~ '^[a-zA-Z0-9]{24,64}$'),
  request_id       text not null references public.requests (id) on delete cascade,
  form_key         text not null,
  revisao          text,
  produto          text,
  status           text not null default 'pendente' check (status in ('pendente','aprovado','reprovado')),
  validador_nome   text,
  validador_cargo  text,
  validador_email  text,
  validado_em      timestamptz,
  justificativa    text,
  ip_ou_user_agent text,
  -- 'portal' = decisão do cliente pelo link público; 'interna' = registrada na
  -- visão do cliente da ficha F8 (no S1 esses botões não gravavam: plano §5).
  origem           text not null default 'portal' check (origem in ('portal', 'interna')),
  criado_por       uuid default auth.uid(),
  created_at       timestamptz not null default now()
);
create index aprovacoes_arte_request_idx on public.aprovacoes_arte (request_id);

create table public.aprovacoes_comentarios (
  id           uuid primary key default gen_random_uuid(),
  aprovacao_id uuid not null references public.aprovacoes_arte (id) on delete cascade,
  pagina_face  text not null check (pagina_face in ('frente','verso','mascara_acabamento')),
  pos_x        numeric check (pos_x is null or (pos_x between 0 and 100)),
  pos_y        numeric check (pos_y is null or (pos_y between 0 and 100)),
  comentario   text not null,
  autor_nome   text,
  created_at   timestamptz not null default now()
);
create index aprovacoes_comentarios_aprov_idx on public.aprovacoes_comentarios (aprovacao_id);

alter table public.aprovacoes_arte enable row level security;
alter table public.aprovacoes_comentarios enable row level security;
create policy "aprovacoes_arte: lê quem trabalha com S.O.D." on public.aprovacoes_arte
  for select to authenticated using (public.pode_trabalhar_solicitacoes());
create policy "aprovacoes_arte: cria quem trabalha com S.O.D." on public.aprovacoes_arte
  for insert to authenticated with check (public.pode_trabalhar_solicitacoes());
create policy "aprovacoes_comentarios: lê quem trabalha com S.O.D." on public.aprovacoes_comentarios
  for select to authenticated using (public.pode_trabalhar_solicitacoes());
-- Decisões e comentários do cliente entram pela função de servidor do portal
-- (service_role), depois de validar o token; não há escrita direta.

-- Link público da F8 para o chão de fábrica (QR Code) ---------------------------
create table public.f8_links (
  request_id text primary key references public.requests (id) on delete cascade,
  token      text not null unique check (token ~ '^[a-zA-Z0-9]{32,64}$'),
  criado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.f8_links enable row level security;
create policy "f8_links: lê quem trabalha com S.O.D." on public.f8_links
  for select to authenticated using (public.pode_trabalhar_solicitacoes());
create policy "f8_links: cria quem trabalha com S.O.D." on public.f8_links
  for insert to authenticated with check (public.pode_trabalhar_solicitacoes());

-- Tempo real (S1: status da aprovação na ficha e no dashboard) -----------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.aprovacoes_arte;
  end if;
end $$;

-- Buckets privados: artes da F8 e plantas técnicas das facas ---------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public)
    values ('system-assets', 'system-assets', false), ('plantas-tecnicas', 'plantas-tecnicas', false)
    on conflict (id) do update set public = false;

    if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                   and policyname = 'system-assets: lê quem trabalha com S.O.D.') then
      create policy "system-assets: lê quem trabalha com S.O.D." on storage.objects
        for select to authenticated using (bucket_id = 'system-assets' and public.pode_trabalhar_solicitacoes());
      create policy "system-assets: envia quem trabalha com S.O.D." on storage.objects
        for insert to authenticated with check (bucket_id = 'system-assets' and public.pode_trabalhar_solicitacoes());
      create policy "system-assets: altera quem trabalha com S.O.D." on storage.objects
        for update to authenticated using (bucket_id = 'system-assets' and public.pode_trabalhar_solicitacoes())
        with check (bucket_id = 'system-assets' and public.pode_trabalhar_solicitacoes());
      create policy "system-assets: apaga quem trabalha com S.O.D." on storage.objects
        for delete to authenticated using (bucket_id = 'system-assets' and public.pode_trabalhar_solicitacoes());
    end if;

    create policy "plantas-tecnicas: lê quem tem Comercial ou Produção" on storage.objects
      for select to authenticated using (bucket_id = 'plantas-tecnicas' and public.pode_trabalhar_solicitacoes());
    create policy "plantas-tecnicas: envia quem tem Produção" on storage.objects
      for insert to authenticated with check (bucket_id = 'plantas-tecnicas' and public.pode_acessar_modulo('producao'));
    create policy "plantas-tecnicas: altera quem tem Produção" on storage.objects
      for update to authenticated using (bucket_id = 'plantas-tecnicas' and public.pode_acessar_modulo('producao'))
      with check (bucket_id = 'plantas-tecnicas' and public.pode_acessar_modulo('producao'));
    create policy "plantas-tecnicas: apaga quem tem Produção" on storage.objects
      for delete to authenticated using (bucket_id = 'plantas-tecnicas' and public.pode_acessar_modulo('producao'));
  end if;
end $$;
