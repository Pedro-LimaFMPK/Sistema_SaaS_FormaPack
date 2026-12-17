-- =============================================================================
-- Sistema Interno Formapack — cadastros mestres (proposta v2, 17/12/2026)
-- Postgres / Supabase. Gerado a partir dos exports dos sistemas legados.
--
-- Princípios:
--   * IDs (uuid) dos sistemas legados são mantidos: pedidos e orçamentos antigos
--     apontam para eles.
--   * Nomes de colunas próximos dos legados quando o código existente depende deles.
--   * Listas pequenas e fixas (categorias, setores) viram tabelas com slug,
--     usadas como chave estrangeira em vez de texto livre.
--   * RLS habilitado em tudo; as políticas por perfil entram quando a D-009
--     (permissões) for definida. Até lá, só usuários autenticados leem.
-- =============================================================================

create extension if not exists pg_trgm;  -- busca por nome aproximado

-- Categorias de produto (embalagem) ------------------------------------------
create table public.categorias_produto (
  slug   text primary key,
  nome   text not null unique,
  ordem  smallint not null
);

-- Setores produtivos ----------------------------------------------------------
-- Fresa e Montagem de Caixa Rígida têm seção própria de apontamento; Verniz faz parte do Silk
create table public.setores_produtivos (
  slug   text primary key,
  nome   text not null unique,
  ordem  smallint not null,
  origem text not null
);

-- Clientes --------------------------------------------------------------------
create table public.clientes (
  id                       uuid primary key default gen_random_uuid(),
  codigo                   text not null unique,              -- CLI-0001
  razao_social             text not null,
  nome_fantasia            text not null,
  tipo_documento           text check (tipo_documento in ('cnpj','cpf')),
  documento                text unique,                       -- só dígitos, validado
  inscricao_estadual       text,
  emails                   text[] not null default '{}',
  empresa                  text check (empresa in ('Formapack','Cubo In Box')),  -- CNPJ da Formapack que atende
  representante            text,                              -- ex.: Embalaê (alimentícios)
  vendedor                 text,
  negociante_original      text,                              -- valor bruto do legado
  comissao_pct             numeric(5,2) not null default 0,
  condicao_pagamento       text,                              -- texto livre
  condicao_pagamento_dias  int[],                             -- parcelas em dias, quando simples
  tipo_faturamento         text check (tipo_faturamento in ('nota_venda','romaneio')),
  faturamento_original     text,
  uf_faturamento           char(2),
  endereco_fiscal          text,
  endereco_entrega         text,
  cidade                   text,
  uf                       char(2),
  arquivado                boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint documento_digitos check (documento ~ '^[0-9]{11}$|^[0-9]{14}$'),
  constraint documento_tipo check ((documento is null) = (tipo_documento is null))
);
create index clientes_nome_trgm on public.clientes using gin ((razao_social || ' ' || nome_fantasia) gin_trgm_ops);

-- Fornecedores ----------------------------------------------------------------
create table public.fornecedores (
  id                          uuid primary key default gen_random_uuid(),
  nome                        text not null,
  tipo                        text check (tipo in ('venda','servico','venda_e_servico','sem_nota')),
  regime_tributario           text check (regime_tributario in ('lucro_real','lucro_presumido','simples_nacional')),
  tipo_documento              text check (tipo_documento in ('cnpj','cpf')),
  documento                   text unique,
  telefone_comercial          text,
  telefone_financeiro         text,
  emails_comercial            text[] not null default '{}',
  emails_financeiro           text[] not null default '{}',
  documento_cadastral_arquivo text,                           -- nome do arquivo na planilha; migrar para Storage
  grupo                       text,
  insumos_descricao           text,                           -- lista livre da planilha
  ativo                       boolean not null default true,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

-- Insumos (por fornecedor) ----------------------------------------------------
create table public.insumos (
  id                     uuid primary key default gen_random_uuid(),
  fornecedor_id          uuid not null references public.fornecedores(id),
  grupo                  text,
  codigo_fornecedor      text,
  nome                   text,
  uso                    text,
  prazo_entrega_dias     int check (prazo_entrega_dias >= 0),
  prazo_dias_uteis       boolean not null default false,
  condicao_pagamento     text check (condicao_pagamento in ('a_vista','faturado','a_vista_ou_faturado','a_prazo')),
  frete                  text,
  ficha_tecnica_arquivo  text,
  validade_meses         int check (validade_meses > 0),
  ativo                  boolean not null default true,
  created_at             timestamptz not null default now()
);
create index insumos_fornecedor on public.insumos (fornecedor_id);

-- Substratos ------------------------------------------------------------------
create table public.substratos (
  id                  uuid primary key default gen_random_uuid(),
  nome                text not null unique,     -- pedidos do legado guardam o nome: não renomear sem migrar
  categoria           text,                     -- Papel, Papelão, Plástico, EVA
  gramatura_g         int,
  espessura_mm        numeric(6,2),
  valor_unitario      numeric(12,4),
  unidade_cobranca    text check (unidade_cobranca in ('kg','folha','m2','un')),
  prazo_entrega_dias  int,
  aplicacoes          text[] not null default '{}',   -- slugs de categorias_produto
  ativo               boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Acabamentos -----------------------------------------------------------------
create table public.acabamentos (
  id                  uuid primary key default gen_random_uuid(),
  codigo              text not null unique,
  nome                text not null,
  grupo               text not null,           -- Vernizes, Laminação, Relevos...
  aplicacoes          text[] not null default '{}',
  valor_unitario      numeric(12,4),
  unidade_cobranca    text check (unidade_cobranca in ('kg','folha','m2','un')),
  prazo_entrega_dias  int,
  ativo               boolean not null default true,
  created_at          timestamptz not null default now()
);

-- Equipamentos ----------------------------------------------------------------
create table public.equipamentos (
  id                  uuid primary key default gen_random_uuid(),
  nome                text not null unique,
  setor_slug          text not null references public.setores_produtivos(slug),
  fabricante          text,
  produtividade_hora  int,                     -- folhas (ou peças) por hora
  comp_min_mm int, comp_max_mm int,
  larg_min_mm int, larg_max_mm int,
  alt_min_mm  int, alt_max_mm  int,
  custo_hora          numeric(12,2) not null default 0,   -- 0 = ainda não informado
  tempo_acerto_min    int not null default 0,             -- 0 = ainda não informado
  ativo               boolean not null default true,
  observacoes         text,
  created_at          timestamptz not null default now()
);

-- Facas e demais ferramentais: fora da v2 (dados em revisão).

-- Observação: aplicacoes (text[]) guarda slugs de categorias_produto. A
-- consistência é conferida pelo script de validação do pacote; no sistema novo,
-- se a lista crescer, trocar por tabelas de ligação.

-- RLS: habilitado; políticas finais dependem da D-009 ---------------------------
do $$
declare t text;
begin
  foreach t in array array['categorias_produto','setores_produtivos','clientes','fornecedores',
                           'insumos','substratos','acabamentos','equipamentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "leitura autenticada (provisória)" on public.%I for select to authenticated using (true)', t);
  end loop;
end $$;
