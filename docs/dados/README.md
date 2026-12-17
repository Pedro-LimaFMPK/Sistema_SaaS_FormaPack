# Cadastros mestres — pacote de dados v2 (17/12/2026)

Dados do sistema legado S1 (`formapackorc`) e da planilha de fornecedores, limpos e prontos para o sistema novo. Este pacote vai para o repositório do sistema, em `supabase/` e `docs/`, e é a base dos cadastros no Claude Code.

## Conteúdo

| Arquivo | Para que serve |
|---|---|
| `supabase/migrations/20261217000000_cadastros_mestres.sql` (no pacote: `schema.sql`) | Tabelas dos cadastros mestres (Postgres/Supabase), com chaves, restrições e RLS ligado |
| `supabase/seed.sql` | Carga dos dados limpos (INSERTs, numa transação). Rodar depois do `schema.sql` |
| `seeds/*.csv` | Os mesmos dados em CSV (UTF-8, vírgula), um por tabela |
| `revisao/*.csv` | Registros que precisam de conferência humana, com o motivo em `pendencias` |
| `Revisao_cadastros_Formapack.xlsx` | As revisões numa planilha, uma aba por cadastro, para a equipe |
| `RELATORIO_QUALIDADE.md` | O que foi encontrado e o que foi feito em cada cadastro |
| `scripts/` | Scripts que geram tudo a partir dos exports (reprodutível) |

Validado: `schema.sql` + `seed.sql` carregam sem erro num Postgres 16 limpo.

**Mudanças da v2 (decisões da equipe em 17/12):** facas e demais ferramentais saíram do pacote (dados em revisão); "Cubo In Box" é outro CNPJ da Formapack e Embalaê é representante, então `canal_venda` virou `empresa` + `representante`; o setor Verniz entrou em Impressão Silk; Fresa e Montagem de Caixa Rígida são setores com seção própria de apontamento em Produção; fornecedores vêm só da planilha (o Lovable não tinha esse cadastro).

## Como usar no Claude Code
1. Copiar `schema.sql` para uma migração (`supabase/migrations/<timestamp>_cadastros_mestres.sql`) e `seed.sql` para `supabase/seed.sql`.
2. Copiar este README e o relatório para `docs/dados/`.
3. Telas de cadastro devem ler e gravar nessas tabelas; o código do S1 que lê `clientes`, `substratos`, `acabamentos` e `equipamentos` continua funcionando com poucas mudanças de nome de coluna (tabela abaixo).
4. Quando a equipe preencher a revisão, gerar uma migração de dados com as correções (não editar o seed à mão).

## Regras gerais
- **IDs mantidos:** clientes, substratos, acabamentos e equipamentos usam o mesmo `id` do S1, porque pedidos e orçamentos antigos apontam para eles. Fornecedores e insumos ganharam IDs novos, fixos (uuid v5 a partir do nome), para o pacote ser reprodutível.
- **Nada foi apagado.** Suspeitas (cadastros de teste, duplicados) estão marcadas na revisão; a decisão é da equipe.
- **Nomes de substratos não foram renomeados** (ex.: "Couchê" × "Couché"), porque pedidos antigos guardam o nome.
- **Vazios padronizados:** `0`, `-`, `X`, `?` e afins viraram nulo. O valor original foi mantido em `*_original` quando há interpretação (negociante, faturamento).
- **Documentos:** CNPJ e CPF guardados só com dígitos e **validados pelo dígito verificador**. Inválidos ficam nulos e vão para a revisão com o valor informado.
- **Categorias de produto** viraram uma tabela (`categorias_produto`); `aplicacoes` usa os slugs dela.

## Dicionário de dados

### categorias_produto
`slug` (pk) · `nome` · `ordem`. Valores: caixa-rigida, cartucho, sacola, food-box, bercos-acessorios, outros.

### setores_produtivos
`slug` (pk) · `nome` · `ordem` · `origem`. 14 setores: os 12 do mapa de módulos + Fresa e Montagem de Caixa Rígida (seções próprias de apontamento, incluídas em 17/12). Verniz faz parte de Impressão Silk.

