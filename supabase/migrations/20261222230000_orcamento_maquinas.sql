-- =============================================================================
-- Máquinas no orçamento da gráfica (D-036)
--
-- O cadastro de máquinas é um só: `equipamentos` (Cadastros › Equipamentos). O
-- orçamento passa a usar dele a velocidade e o custo-hora de cada etapa
-- (impressão, corte e vinco, relevo, hot stamping) e mostra a coladeira.
-- * equipamentos: unidade da produtividade (folhas ou cartuchos), cores por
--   passada (impressoras offset), perdas na produção e no acerto, cada uma em
--   %, folhas ou cartuchos. Dados da "Relação de máquinas" (dez/2026); as
--   velocidades já cadastradas são mantidas (o cadastro é a referência).
--   O CUSTO-HORA não entra aqui: o repositório é público. É carregado direto no
--   banco e mantido pela tela.
-- * orcamento_faixas: a velocidade por tiragem passa a ser de cada máquina
--   (equipamento + etapa), e não mais "kba/bicolor". As faixas de hot, corte e
--   vinco e relevo da bicolor saem: eram iguais às da KBA e dependiam da
--   impressora, o que não faz sentido (ver MELHORIAS-PARA-MIGRACAO 2.1).
-- * orcamento_configuracao.maquinas_padrao: máquina sugerida para cada etapa.
-- * orcamento_parametros: saem os custos-hora e as cores por passada, que agora
--   são da máquina. Ficam os acertos e as chapas como valor inicial do orçamento.
-- =============================================================================

-- 1. Equipamentos ----------------------------------------------------------------
alter table public.equipamentos
  add column if not exists unidade_produtividade text not null default 'folhas',
  add column if not exists cores_por_passada int,
  add column if not exists perda_producao numeric(12,3),
  add column if not exists perda_producao_unidade text,
  add column if not exists perda_acerto numeric(12,3),
  add column if not exists perda_acerto_unidade text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.equipamentos drop constraint if exists equipamentos_unidade_produtividade_check;
alter table public.equipamentos add constraint equipamentos_unidade_produtividade_check
  check (unidade_produtividade in ('folhas', 'cartuchos'));
alter table public.equipamentos drop constraint if exists equipamentos_cores_por_passada_check;
alter table public.equipamentos add constraint equipamentos_cores_por_passada_check
  check (cores_por_passada is null or cores_por_passada > 0);
alter table public.equipamentos drop constraint if exists equipamentos_perda_producao_unidade_check;
alter table public.equipamentos add constraint equipamentos_perda_producao_unidade_check
  check (perda_producao_unidade is null or perda_producao_unidade in ('pct', 'folhas', 'cartuchos'));
alter table public.equipamentos drop constraint if exists equipamentos_perda_acerto_unidade_check;
alter table public.equipamentos add constraint equipamentos_perda_acerto_unidade_check
  check (perda_acerto_unidade is null or perda_acerto_unidade in ('pct', 'folhas', 'cartuchos'));

comment on column public.equipamentos.unidade_produtividade is 'O que produtividade_hora conta: folhas ou cartuchos (peças).';
comment on column public.equipamentos.cores_por_passada is 'Impressoras: cores por passada (KBA 4, bicolor 2).';
comment on column public.equipamentos.custo_hora is 'Custo da hora da máquina (sem operador). Usado no orçamento (D-036).';
comment on column public.equipamentos.perda_producao is 'Perda durante a produção, na unidade de perda_producao_unidade (pct = %).';
comment on column public.equipamentos.perda_acerto is 'Perda no acerto (perda inicial), na unidade de perda_acerto_unidade (pct = %).';

drop trigger if exists equipamentos_updated_at on public.equipamentos;
create trigger equipamentos_updated_at before update on public.equipamentos
  for each row execute function public.atualizar_updated_at();
drop trigger if exists equipamentos_auditoria on public.equipamentos;
create trigger equipamentos_auditoria after insert or update or delete on public.equipamentos
  for each row execute function public.auditar_cadastro_orcamento();

-- Dados da "Relação de máquinas": produtividade só onde está vazia, acerto onde
-- está zerado, perdas, unidade e cores por passada.
update public.equipamentos e set
  produtividade_hora = coalesce(e.produtividade_hora, v.prod),
  tempo_acerto_min = case when e.tempo_acerto_min = 0 then v.acerto else e.tempo_acerto_min end,
  unidade_produtividade = v.unidade,
  perda_producao = v.pp, perda_producao_unidade = v.ppu,
  perda_acerto = v.pa, perda_acerto_unidade = v.pau
