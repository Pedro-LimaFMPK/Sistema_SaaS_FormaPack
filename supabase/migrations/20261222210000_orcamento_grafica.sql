-- =============================================================================
-- Novo sistema de orçamentos da gráfica (D-035)
--
-- O cálculo é o do sistema de orçamentos da gráfica (porte do CUSTO.EXE, versão
-- web de dez/2026), com todos os preços e parâmetros editáveis em
-- Cadastros › Orçamentos:
-- * orcamento_parametros: mão de obra, máquinas e constantes do cálculo
--   (codigo_legado = código "*NN" do sistema antigo).
--   ATENÇÃO: o repositório é público, então os PREÇOS (R$) entram aqui zerados.
--   Os valores reais foram carregados direto no banco em 22/12/2026 e são
--   mantidos pela tela Cadastros › Orçamentos (com auditoria).
-- * orcamento_faixas: velocidade (folhas/hora) por máquina e etapa, por faixa de
--   folhas impressas. A KBA imprime a 10.000 fl/h em qualquer tiragem.
-- * orcamento_materiais: tintas (R$/kg), vernizes (R$/m² e mínimo por folha),
--   plásticos (R$/m²) e embalagens (R$/unidade). O papel vem de `substratos`.
-- * orcamento_configuracao: mark-up padrão (encargos com nome e %, lucro,
--   despesa financeira e prazos). Encargos são uma lista para trocar PIS/COFINS
--   por IBS/CBS sem mudar o sistema.
-- * orcamentos: ganha número sequencial e situação (rascunho, enviado, aprovado,
--   perdido) com motivo da perda.
-- Leitura: quem trabalha com S.O.D. ou Cadastros. Gravação: quem tem Cadastros.
-- Toda alteração de preço vai para a auditoria.
-- =============================================================================

-- Auditoria genérica das tabelas de preço do orçamento --------------------------
create or replace function public.auditar_cadastro_orcamento()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and to_jsonb(new) - 'updated_at' - 'atualizado_por' = to_jsonb(old) - 'updated_at' - 'atualizado_por' then
    return new;
  end if;
  insert into public.auditoria (user_id, acao, entidade, detalhes)
  values (
    auth.uid(),
    case tg_op when 'INSERT' then 'CRIOU' when 'UPDATE' then 'EDITOU' else 'EXCLUIU' end,
    tg_table_name,
    jsonb_build_object('antes', case when tg_op <> 'INSERT' then to_jsonb(old) end,
                       'depois', case when tg_op <> 'DELETE' then to_jsonb(new) end)
  );
  return coalesce(new, old);
end $$;
revoke all on function public.auditar_cadastro_orcamento() from public, anon;

create or replace function public.pode_ler_precos_orcamento()
returns boolean language sql stable security definer set search_path = public
as $$ select public.pode_trabalhar_solicitacoes() or public.pode_gravar_cadastros(); $$;
revoke all on function public.pode_ler_precos_orcamento() from public, anon;
grant execute on function public.pode_ler_precos_orcamento() to authenticated;

-- 1. Parâmetros ---------------------------------------------------------------
create table if not exists public.orcamento_parametros (
  codigo          text primary key check (codigo ~ '^[A-Z0-9_]+$'),
  codigo_legado   text,
  grupo           text not null,
  nome            text not null check (btrim(nome) <> ''),
  unidade         text not null,
  valor           numeric(14,4) not null default 0 check (valor >= 0),
  ordem           integer not null default 0,
  ajuda           text,
  updated_at      timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references auth.users(id) on delete set null
);
comment on table public.orcamento_parametros is
  'Preços de mão de obra, máquinas e constantes do cálculo do orçamento (D-035). Editáveis em Cadastros › Orçamentos.';