### clientes (262)
| Coluna | Origem / regra |
|---|---|
| `id`, `codigo` | Mantidos do S1 (`codigo_cliente` → `codigo`) |
| `razao_social`, `nome_fantasia` | Espaços limpos; fantasia vazia recebe a razão social |
| `tipo_documento`, `documento` | `cnpj` ou `cpf`, só dígitos, validados |
| `inscricao_estadual` | Nula quando o Excel a transformou em notação científica (ex.: `2,06888E+11`): o número original se perdeu |
| `emails` | Lista (`text[]`), separada de `;`, `,` e espaços; validada e sem repetidos |
| `empresa`, `representante`, `vendedor` | Separados do campo livre `negociante`. `empresa` = CNPJ da Formapack que atende (Formapack ou Cubo In Box); `representante` = parceiro (Embalaê, alimentícios). Ex.: "FORMA PACK (GIBA)" → Formapack + vendedor Giba. Original em `negociante_original` |
| `comissao_pct` | Percentual |
| `condicao_pagamento` / `condicao_pagamento_dias` | Texto original + parcelas em dias quando o texto é simples ("28/35/45" → {28,35,45}; "à vista" → {0}) |
| `tipo_faturamento` | `nota_venda` ou `romaneio`, interpretado do campo livre `faturamento` (original em `faturamento_original`) |
| `uf_faturamento`, `endereco_fiscal`, `endereco_entrega`, `cidade`, `uf`, `arquivado`, datas | Limpos, sem outra mudança |

### fornecedores (92) e insumos (172)
Vêm da planilha `CADASTRO_FORNECEDORES.xlsx` (abas "Fornecedores" e "Insumos por Fornecedor").
- `fornecedores`: `nome`, `tipo` (venda, servico, venda_e_servico, sem_nota), `regime_tributario`, documento validado, telefones formatados, e-mails comercial e financeiro em listas, `documento_cadastral_arquivo` (nome do arquivo citado na planilha), `grupo`, `insumos_descricao` (lista livre), `ativo`. 5 fornecedores só aparecem na aba de insumos: foram criados com o mínimo e estão na revisão.
- `insumos`: ligados ao fornecedor; `codigo_fornecedor` separado quando o item começa com código ("59032628 - TIRA…"); prazo em dias + se são dias úteis; `condicao_pagamento` (a_vista, faturado, a_vista_ou_faturado, a_prazo); `validade_meses`; `ficha_tecnica_arquivo`.
- Fonte única: a planilha (os sistemas Lovable não tinham cadastro de fornecedores em uso).

### substratos (55)
Mantidos do S1, mais `gramatura_g` e `espessura_mm` extraídas do nome, `aplicacoes` como slugs e `unidade_cobranca` padronizada (kg, folha). A coluna `unidade_medida` saiu (repetia a de cobrança).

### acabamentos (35)
Mantidos do S1; 2 sem `codigo` receberam um gerado (`lam-pe-fosco`, `lam-bopp-prata`); `aplicacoes` como slugs. Só 4 têm preço.

### equipamentos (29)
Mantidos do S1; `setor` (texto) → `setor_slug` (chave para `setores_produtivos`; Verniz → Impressão Silk, Caixa Rígida → Montagem de Caixa Rígida). `custo_hora` e `tempo_acerto_min` continuam 0 quando não informados (o motor de orçamento do S1 trata 0 como "não aplicar").

### facas e ferramentais
Fora desta versão: os dados de facas têm muitos conflitos e serão filtrados pela equipe antes de entrar.

## Equivalência com o S1 (para portar o código)
| Tabela | S1 | Novo |
|---|---|---|
| clientes | `codigo_cliente`, `cnpj`, `cnpj_normalizado`, `emails` (texto), `negociante`, `comissao`, `estado_faturamento`, `faturamento` | `codigo`, `documento` + `tipo_documento`, `emails` (lista), `empresa` + `representante` + `vendedor`, `comissao_pct`, `uf_faturamento`, `tipo_faturamento` |
| substratos | `unidade_medida` | removida (usar `unidade_cobranca`) |
| equipamentos | `setor` (texto) | `setor_slug` |
