# Relatório de qualidade dos cadastros — v2, 17/12/2026

Fonte: exports do S1 (`formapackorc`) de 17/12/2026 e planilha `CADASTRO_FORNECEDORES.xlsx`. Facas e ferramentais ficaram fora desta versão. Os detalhes de cada registro estão em `revisao/` e na planilha `Revisao_cadastros_Formapack.xlsx`.

## Resumo
| Cadastro | Registros | Na revisão | Principal problema |
|---|---|---|---|
| Clientes | 262 | 220 | 190 sem CNPJ/CPF válido, dos quais 83 parecem cadastros de teste |
| Fornecedores | 92 | 28 | 26 sem CNPJ válido |
| Insumos | 172 | 45 | 32 linhas sem nome do insumo |
| Substratos | 55 | 49 | 48 sem prazo de entrega |
| Acabamentos | 35 | 32 | 31 sem preço |
| Equipamentos | 29 | 29 | Custo/hora e tempo de acerto zerados em todos |

## Clientes
- **83 prováveis cadastros de teste:** lote importado em 02/10/2026, entre 19:51 e 19:52, com CNPJs que não passam na validação e nomes genéricos em sequência (Alpha Embalagens, Beta Gráfica e Editora…). Alguns nomes do lote parecem reais (Lusine, Maria Brigadeiro, Famiglia Nino), por isso nada foi apagado.
- **190 sem documento válido** no total: 102 com o campo vazio e 88 com valor inválido (os 83 acima + 5, como `11.111.111/1111-11`).
- **13 inscrições estaduais perdidas:** o Excel converteu o número em notação científica (`2,06888E+11`). Buscar de novo no Sintegra ou com o cliente.
- **10 possíveis duplicados** pelo nome (ex.: Aline Cafeteria CLI-0002 × CLI-0006; Di Cunto CLI-0189 × CLI-0251).
- **Empresa, representante e vendedor** separados do campo "negociante": 90 Formapack, 13 Cubo In Box, 15 com o representante Embalaê; 15 nomes de vendedor.
- **Condição de pagamento:** 77 de 95 viraram parcelas em dias; 18 ficaram só como texto.
- **Campo "faturamento" misturado** (CNPJ, regime tributário, transportadora, prazos): só "nota de venda" e "romaneio" foram interpretados; 19 valores para revisão.

## Fornecedores e insumos
- 87 fornecedores na aba principal (o cabeçalho da planilha diz 85) + 5 que só aparecem na aba de insumos.
- 26 sem CNPJ válido (21 da aba principal e os 5 da aba de insumos); 21 sem documentação cadastral.
- Possível duplicado: "Agabê" × "Agabê/ screen". Verificar também "Progresso Fitas" × "COMPLEMENTUM … / Progresso".
- Insumos: 32 linhas sem nome e 13 com grupo "Não encontrado". O significado da coluna "FRETE" (0, 100, Retirada) precisa ser confirmado.

## Substratos, acabamentos e equipamentos
- **Substratos:** 48 sem prazo de entrega; grafia "Couchê" em 3 itens e "Couché" nos demais (não renomeado, porque pedidos antigos guardam o nome); 2 Duplex sem categoria (preenchida como Papel).
- **Acabamentos:** só 4 com preço (as laminações BOPP); 2 sem código receberam um gerado.
- **Equipamentos:** custo/hora e tempo de acerto zerados em todos os 29; 3 guilhotinas sem produtividade. Sem esses valores o orçamento não calcula custo de máquina.

## Fora desta versão
- **Facas e ferramentais:** muitos conflitos (números repetidos com medidas diferentes, clientes sem vínculo, arquivos no servidor antigo `app.formapack.ind.br`). A equipe vai filtrar antes de entrarem.
- **Clientes e usuários do S2:** exportar para a mescla e para as permissões.
