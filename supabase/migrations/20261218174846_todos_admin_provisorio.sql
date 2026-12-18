-- D-024 (provisório): todos os usuários são administradores até a D-009.
-- Já aplicada no projeto da nuvem em 18/12/2026 (versão 20261218174846); arquivo
-- recriado a partir de supabase_migrations.schema_migrations para o repositório
-- ficar igual ao banco.
insert into public.usuario_papeis (user_id, papel)
select id, 'admin' from auth.users
on conflict do nothing;

create or replace function public.novo_usuario()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.perfis (id, nome, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', new.raw_user_meta_data->>'full_name', new.email), new.email)
  on conflict (id) do nothing;
  -- D-024 provisório: todos administradores até a D-009.
  insert into public.usuario_papeis (user_id, papel) values (new.id, 'usuario'), (new.id, 'admin')
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function public.novo_usuario() from public, anon, authenticated;

insert into public.auditoria (user_id, acao, entidade, detalhes)
values (null, 'todos_admin_provisorio', 'usuario_papeis',
        '{"decisao":"D-024","motivo":"permissões por perfil pendentes (D-009)"}');
