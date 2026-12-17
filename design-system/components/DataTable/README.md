# DataTable

Tabela densa para listas de O.S., orçamentos, pedidos e cadastros.

## Partes
- Cabeçalho em `muted` com estilo `rotulo`; linhas de `linha-tabela` (44px) com divisor `border`.
- Hover em `muted`; linha selecionada com fundo `accent` (o texto continua `foreground`).
- `num`: alinha à direita com números tabulares. `fp-codigo`: número de O.S., SKU, lote, em `codigo` (mono).

## O que você fornece
Colunas (título curto, alinhamento), linhas, linha selecionada; ordenação e paginação vêm do componente de tabela do app (TanStack Table + shadcn).

## Regras
- Primeira coluna = identificador clicável (número da O.S.).
- Quantidades com separador de milhar brasileiro (5.000), moeda como "R$ 1.234,50", datas "11/12/2026".
- Status sempre com `StatusBadge`, nunca texto colorido solto.
- Raio zero na tabela: ela encosta nas bordas do cartão.
