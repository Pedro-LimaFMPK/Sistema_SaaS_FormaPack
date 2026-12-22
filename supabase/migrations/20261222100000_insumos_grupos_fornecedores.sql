-- D-030: insumos sem fornecedor no cadastro.
-- * grupos_insumo: grupos com um nível de tipo (Plastificação › BOPP › BOPP Fosco).
-- * insumos: um cadastro por material, sem medida e sem fornecedor no nome.
-- * insumo_fornecedores: quem fornece cada insumo, com código, prazo, pagamento, frete e ficha técnica.
-- Papéis (Papéis, Papéis Especiais, Cartão paraná, Papel camurça, Microondulado, papéis sem grupo
-- e papel calibrado) não são juntados nem renomeados: decisão pendente com Júlio e Compras.
-- Lista conferida por Pedro em docs/porte/insumos-reestruturacao.md.

-- Estrutura -----------------------------------------------------------------------
create table public.grupos_insumo (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null unique,
  grupo_pai_id  uuid references public.grupos_insumo(id),
  ordem         int not null default 0,
  created_at    timestamptz not null default now()
);

create table public.insumo_fornecedores (
  id                     uuid primary key default gen_random_uuid(),
  insumo_id              uuid not null references public.insumos(id) on delete cascade,
  fornecedor_id          uuid not null references public.fornecedores(id),
  codigo_fornecedor      text,
  prazo_entrega_dias     int check (prazo_entrega_dias >= 0),
  prazo_dias_uteis       boolean not null default false,
  condicao_pagamento     text check (condicao_pagamento in ('a_vista','faturado','a_vista_ou_faturado','a_prazo')),
  frete                  text,
  ficha_tecnica_arquivo  text,
  ativo                  boolean not null default true,
  created_at             timestamptz not null default now(),
  unique (insumo_id, fornecedor_id)
);
create index insumo_fornecedores_fornecedor on public.insumo_fornecedores (fornecedor_id);

alter table public.grupos_insumo enable row level security;
alter table public.insumo_fornecedores enable row level security;
do $$
declare t text;
begin
  foreach t in array array['grupos_insumo','insumo_fornecedores'] loop
    execute format('create policy "leitura autenticada (provisória)" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "%1$s: grava quem tem Cadastros" on public.%1$I for insert to authenticated with check (public.pode_gravar_cadastros())', t);
    execute format('create policy "%1$s: altera quem tem Cadastros" on public.%1$I for update to authenticated using (public.pode_gravar_cadastros()) with check (public.pode_gravar_cadastros())', t);
  end loop;
end $$;
create policy "insumo_fornecedores: exclui quem tem Cadastros" on public.insumo_fornecedores
  for delete to authenticated using (public.pode_gravar_cadastros());

-- Grupos ---------------------------------------------------------------------------
insert into public.grupos_insumo (nome, ordem) values
  ('Plastificação', 1), ('Tintas Offset', 2), ('Vernizes', 3), ('Químicos e Peças Offset', 4),
  ('Silk', 5), ('Colas', 6), ('Hot Stamping', 7), ('Alças e Fitas', 8), ('Acessórios', 9),
  ('Facas e Clichês', 10), ('Embalagem de Expedição', 11), ('Limpeza', 12), ('Serviços', 13),
  ('Papéis', 20), ('Papéis Especiais', 21), ('Cartão paraná', 22), ('Papel camurça', 23),
  ('Microondulado', 24);
insert into public.grupos_insumo (nome, grupo_pai_id, ordem)
select v.nome, g.id, v.ordem
from (values ('BOPP', 1), ('PEBD', 2), ('Poliéster', 3)) v(nome, ordem)
cross join public.grupos_insumo g where g.nome = 'Plastificação';

-- Uma ligação por cadastro atual ---------------------------------------------------
insert into public.insumo_fornecedores
  (insumo_id, fornecedor_id, codigo_fornecedor, prazo_entrega_dias, prazo_dias_uteis,
   condicao_pagamento, frete, ficha_tecnica_arquivo, ativo)
select id, fornecedor_id, codigo_fornecedor, prazo_entrega_dias, prazo_dias_uteis,
       condicao_pagamento, frete, ficha_tecnica_arquivo, ativo
from public.insumos;

-- Destino de cada cadastro ---------------------------------------------------------
alter table public.insumos
  add column grupo_id uuid references public.grupos_insumo(id),
  add column novo_nome text,
  add column novo_grupo text,
  add column juntar boolean not null default false;