insert into public.orcamento_parametros (codigo, codigo_legado, grupo, nome, unidade, valor, ordem, ajuda) values
  ('KBA_HORA', '*02', 'Impressão — KBA Rapida 105', 'Hora de impressão', 'R$/hora', 0, 1, null),
  ('KBA_ACERTO', '*16', 'Impressão — KBA Rapida 105', 'Acerto por passada', 'R$/passada', 0, 2, null),
  ('KBA_CHAPA', '*01', 'Impressão — KBA Rapida 105', 'Chapa (copiagem)', 'R$/chapa', 0, 3, 'Uma chapa por cor.'),
  ('KBA_CORES_PASSADA', null, 'Impressão — KBA Rapida 105', 'Cores por passada', 'cores', 4, 4, 'Baterias de cor da máquina. 5 cores = 2 passadas.'),
  ('BIC_HORA', '*02B', 'Impressão — Bicolor', 'Hora de impressão', 'R$/hora', 0, 5, null),
  ('BIC_ACERTO', '*16B', 'Impressão — Bicolor', 'Acerto por passada', 'R$/passada', 0, 6, null),
  ('BIC_CHAPA', '*01B', 'Impressão — Bicolor', 'Chapa (copiagem)', 'R$/chapa', 0, 7, null),
  ('BIC_CORES_PASSADA', null, 'Impressão — Bicolor', 'Cores por passada', 'cores', 2, 8, null),
  ('BIC_VIDA_CHAPA', null, 'Impressão — Bicolor', 'Vida útil da chapa', 'folhas', 30000, 9, 'Acima disso entra um novo jogo de chapas.'),
  ('TINTA_RENDIMENTO', null, 'Impressão — geral', 'Rendimento da tinta', 'm²/kg', 450, 10, 'Área impressa por kg de tinta a 100% de cobertura.'),
  ('CONTATO', '*21', 'Pré-impressão', 'Contato', 'R$/cm²', 0, 11, null),
  ('CV_HORA', '*06', 'Corte e vinco', 'Hora de corte e vinco', 'R$/hora', 0, 12, null),
  ('CV_ACERTO', '*17', 'Corte e vinco', 'Acerto', 'R$/serviço', 0, 13, null),
  ('REL_HORA', '*07', 'Relevo', 'Hora de relevo', 'R$/hora', 0, 14, null),
  ('REL_ACERTO', '*18', 'Relevo', 'Acerto', 'R$/serviço', 0, 15, null),
  ('HOT_HORA', '*14', 'Hot stamping', 'Hora de hot stamping', 'R$/hora', 0, 16, null),
  ('HOT_ACERTO', '*19', 'Hot stamping', 'Acerto', 'R$/serviço', 0, 17, null),
  ('HOT_MP_NACIONAL', '*13', 'Hot stamping', 'Fita nacional', 'R$/m', 0, 18, null),
  ('HOT_MP_IMPORTADA', '*15', 'Hot stamping', 'Fita importada', 'R$/m', 0, 19, null),
  ('HOT_DIVISOR', null, 'Hot stamping', 'Divisor da fita', 'cm²', 6000, 20, 'Fita = quantidade × área do hot (cm²) ÷ este divisor.'),
  ('GOFRAGEM', '*GF', 'Acabamento', 'Gofragem', 'R$/mil folhas', 0, 21, null),
  ('GUILHOTINA', '*05', 'Acabamento', 'Corte na guilhotina', 'R$/unidade', 0, 22, null),
  ('COLAGEM_MANUAL', '*08', 'Acabamento', 'Colagem manual', 'R$/unidade', 0, 23, 'No sistema antigo o código *08 se chamava "Colagem automática especial". Confirmar o valor.'),
  ('COLAGEM_AUTOMATICA', '*08A', 'Acabamento', 'Colagem automática', 'R$/unidade', 0, 24, null),
  ('DOBRAGEM', '*09', 'Acabamento', 'Dobragem', 'R$/unidade', 0, 25, null),
  ('CARRETO', '*12', 'Entrega', 'Carreto', 'R$/orçamento', 0, 26, 'Valor fixo por orçamento.')
on conflict (codigo) do nothing;

-- 2. Faixas de velocidade -----------------------------------------------------
create table if not exists public.orcamento_faixas (
  id              uuid primary key default gen_random_uuid(),
  maquina         text not null check (maquina in ('kba', 'bicolor')),
  etapa           text not null check (etapa in ('impressao', 'hot', 'corte_vinco', 'relevo')),
  ate_folhas      integer check (ate_folhas is null or ate_folhas > 0),
  folhas_hora     integer not null check (folhas_hora > 0),
  updated_at      timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references auth.users(id) on delete set null
);
comment on table public.orcamento_faixas is
  'Folhas por hora por máquina e etapa, por faixa de folhas impressas (até "ate_folhas"; vazio = acima da última faixa). D-035.';
create unique index if not exists orcamento_faixas_unica
  on public.orcamento_faixas (maquina, etapa, coalesce(ate_folhas, 2147483647));

