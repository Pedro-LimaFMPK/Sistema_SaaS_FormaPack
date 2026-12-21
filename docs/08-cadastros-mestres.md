# Cadastros mestres — dados tratados (v2)

> Gerado em 17/12/2026 pelo Claude, a pedido do Júlio César, a partir dos exports do S1 (clientes, substratos, acabamentos, equipamentos) e da planilha CADASTRO_FORNECEDORES.xlsx.
> Pacote: `Formapack_cadastros_mestres_v2.zip` (schema.sql, seed.sql, CSVs limpos, revisão e scripts). Vai para o repositório do sistema novo (`supabase/` e `docs/dados/`), conforme a D-003.

## O que tem no pacote
| Tabela | Registros | Observação |
|---|---|---|
| categorias_produto | 6 | caixa-rigida, cartucho, sacola, food-box, bercos-acessorios, outros |
| setores_produtivos | 14 | 12 do mapa + Fresa e Montagem de Caixa Rígida; Verniz faz parte de Impressão Silk |
| clientes | 262 | IDs do S1 mantidos; CNPJ/CPF validados; empresa (Formapack / Cubo In Box), representante (Embalaê) e vendedor separados. Desde a D-028 vendedor/representante viram `representante_id` → `representantes` (migração 20261222000000) |
| fornecedores | 92 | Só da planilha (o Lovable não tinha esse cadastro); IDs novos fixos |
| insumos | 172 | Por fornecedor, com prazo, condição de pagamento e validade |
| substratos | 55 | IDs do S1; gramatura e espessura extraídas do nome |
| acabamentos | 35 | IDs do S1 |
| equipamentos | 29 | IDs do S1; ligados ao setor produtivo |

**Fora desta versão:** facas e demais ferramentais (muitos conflitos; a equipe vai filtrar antes). A v1 tinha um primeiro tratamento das facas, que fica como referência.

Validado: o schema e a carga rodam sem erro num Postgres 16 limpo.

## Regras adotadas
- IDs do S1 mantidos (pedidos e orçamentos antigos apontam para eles).
- Nada foi apagado: suspeitas vão para a revisão.
- Nomes de substratos não foram renomeados (pedidos antigos guardam o nome).
- Valores originais mantidos em colunas `*_original` quando houve interpretação.
- RLS ligado em todas as tabelas, com leitura provisória para usuários logados até a D-009.

## Pendências
Ver `09-pendencias.md` (lista única, com responsáveis).
