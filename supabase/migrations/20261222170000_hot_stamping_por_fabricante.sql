-- D-030 (ajuste de 22/12/2026, Pedro): no Hot Stamping o material é um código do
-- fabricante (ex.: Crown XP77-260E, ouro). O grupo ganha um tipo por fabricante —
-- Crown, Kurz e MP do Brasil — e os códigos entram embaixo de cada um.
-- As "linhas" atuais (Linha Xp, Linha Sp, M816…) passam para o fabricante até a equipe
-- cadastrar os códigos. Teflon continua no grupo, fora dos fabricantes.
insert into public.grupos_insumo (nome, grupo_pai_id, ordem)
select v.nome, g.id, v.ordem
from (values ('Crown', 1), ('Kurz', 2), ('MP do Brasil', 3)) v(nome, ordem)
cross join public.grupos_insumo g where g.nome = 'Hot Stamping';

update public.insumos i set grupo_id = t.id
from public.grupos_insumo t
where t.nome = case
    when upper(i.nome) in ('LINHA XP', 'LINHA SP') then 'Crown'
    when upper(i.nome) in ('LINHA M816', 'LINHA MKC', 'LINHA WAP') then 'MP do Brasil'
    when i.nome = 'Hot Stamping — Diversos' then 'Kurz'
  end
  and i.grupo_id = (select id from public.grupos_insumo where nome = 'Hot Stamping');

update public.insumos set nome = 'Kurz — Diversos' where nome = 'Hot Stamping — Diversos';