insert into public.orcamento_faixas (maquina, etapa, ate_folhas, folhas_hora)
select * from (values
  ('kba', 'impressao', null, 10000),
  ('kba', 'hot', 3000, 1000),
  ('kba', 'hot', 6000, 1200),
  ('kba', 'hot', 10000, 1250),
  ('kba', 'hot', 20000, 1350),
  ('kba', 'hot', null, 1420),
  ('kba', 'corte_vinco', 3000, 800),
  ('kba', 'corte_vinco', 6000, 900),
  ('kba', 'corte_vinco', 10000, 930),
  ('kba', 'corte_vinco', 20000, 1000),
  ('kba', 'corte_vinco', null, 1080),
  ('kba', 'relevo', 3000, 750),
  ('kba', 'relevo', 6000, 850),
  ('kba', 'relevo', 10000, 870),
  ('kba', 'relevo', 20000, 930),
  ('kba', 'relevo', null, 1000),
  ('bicolor', 'impressao', 5000, 6000),
  ('bicolor', 'impressao', 10000, 7000),
  ('bicolor', 'impressao', 30000, 7500),
  ('bicolor', 'impressao', null, 8000),
  ('bicolor', 'hot', 5000, 1000),
  ('bicolor', 'hot', 10000, 1200),
  ('bicolor', 'hot', 30000, 1250),
  ('bicolor', 'hot', null, 1420),
  ('bicolor', 'corte_vinco', 5000, 800),
  ('bicolor', 'corte_vinco', 10000, 900),
  ('bicolor', 'corte_vinco', 30000, 930),
  ('bicolor', 'corte_vinco', null, 1080),
  ('bicolor', 'relevo', 5000, 750),
  ('bicolor', 'relevo', 10000, 850),
  ('bicolor', 'relevo', 30000, 870),
  ('bicolor', 'relevo', null, 1000)
) v(maquina, etapa, ate_folhas, folhas_hora)
where not exists (select 1 from public.orcamento_faixas);

-- 3. Materiais (tintas, vernizes, plásticos, embalagens) ----------------------
create table if not exists public.orcamento_materiais (
  id              uuid primary key default gen_random_uuid(),
  tipo            text not null check (tipo in ('tinta', 'verniz', 'plastico', 'embalagem')),
  codigo          text not null check (btrim(codigo) <> ''),
  nome            text not null check (btrim(nome) <> ''),
  unidade         text not null,
  preco           numeric(14,6) not null default 0 check (preco >= 0),
  preco_minimo    numeric(14,6) not null default 0 check (preco_minimo >= 0),
  ativo           boolean not null default true,
  updated_at      timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references auth.users(id) on delete set null,
  unique (tipo, codigo)
);
comment on table public.orcamento_materiais is
  'Tintas (R$/kg), vernizes (R$/m², mínimo R$/folha), plásticos (R$/m²) e embalagens (R$/un.) do orçamento. D-035.';

insert into public.orcamento_materiais (tipo, codigo, nome, unidade, preco, preco_minimo) values
  ('tinta', 'T01', 'Amarelo', 'kg', 0, 0),
  ('tinta', 'T02', 'Azul', 'kg', 0, 0),
  ('tinta', 'T03', 'Vermelho', 'kg', 0, 0),
  ('tinta', 'T04', 'Preto', 'kg', 0, 0),
  ('tinta', 'T05', 'Prata', 'kg', 0, 0),
  ('tinta', 'T06', 'Ouro', 'kg', 0, 0),
  ('tinta', 'T10', 'Tinta Uv Offset', 'kg', 0, 0),
  ('verniz', '01', 'VERNIZ BASE D AGUA', 'm²', 0, 0),
  ('verniz', '02', 'VERNIZ AGUA FUGICIDA', 'm²', 0, 0),
  ('verniz', '03', 'VERNIZ BLISTER', 'm²', 0, 0),
  ('verniz', '04', 'VERNIZ ALTO BRILHO', 'm²', 0, 0),
  ('verniz', '05', 'VERNIZ UV', 'm²', 0, 0),
  ('verniz', '06', 'VERNIZ PEROLADA CORMOS', 'm²', 0, 0),
  ('verniz', '07', 'VERNIZ UV COM GLITER', 'm²', 0, 0),
  ('verniz', '08', 'VERNIZ SOFHT TOUCH', 'm²', 0, 0),
  ('verniz', '09', 'VERNIZ BLISTER', 'm²', 0, 0),
  ('plastico', '01', 'BOPP ESPECIAL PROLAN PAPAEL', 'm²', 0, 0),
  ('plastico', '02', 'BOPP FOSCO', 'm²', 0, 0),
  ('plastico', '03', 'BOPP BRILHO', 'm²', 0, 0),
  ('plastico', '04', 'LAMINAÇÃO PRATA', 'm²', 0, 0),
  ('plastico', '05', 'BOPP ALIMENTACAO', 'm²', 0, 0),
  ('plastico', '06', 'BOPP SOFT TOUCH', 'm²', 0, 0),
  ('plastico', '07', 'BOPP FOSCO ANTI RISCO', 'm²', 0, 0),
  ('plastico', '08', 'BOPP GLITER', 'm²', 0, 0),
  ('plastico', '09', 'LAMINADO PRATA PARANA', 'm²', 0, 0),
  ('plastico', '10', 'LAM. CAQUINHO HOLOGRAFICO', 'm²', 0, 0),
  ('plastico', '11', 'LAMINADO PRATA UV PACK', 'm²', 0, 0),
  ('plastico', '12', 'PLASTIFICACAO PE', 'm²', 0, 0),
  ('embalagem', '*10', 'Empacotamento craft', 'un', 0, 0),
  ('embalagem', '*11', 'Embalagem (caixa de papelão ondulado)', 'un', 0, 0)
