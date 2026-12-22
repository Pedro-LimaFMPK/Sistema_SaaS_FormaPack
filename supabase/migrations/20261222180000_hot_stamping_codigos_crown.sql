-- Hot stamping: bobina cadastrada pelo código e a cor (Pedro, 22/12/2026).
-- Crown: XP77-260E ouro, XP77-100E prata, XP77-000E preto. A "Linha Xp" genérica
-- sai das listas (fica inativa: uma solicitação de teste aponta para ela).
-- Os códigos da MP do Brasil e da Kurz entram quando a equipe enviar a lista.
with crown as (select id from public.grupos_insumo where nome = 'Crown'),
novos as (
  insert into public.insumos (nome, grupo_id, uso)
  select v.nome, (select id from crown), 'Bobina de hot stamping'
  from (values ('XP77-260E — Ouro'), ('XP77-100E — Prata'), ('XP77-000E — Preto')) v(nome)
  returning id
)
insert into public.insumo_fornecedores (insumo_id, fornecedor_id)
select n.id, f.id from novos n cross join public.fornecedores f where f.nome = 'Crown';

update public.insumos set ativo = false where nome = 'Linha Xp';
