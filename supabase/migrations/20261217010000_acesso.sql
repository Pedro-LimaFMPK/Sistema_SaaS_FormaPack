-- =============================================================================
-- Sistema Interno Formapack — modelo de acesso (etapa 3, 17/12/2026)
-- Base: modelo do S2 (controledevigencias): papéis + setores com módulos padrão
-- + módulos liberados por usuário. Nomes em português.
--
-- D-009 (permissões por perfil) ainda pendente: nesta etapa o administrador vê
-- tudo; os demais veem os módulos liberados no perfil ou, se não houver, os do
-- setor. As políticas finais por módulo entram quando a D-009 for decidida.
--
-- Segurança (CLAUDE.md):
--   * RLS em todas as tabelas.
--   * Novo usuário NÃO vira administrador automaticamente (no S2 o primeiro
--     cadastro virava). O primeiro admin é definido por `npm run criar-admin`.
--   * Funções security definer com search_path fixo e sem acesso para anon.
-- =============================================================================

-- Papéis ----------------------------------------------------------------------
create type public.papel_app as enum ('admin', 'gestor', 'usuario', 'operador');

-- Módulos do HUB (D-007) ------------------------------------------------------
create table public.modulos (
  slug   text primary key,
  nome   text not null unique,
  ordem  smallint not null
);

insert into public.modulos (slug, nome, ordem) values
  ('comercial',     'Comercial',                 1),
  ('compras',       'Compras',                   2),
  ('producao',      'Produção',                  3),
  ('estoque',       'Estoque',                   4),
  ('expedicao',     'Expedição',                 5),
  ('financeiro',    'Financeiro/Administrativo', 6),
  ('cadastros',     'Cadastros',                 7),
  ('configuracoes', 'Configurações',             8);

-- Setores de acesso (≠ setores_produtivos) ------------------------------------
create table public.setores_acesso (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null unique,
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  papel_base  public.papel_app not null default 'usuario',
  ativo       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.setor_modulos (
  setor_id     uuid not null references public.setores_acesso(id) on delete cascade,
  modulo_slug  text not null references public.modulos(slug) on delete cascade,
  primary key (setor_id, modulo_slug)
);

-- Perfis (um por usuário do Auth) ----------------------------------------------
create table public.perfis (
  id                 uuid primary key references auth.users(id) on delete cascade,
  nome               text,
  email              text,
  setor_id           uuid references public.setores_acesso(id) on delete set null,
  -- nulo = herda os módulos do setor; lista = substitui os do setor
  modulos_liberados  text[],
  ativo              boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index perfis_setor on public.perfis (setor_id);

create table public.usuario_papeis (
  user_id  uuid not null references auth.users(id) on delete cascade,
  papel    public.papel_app not null,
  primary key (user_id, papel)
);

-- Auditoria -------------------------------------------------------------------
create table public.auditoria (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users(id) on delete set null,
  acao       text not null,
  entidade   text,
  detalhes   jsonb not null default '{}',
  criado_em  timestamptz not null default now()
);
create index auditoria_criado_em on public.auditoria (criado_em desc);

-- Funções ---------------------------------------------------------------------
create or replace function public.tem_papel(_papel public.papel_app)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.usuario_papeis
    where user_id = auth.uid() and papel = _papel
  );
$$;

create or replace function public.eh_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.tem_papel('admin');
$$;

-- Módulos que o usuário logado pode abrir.
create or replace function public.meus_modulos()
returns setof text
language sql stable security definer set search_path = public
as $$
  select m.slug
  from public.modulos m
  where public.eh_admin()
     or exists (
       select 1 from public.perfis p
       where p.id = auth.uid() and p.ativo
         and (
           (p.modulos_liberados is not null and m.slug = any (p.modulos_liberados))
           or (p.modulos_liberados is null and exists (
                 select 1 from public.setor_modulos sm
                 join public.setores_acesso s on s.id = sm.setor_id and s.ativo
                 where sm.setor_id = p.setor_id and sm.modulo_slug = m.slug))
         )
     )
  order by m.ordem;
$$;

create or replace function public.pode_acessar_modulo(_modulo text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.meus_modulos() s where s = _modulo);
$$;

-- Resumo do acesso para o app (uma chamada só).
create or replace function public.meu_acesso()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'nome',    p.nome,
    'email',   p.email,
    'ativo',   coalesce(p.ativo, false),
    'setor',   s.nome,
    'papeis',  coalesce((select jsonb_agg(up.papel order by up.papel)
                         from public.usuario_papeis up where up.user_id = auth.uid()), '[]'::jsonb),
    'modulos', coalesce((select jsonb_agg(mm) from public.meus_modulos() mm), '[]'::jsonb)
  )
  from (select auth.uid() as uid) u
  left join public.perfis p on p.id = u.uid
  left join public.setores_acesso s on s.id = p.setor_id;