-- Juntas pelo nome
update public.insumos i set novo_nome = m.novo, novo_grupo = m.g, juntar = true
from (values
  ('^BOPP BRILHO$',                       'BOPP Brilho',                 'BOPP'),
  ('^BOPP FOSCO( - (650|800) MM)?$',      'BOPP Fosco',                  'BOPP'),
  ('^BOPP FOSCO/ BRILHO$',                'BOPP Fosco',                  'BOPP'),
  ('^BOPP OURO$',                         'BOPP Ouro',                   'BOPP'),
  ('^BOPP PRATA$',                        'BOPP Prata',                  'BOPP'),
  ('^BOPP PRETO BRILHO$',                 'BOPP Preto Brilho',           'BOPP'),
  ('^BOPP PRETO FOSCO$',                  'BOPP Preto Fosco',            'BOPP'),
  ('^(BOPP )?ANTI[- ]RISCO$',             'BOPP Anti-risco',             'BOPP'),
  ('^(BOPP )?SOFT TOUCH$',                'BOPP Soft Touch',             'BOPP'),
  ('^BOPP HI TAC$',                       'BOPP Hi Tac',                 'BOPP'),
  ('^BOPP PET PRATA$',                    'BOPP PET Prata',              'BOPP'),
  ('^PEBD',                               'PEBD',                        'PEBD'),
  ('^ALCOOL ISOPROPILICO',                'Álcool Isopropílico',         'Químicos e Peças Offset'),
  ('^FILME STRETCH',                      'Filme Stretch',               'Embalagem de Expedição'),
  ('^CLICH',                              'Clichê',                      'Facas e Clichês'),
  ('^FACAS DE CORTE E VINCO$',            'Faca de Corte e Vinco',       'Facas e Clichês'),
  ('^CANALETA',                           'Canaleta para Corte e Vinco', 'Facas e Clichês'),
  ('^IM. NEODIMIO',                       'Ímã de Neodímio',             'Acessórios'),
  ('^PANO DE LIMPEZA',                    'Pano de Limpeza',             'Limpeza'),
  ('^FITAS DE GORGUR.O / CETIM$',         'Fita de Gorgurão',            'Alças e Fitas'),
  ('^SERVI.O DE LAMINA',               'Serviço Terceirizado',        'Serviços')
) m(pad, novo, g)
where i.nome ~* m.pad;  -- ~* ignora maiúsculas

-- Poliéster: muda só de grupo
update public.insumos set novo_nome = nome, novo_grupo = 'Poliéster'
where nome ~* '^(FILME DE )?POLI.STER';

-- Cadastros sem nome de insumo (fora papéis): nome pela descrição do fornecedor
update public.insumos i set novo_nome = m.novo, novo_grupo = m.g, juntar = m.j
from public.fornecedores f,
(values
  ('Bronzart',                                      'Clichê',                         'Facas e Clichês',  true),
  ('Suplema',                                       'Clichê',                         'Facas e Clichês',  true),
  ('Laser Facas',                                   'Faca de Corte e Vinco',          'Facas e Clichês',  true),
  ('Real laser',                                    'Faca de Corte e Vinco',          'Facas e Clichês',  true),
  ('Brazillaser',                                   'Faca de Corte e Vinco',          'Facas e Clichês',  true),
  ('Cinderela Fitas',                               'Fita de Cetim',                  'Alças e Fitas',    true),
  ('COMPLEMENTUM SOLUÇÕES TÊXTEIS LTDA/ Progresso', 'Fita de Cetim',                  'Alças e Fitas',    true),
  ('Cordon Textil/Najar',                           'Fita de Cetim',                  'Alças e Fitas',    true),
  ('Fenix Toalheiro',                               'Pano de Limpeza',                'Limpeza',          true),
  ('Superset',                                      'Álcool Isopropílico',            'Químicos e Peças Offset', true),
  ('Alphadruck',                                    'Alpha Cola 380',                 'Colas',            false),
  ('Genesis',                                       'Tinta UV Inisilk Branco',        'Silk',             false),
  ('Plascony',                                      'PP Fosco Liso 0,60 mm',          'Acessórios',       false),
  ('DERFLON COMERCIAL',                             'Teflon',                         'Hot Stamping',     false),
  ('Kurz',                                          'Hot Stamping — Diversos',        'Hot Stamping',     false),
  ('Braslimpo',                                     'Produtos de Limpeza — Diversos', 'Limpeza',          false),
  ('Nathuralgroup',                                 'Verniz — Diversos',              'Vernizes',         true),
  ('Actega',                                        'Verniz — Diversos',              'Vernizes',         true),
  ('Agabê',                                         'Tensionamento de Tela',          'Silk',             false)
) m(forn, novo, g, j)
where i.nome is null and f.id = i.fornecedor_id and f.nome = m.forn;