from (values
  ('Serigrafia Manual 1 Combat',          600, 40, 'folhas',    1.0, 'pct',     15, 'folhas'),
  ('Serigrafia Manual 2 Combat',          600, 40, 'folhas',    1.5, 'pct',     15, 'folhas'),
  ('Serigrafia Automática GSZ 1020',     1400, 50, 'folhas',    1.2, 'pct',     25, 'folhas'),
  ('Laminadora Automática SAFA 800A',    1800, 40, 'folhas',    0.5, 'pct',     30, 'folhas'),
  ('Laminadora Manual',                   600, 50, 'folhas',   null, null,    null, null),
  ('Máquina de Verniz + Estufa',          800, 40, 'folhas',    2.0, 'pct',    2.0, 'pct'),
  ('OFF-SET Bicolor Sormz',              4000, 50, 'folhas',   15.0, 'pct',   15.0, 'pct'),
  ('OFF-SET KBA Rapida 105',            12000, 35, 'folhas',   10.0, 'pct',    7.0, 'pct'),
  ('Guilhotina 115 DX2',                 3500,  5, 'folhas',    0.5, 'pct',    0.5, 'pct'),
  ('Guilhotina HCE 82',                  2500,  5, 'folhas',    0.5, 'pct',    0.5, 'pct'),
  ('Guilhotina Rotativa PET',            2000, 30, 'folhas',   null, null,    null, null),
  ('Hot-Stamping Automático',            3000, 60, 'folhas',    2.5, 'pct',    1.5, 'pct'),
  ('Hot-Stamping Manual',                 600, 40, 'folhas',    3.5, 'pct',   null, null),
  ('Corte e Vinco Auto Metalix - 1',     3200, 40, 'folhas',    1.0, 'pct',    1.5, 'pct'),
  ('Corte e Vinco Semi-Auto - 2',        1500, 90, 'folhas',    3.0, 'pct',    3.0, 'pct'),
  ('Corte e Vinco Manual Feva - 3',       600, 60, 'folhas',   null, null,    null, null),
  ('Corte e Vinco Manual Chinesa - 4',    600, 60, 'folhas',   null, null,    null, null),
  ('Corte e Vinco Auto Wenhong - 5',     3200, 40, 'folhas',    1.0, 'pct',    1.5, 'pct'),
  ('Fresadora de Cartão Paraná HR 1000', 1500, 15, 'folhas',   10.0, 'pct',    2.0, 'pct'),
  ('Coladeira 1650W',                   14000, 50, 'cartuchos', 2.0, 'pct',    200, 'cartuchos'),
  ('Coladeira 2650W',                   14000, 50, 'cartuchos', 2.0, 'pct',    200, 'cartuchos'),
  ('Coladeira Bobst - 3',               19100, 50, 'cartuchos', 2.0, 'pct',    200, 'cartuchos'),
  ('Capa Dura QFM 460B',                  600, 60, 'cartuchos', 2.0, 'pct',    5.0, 'pct'),
  ('Capa Dura - 2 CM 540A',               600, 60, 'cartuchos', 2.0, 'pct',    5.0, 'pct'),
  ('Caixa Rígida Pistão - 1 HM 500Z',     400, 90, 'cartuchos', 15.0, 'pct',   5.0, 'pct'),
  ('Caixa Rígida Pistão - 2 HM 500Z',     400, 90, 'cartuchos', 15.0, 'pct',   5.0, 'pct'),
  ('Caixa Rígida Automática ZK 660A',     800, 240, 'cartuchos', 15.0, 'pct', 10.0, 'pct'),
  ('Acoplamento Base+Capa - 1 FB 650',    400, 180, 'cartuchos', 3.0, 'pct',   3.0, 'pct'),
  ('Acoplamento Base+Capa - 2 FB 1000',   400, 180, 'cartuchos', 3.0, 'pct',   3.0, 'pct')
) v(nome, prod, acerto, unidade, pp, ppu, pa, pau)
where e.nome = v.nome;

update public.equipamentos set cores_por_passada = 4 where nome = 'OFF-SET KBA Rapida 105';
update public.equipamentos set cores_por_passada = 2 where nome = 'OFF-SET Bicolor Sormz';

-- Máquinas da relação que ainda não estavam no cadastro.
insert into public.equipamentos
  (nome, setor_slug, fabricante, produtividade_hora, tempo_acerto_min, unidade_produtividade,
   perda_producao, perda_producao_unidade, perda_acerto, perda_acerto_unidade, observacoes)