on conflict (tipo, codigo) do nothing;

-- 4. Configuração (mark-up padrão) --------------------------------------------
create table if not exists public.orcamento_configuracao (
  id              smallint primary key default 1 check (id = 1),
  markup          jsonb not null check (jsonb_typeof(markup) = 'object'),
  updated_at      timestamptz not null default now(),
  atualizado_por  uuid default auth.uid() references auth.users(id) on delete set null
);
comment on table public.orcamento_configuracao is
  'Mark-up padrão do orçamento novo: encargos [{nome, pct}], lucro_pct, desp_fin_30dd_pct, prazos_dias. D-035.';
insert into public.orcamento_configuracao (id, markup) values (1, jsonb_build_object(
  'encargos', jsonb_build_array(
    jsonb_build_object('nome', 'ICMS', 'pct', 18),
    jsonb_build_object('nome', 'IBS', 'pct', 0.1),
    jsonb_build_object('nome', 'CBS', 'pct', 10.4),
    jsonb_build_object('nome', 'Comissão', 'pct', 0)),
  'lucro_pct', 0,
  'desp_fin_30dd_pct', 2,
  'prazos_dias', jsonb_build_array(30)))
on conflict (id) do nothing;

-- Gatilhos e permissões das 4 tabelas ------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['orcamento_parametros', 'orcamento_faixas', 'orcamento_materiais', 'orcamento_configuracao'] loop
    execute format('drop trigger if exists %1$s_updated_at on public.%1$I', t);
    execute format('create trigger %1$s_updated_at before update on public.%1$I for each row execute function public.atualizar_updated_at()', t);
    execute format('drop trigger if exists %1$s_auditoria on public.%1$I', t);
    execute format('create trigger %1$s_auditoria after insert or update or delete on public.%1$I for each row execute function public.auditar_cadastro_orcamento()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "lê quem orça ou tem Cadastros" on public.%I', t);
    execute format('drop policy if exists "cria quem tem Cadastros" on public.%I', t);
    execute format('drop policy if exists "altera quem tem Cadastros" on public.%I', t);
    execute format('drop policy if exists "exclui quem tem Cadastros" on public.%I', t);
    execute format('create policy "lê quem orça ou tem Cadastros" on public.%I for select to authenticated using (public.pode_ler_precos_orcamento())', t);
    execute format('create policy "cria quem tem Cadastros" on public.%I for insert to authenticated with check (public.pode_gravar_cadastros())', t);
    execute format('create policy "altera quem tem Cadastros" on public.%I for update to authenticated using (public.pode_gravar_cadastros()) with check (public.pode_gravar_cadastros())', t);
    execute format('create policy "exclui quem tem Cadastros" on public.%I for delete to authenticated using (public.pode_gravar_cadastros())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
-- A configuração é uma linha só: não se cria nem se apaga pela tela.
drop policy if exists "cria quem tem Cadastros" on public.orcamento_configuracao;
drop policy if exists "exclui quem tem Cadastros" on public.orcamento_configuracao;
revoke insert, delete on public.orcamento_configuracao from authenticated;

-- 5. Orçamentos: número e situação --------------------------------------------
create sequence if not exists public.orcamento_numero_seq;
alter table public.orcamentos
  add column if not exists numero integer not null default nextval('public.orcamento_numero_seq'),
  add column if not exists situacao text not null default 'rascunho',
  add column if not exists motivo_perda text;
alter sequence public.orcamento_numero_seq owned by public.orcamentos.numero;
do $$ begin
  alter table public.orcamentos add constraint orcamentos_situacao_valida
    check (situacao in ('rascunho', 'enviado', 'aprovado', 'perdido'));
exception when duplicate_object then null; end $$;
create unique index if not exists orcamentos_numero_unico on public.orcamentos (numero);
comment on column public.orcamentos.numero is 'Número do orçamento, sequencial (D-035).';
comment on column public.orcamentos.situacao is 'rascunho → enviado → aprovado ou perdido (D-035).';
