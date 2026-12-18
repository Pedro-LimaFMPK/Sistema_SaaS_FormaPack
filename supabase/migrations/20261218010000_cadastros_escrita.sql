-- =============================================================================
-- Cadastros mestres: escrita pelo sistema (porte da tela Cadastros do S1)
--
-- * No S1 qualquer usuário logado gravava tudo. Aqui grava quem tem o módulo
--   Cadastros liberado (admin sempre). Clientes também podem ser gravados pelo
--   Comercial, porque a S.O.D. cadastra e completa o cliente (S1: syncClientMaster).
-- * Clientes e fornecedores não são apagados: são arquivados (S1: "Arquivar").
--   Fornecedores usam a coluna `ativo` como arquivamento.
-- * Acabamentos podem ser excluídos (como no S1).
-- * Acabamentos criados pela tela não têm código legado (S1: id "novo:<grupo>:<nome>"),
--   então `codigo` e `grupo` voltam a aceitar vazio.
-- * Código do cliente (CLI-0001…) gerado pelo banco quando não informado
--   (S1: trigger assign_codigo_cliente).
-- =============================================================================

create or replace function public.pode_gravar_cadastros()
returns boolean language sql stable security definer set search_path = public
as $$ select public.pode_acessar_modulo('cadastros'); $$;

create or replace function public.pode_gravar_clientes()
returns boolean language sql stable security definer set search_path = public
as $$ select public.pode_acessar_modulo('cadastros') or public.pode_acessar_modulo('comercial'); $$;

revoke all on function public.pode_gravar_cadastros() from public, anon;
revoke all on function public.pode_gravar_clientes() from public, anon;
grant execute on function public.pode_gravar_cadastros() to authenticated;
grant execute on function public.pode_gravar_clientes() to authenticated;

-- Clientes: inserir e alterar (arquivar é alterar) -------------------------------
create policy "clientes: grava quem tem Cadastros ou Comercial" on public.clientes
  for insert to authenticated with check (public.pode_gravar_clientes());
create policy "clientes: altera quem tem Cadastros ou Comercial" on public.clientes
  for update to authenticated using (public.pode_gravar_clientes()) with check (public.pode_gravar_clientes());

-- Demais cadastros ------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['fornecedores','insumos','substratos','acabamentos','equipamentos'] loop
    execute format('create policy "%1$s: grava quem tem Cadastros" on public.%1$I for insert to authenticated with check (public.pode_gravar_cadastros())', t);
    execute format('create policy "%1$s: altera quem tem Cadastros" on public.%1$I for update to authenticated using (public.pode_gravar_cadastros()) with check (public.pode_gravar_cadastros())', t);
  end loop;
end $$;

create policy "acabamentos: exclui quem tem Cadastros" on public.acabamentos
  for delete to authenticated using (public.pode_gravar_cadastros());

-- Acabamentos novos sem código legado -----------------------------------------
alter table public.acabamentos alter column codigo drop not null;
alter table public.acabamentos alter column grupo drop not null;

-- Código do cliente -----------------------------------------------------------
create or replace function public.gerar_codigo_cliente()
returns trigger language plpgsql set search_path = public
as $$
declare proximo int;
begin
  if new.codigo is null or btrim(new.codigo) = '' then
    perform pg_advisory_xact_lock(hashtext('clientes.codigo'));
    select coalesce(max((regexp_match(codigo, '^CLI-(\d+)$'))[1]::int), 0) + 1
      into proximo from public.clientes;
    new.codigo := 'CLI-' || lpad(proximo::text, 4, '0');
  else
    new.codigo := upper(btrim(new.codigo));
  end if;
  return new;
end;
$$;
revoke all on function public.gerar_codigo_cliente() from public, anon, authenticated;

-- O NOT NULL de `codigo` é conferido depois dos gatilhos BEFORE, então continua valendo.
create trigger clientes_codigo before insert on public.clientes
  for each row execute function public.gerar_codigo_cliente();

-- updated_at ------------------------------------------------------------------
create trigger clientes_updated_at before update on public.clientes
  for each row execute function public.atualizar_updated_at();
create trigger fornecedores_updated_at before update on public.fornecedores
  for each row execute function public.atualizar_updated_at();
create trigger substratos_updated_at before update on public.substratos
  for each row execute function public.atualizar_updated_at();