select v.* from (values
  ('Solda - 1', 'acabamento', null::text, 350, 10, 'cartuchos', 3.0, 'pct', 3.0, 'pct', 'Solda por ultrassom de luvas em PET.'),
  ('Solda - 2', 'acabamento', null, 350, 10, 'cartuchos', 3.0, 'pct', 3.0, 'pct', 'Solda por ultrassom de luvas em PET.'),
  ('Aplicador de Ilhós', 'acabamento', null, 500, 5, 'cartuchos', 0.0, 'pct', 0.5, 'pct', 'Sacolas e itens com cordão.'),
  ('Acopladora de Fita Cantoneira - 1', 'acabamento', null, 220, 15, 'cartuchos', 0.7, 'pct', 2.0, 'pct', 'Caixas maiores levam duas fitas por canto: cai para 110 por hora.'),
  ('Acopladora de Fita Cantoneira - 2', 'acabamento', null, 220, 15, 'cartuchos', 0.7, 'pct', 2.0, 'pct', 'Caixas maiores levam duas fitas por canto: cai para 110 por hora.'),
  ('Acopladora de Fita Cantoneira - 3', 'acabamento', null, 220, 15, 'cartuchos', 0.7, 'pct', 2.0, 'pct', 'Caixas maiores levam duas fitas por canto: cai para 110 por hora.'),
  ('Aplicadora de Chapinhas', 'acabamento', null, 1000, 15, 'cartuchos', 1.0, 'pct', 1.0, 'pct', 'Aplica ímã para fechar tampas de caixa rígida.'),
  ('Montagem Manual', 'acabamento', null, null::int, 0, 'cartuchos', 3.0, 'pct', 4.0, 'pct', 'Trabalho personalizado: a produtividade depende da complexidade.')
) v(nome, setor_slug, fabricante, produtividade_hora, tempo_acerto_min, unidade_produtividade,
    perda_producao, perda_producao_unidade, perda_acerto, perda_acerto_unidade, observacoes)
where exists (select 1 from public.setores_produtivos s where s.slug = v.setor_slug)
on conflict (nome) do nothing;

-- 2. Faixas de velocidade por máquina ----------------------------------------------
alter table public.orcamento_faixas
  add column if not exists equipamento_id uuid references public.equipamentos(id) on delete cascade;

update public.orcamento_faixas f set equipamento_id = e.id
from public.equipamentos e
where f.equipamento_id is null and (
     (f.maquina = 'kba' and f.etapa = 'impressao' and e.nome = 'OFF-SET KBA Rapida 105')
  or (f.maquina = 'bicolor' and f.etapa = 'impressao' and e.nome = 'OFF-SET Bicolor Sormz')
  or (f.maquina = 'kba' and f.etapa = 'hot' and e.nome = 'Hot-Stamping Automático')
  or (f.maquina = 'kba' and f.etapa in ('corte_vinco', 'relevo') and e.nome = 'Corte e Vinco Auto Metalix - 1'));
delete from public.orcamento_faixas where equipamento_id is null;

drop index if exists public.orcamento_faixas_unica;
alter table public.orcamento_faixas drop column if exists maquina;
alter table public.orcamento_faixas alter column equipamento_id set not null;
create unique index if not exists orcamento_faixas_unica
  on public.orcamento_faixas (equipamento_id, etapa, coalesce(ate_folhas, 2147483647));
comment on table public.orcamento_faixas is
  'Velocidade (folhas/hora) de uma máquina numa etapa, por faixa de folhas impressas (ate_folhas null = acima da última). Sem faixa, vale a produtividade do equipamento. D-036.';

-- 3. Máquina sugerida de cada etapa ---------------------------------------------------
alter table public.orcamento_configuracao
  add column if not exists maquinas_padrao jsonb not null default '{}'::jsonb;
update public.orcamento_configuracao c set maquinas_padrao = coalesce((
  select jsonb_object_agg(v.etapa, e.id)
  from (values
    ('impressao', 'OFF-SET KBA Rapida 105'),
    ('corte_vinco', 'Corte e Vinco Auto Metalix - 1'),
    ('relevo', 'Corte e Vinco Auto Metalix - 1'),
    ('hot', 'Hot-Stamping Automático'),
    ('colagem', 'Coladeira 1650W')) v(etapa, nome)
  join public.equipamentos e on e.nome = v.nome), '{}'::jsonb)
where c.maquinas_padrao = '{}'::jsonb;
comment on column public.orcamento_configuracao.maquinas_padrao is
  'Máquina sugerida por etapa no orçamento: {impressao, corte_vinco, relevo, hot, colagem: id do equipamento}.';

-- 4. Parâmetros que passaram para a máquina --------------------------------------------
delete from public.orcamento_parametros
where codigo in ('KBA_HORA', 'BIC_HORA', 'CV_HORA', 'REL_HORA', 'HOT_HORA',
                 'KBA_CORES_PASSADA', 'BIC_CORES_PASSADA');
update public.orcamento_parametros set nome = 'Acerto da impressão na KBA (por passada)' where codigo = 'KBA_ACERTO';
update public.orcamento_parametros set nome = 'Acerto da impressão na bicolor (por passada)' where codigo = 'BIC_ACERTO';