update public.insumos set novo_nome = 'Serviço Terceirizado', novo_grupo = 'Serviços', juntar = true
where nome is null and grupo = 'Serviço';

-- Demais: mantêm o nome e mudam de grupo
update public.insumos set novo_nome = nome, novo_grupo = case
    when grupo = 'Tinta Offset' then 'Tintas Offset'
    when grupo in ('Verniz kba','Verniz','Verniz Offset e Tintas') then 'Vernizes'
    when grupo in ('Produtos e peças kba','Químicos KBA',
                   'Produtos Químicos e Materiais de Limpeza Industrial KBA',
                   'Insumos Gráficos e Coleta de Resíduos','Blanqueta offset','Carvão')
      then 'Químicos e Peças Offset'
    when grupo in ('Produtos Químicos Silk','Tintas e Químicos Silk','Produtos silk','Verniz Silk',
                   'Tensionamento/Troca de tela Silk') then 'Silk'
    when grupo in ('Colas','Cola Animal','Cola Animal e Fita para Caixa Rígida',
                   'Cola Bastão e Technomelt') then 'Colas'
    when grupo in ('Hot Stamping','Teflon/manta térmica') then 'Hot Stamping'
    when grupo in ('Alças','Alças/Fitas','Fitas para Alças (Gorgurão e Cetim)') then 'Alças e Fitas'
    when grupo in ('Ilhoses','Chapinhas','Eva','Pet','Pp') then 'Acessórios'
    when grupo in ('Facas de corte e vinco','Clichês','Canaletas para corte e vinco',
                   'Facas de Corte e Vinco e Clichês') then 'Facas e Clichês'
    when grupo in ('Caixas de Embarque','Filme Stretch e Fita Gomada',
                   'Saco Plástico e Filme Stretch') then 'Embalagem de Expedição'
    when grupo in ('Pano','Produtos de limpeza') then 'Limpeza'
    when grupo = 'Serviço' then 'Serviços'
    when grupo is null and upper(nome) like 'ETIQUETA EXPEDI%' then 'Embalagem de Expedição'
    when grupo in ('Papéis','Papéis Especiais','Cartão paraná','Papel camurça','Microondulado') then grupo
    else null  -- papel calibrado e papéis sem grupo: sem mudança
  end
where novo_grupo is null;

-- Juntar: o primeiro cadastro fica, as ligações dos outros passam para ele ---------
create temporary table junta on commit drop as
select i.id, first_value(i.id) over (partition by i.novo_nome order by i.created_at, i.id) as fica
from public.insumos i where i.juntar;

insert into public.insumo_fornecedores
  (insumo_id, fornecedor_id, codigo_fornecedor, prazo_entrega_dias, prazo_dias_uteis,
   condicao_pagamento, frete, ficha_tecnica_arquivo, ativo)
select j.fica, l.fornecedor_id, l.codigo_fornecedor, l.prazo_entrega_dias, l.prazo_dias_uteis,
       l.condicao_pagamento, l.frete, l.ficha_tecnica_arquivo, l.ativo
from junta j join public.insumo_fornecedores l on l.insumo_id = j.id
where j.id <> j.fica
on conflict (insumo_id, fornecedor_id) do nothing;

delete from public.insumos i using junta j where i.id = j.id and j.id <> j.fica;

-- Quem fornece "gorgurão / cetim" fornece também Fita de Cetim; Celimar fornece BOPP Brilho
insert into public.insumo_fornecedores (insumo_id, fornecedor_id)
select c.id, l.fornecedor_id
from public.insumo_fornecedores l
join public.insumos g on g.id = l.insumo_id and g.novo_nome = 'Fita de Gorgurão'
cross join public.insumos c where c.novo_nome = 'Fita de Cetim'
on conflict do nothing;

insert into public.insumo_fornecedores (insumo_id, fornecedor_id)
select b.id, f.id
from public.insumos b, public.fornecedores f
where b.novo_nome = 'BOPP Brilho' and f.nome = 'Celimar'
on conflict do nothing;

-- Aplicar nomes e grupos -----------------------------------------------------------
update public.insumos i set nome = i.novo_nome,
  grupo_id = (select g.id from public.grupos_insumo g where g.nome = i.novo_grupo);

alter table public.insumos
  drop column novo_nome, drop column novo_grupo, drop column juntar,
  drop column fornecedor_id, drop column grupo, drop column codigo_fornecedor,
  drop column prazo_entrega_dias, drop column prazo_dias_uteis, drop column condicao_pagamento,
  drop column frete, drop column ficha_tecnica_arquivo;
create index insumos_grupo on public.insumos (grupo_id);