$$;

-- Registro de auditoria: sempre com o usuário logado, nunca informado pelo cliente.
create or replace function public.registrar_auditoria(_acao text, _entidade text default null, _detalhes jsonb default '{}')
returns void
language sql security definer set search_path = public
as $$
  insert into public.auditoria (user_id, acao, entidade, detalhes)
  values (auth.uid(), _acao, _entidade, coalesce(_detalhes, '{}'::jsonb));
$$;

-- Novo usuário do Auth → perfil, papel "usuario". Nunca admin automático.
create or replace function public.novo_usuario()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.perfis (id, nome, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', new.raw_user_meta_data->>'full_name', new.email), new.email)
  on conflict (id) do nothing;
  insert into public.usuario_papeis (user_id, papel) values (new.id, 'usuario')
  on conflict do nothing;
  return new;
end;
$$;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.novo_usuario();

create or replace function public.atualizar_updated_at()
returns trigger
language plpgsql set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger perfis_updated_at before update on public.perfis
  for each row execute function public.atualizar_updated_at();
create trigger setores_acesso_updated_at before update on public.setores_acesso
  for each row execute function public.atualizar_updated_at();

-- Permissões de execução ------------------------------------------------------
revoke all on function public.tem_papel(public.papel_app) from public, anon;
revoke all on function public.eh_admin() from public, anon;
revoke all on function public.meus_modulos() from public, anon;
revoke all on function public.pode_acessar_modulo(text) from public, anon;
revoke all on function public.meu_acesso() from public, anon;
revoke all on function public.registrar_auditoria(text, text, jsonb) from public, anon;
revoke all on function public.novo_usuario() from public, anon, authenticated;
revoke all on function public.atualizar_updated_at() from public, anon, authenticated;

grant execute on function public.tem_papel(public.papel_app) to authenticated;
grant execute on function public.eh_admin() to authenticated;
grant execute on function public.meus_modulos() to authenticated;
grant execute on function public.pode_acessar_modulo(text) to authenticated;
grant execute on function public.meu_acesso() to authenticated;
grant execute on function public.registrar_auditoria(text, text, jsonb) to authenticated;

-- RLS -------------------------------------------------------------------------
alter table public.modulos         enable row level security;
alter table public.setores_acesso  enable row level security;
alter table public.setor_modulos   enable row level security;
alter table public.perfis          enable row level security;
alter table public.usuario_papeis  enable row level security;
alter table public.auditoria       enable row level security;

create policy "modulos: leitura logada" on public.modulos
  for select to authenticated using (true);

create policy "setores_acesso: leitura logada" on public.setores_acesso
  for select to authenticated using (true);
create policy "setores_acesso: admin altera" on public.setores_acesso
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

create policy "setor_modulos: leitura logada" on public.setor_modulos
  for select to authenticated using (true);
create policy "setor_modulos: admin altera" on public.setor_modulos
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

create policy "perfis: o próprio ou admin leem" on public.perfis
  for select to authenticated using (id = auth.uid() or public.eh_admin());
create policy "perfis: admin altera" on public.perfis
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

create policy "usuario_papeis: o próprio ou admin leem" on public.usuario_papeis
  for select to authenticated using (user_id = auth.uid() or public.eh_admin());
create policy "usuario_papeis: admin altera" on public.usuario_papeis
  for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- Auditoria: só admin lê; ninguém grava direto (só por registrar_auditoria).
create policy "auditoria: admin lê" on public.auditoria
  for select to authenticated using (public.eh_admin());
