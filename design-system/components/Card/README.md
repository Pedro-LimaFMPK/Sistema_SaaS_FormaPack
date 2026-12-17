# Card

Contêiner de conteúdo agrupado: indicadores (KPI), resumo de O.S., blocos de formulário.

## Partes
- `fp-card`: fundo `card`, borda `border`, `radius-md`, padding `space-4`. Sombra só quando flutua (`shadow-md`).
- `fp-kpi`: número grande (estilo `display`, números tabulares) com `fp-rotulo` acima e `fp-kpi-delta` abaixo.
- `fp-card-head`: título à esquerda, status ou ação à direita.

## O que você fornece
Rótulo, valor e contexto (comparação com ontem, meta); ou título + conteúdo.

## Regras
- Borda, não sombra, separa cartões da página.
- Sem faixa colorida na lateral do cartão: o status vai no `StatusBadge`.
- Um KPI por cartão; o rótulo diz o que é e o período.
