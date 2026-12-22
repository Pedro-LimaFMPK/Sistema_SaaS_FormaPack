# Orçamento da gráfica (D-035)

Novo sistema de orçamentos do Comercial, em vigor a partir de 22/12/2026. O cálculo vem do **sistema de orçamentos da gráfica**: o CUSTO.EXE em FoxPro, que a gráfica usa há anos, passado para a web em dez/2026. Esse sistema continua no ar até ser desligado e ficou sendo a referência do resultado.

## Onde fica

| O quê | Onde |
|---|---|
| Lista de orçamentos e itens prontos para orçar | Comercial › Orçamentos (`/comercial/orcamentos`) |
| Orçamento de um item | `/comercial/orcamentos/<id da S.O.D.>?item=<itemId>`, também pelos botões "Gerar orçamento" e "Orçamento" da S.O.D. |
| Preços e parâmetros | Cadastros › Orçamentos (`/cadastros/orcamentos`) |
| Motor de cálculo | `src/lib/orcamento/motor.ts` (testes em `motor.test.ts`) |
| Preços do banco → motor | `src/lib/orcamento/precos.ts` |
| S.O.D. → orçamento | `src/lib/orcamento/sod.ts` |
| Gravação | `src/lib/orcamento/salvo.ts` (tabela `orcamentos`) |
| Telas | `src/telas/comercial/orcamentos-pedidos/TelaOrcamentos.tsx`, `TelaOrcamento.tsx` e `src/components/orcamento/` |
| Banco | migração `20261222210000_orcamento_grafica.sql` |

## Tabelas

- **`orcamento_parametros`**: preços de mão de obra, máquinas e constantes, um por código (`KBA_HORA`, `COLAGEM_AUTOMATICA`…). A coluna `codigo_legado` guarda o código do sistema antigo (`*02`, `*08A`…).
- **`orcamento_faixas`**: folhas por hora de cada máquina (KBA, bicolor) em cada etapa (impressão, corte e vinco, relevo, hot stamping). Cada faixa vale "até N folhas impressas"; a última não tem limite. A KBA imprime a 10.000 fl/h em qualquer tiragem.
- **`orcamento_materiais`**: os materiais, cada um com a sua unidade de preço.
  - Tintas: R$/kg.
  - Vernizes: R$/m², com mínimo por folha.
  - Plásticos: R$/m².
  - Embalagens: R$/unidade.

  No sistema antigo o verniz era guardado em "R$ por mil folhas de 1 m²". Na carga, o valor foi dividido por 1.000; a conta dá o mesmo resultado.
- **`orcamento_configuracao`** (uma linha só): o mark-up padrão, guardado em JSON. Tem:
  - `encargos`: lista de `{nome, pct}`;
  - `lucro_pct`;
  - `desp_fin_30dd_pct`;
  - `prazos_dias`.
- **`orcamentos`**: uma linha por item da S.O.D. Ganhou as colunas `numero` (sequencial), `situacao` e `motivo_perda`.
  - `entradas` guarda tudo o que foi digitado, no formato `EntradasOrcamento` versão 1: componentes com a ficha de cada um, quantidade, outras quantidades, mark-up, preço negociado e observações.
  - `resultados` guarda o preço de cada quantidade.
  - As colunas de resumo (`preco_unitario`, `preco_total`, `custo_industrial`, `quantidades`) continuam alimentando o Gerenciamento de Contas.

**Permissões e auditoria:**
- Lê quem trabalha com S.O.D. ou Cadastros.
- Grava preço quem tem Cadastros.
- Toda alteração de preço vai para `auditoria`, com os valores de antes e de depois.

> **Repositório público:** a migração cria os preços zerados. Os valores reais foram carregados direto no banco e são mantidos pela tela. Não copie preço de custo para o código, para os testes nem para os CSV do modo prévia (que usam valores fictícios).

## O cálculo (por componente)

Os campos da ficha usam os nomes do arquivo antigo (FICHAORC.DBF), para manter a rastreabilidade. Os principais:

| Campo | Significado |
|---|---|
| A04 | quantidade do produto |
| A05 | cores (frente + verso) |
| A06 | quebra % |
| LAMI | lâmina |
| A07 | produtos por folha impressa |
| A07A | folhas impressas por folha inteira |
| A08 | folhas impressas = A04 × LAMI × (1 + A06/100) ÷ A07 |
| A09 | folhas inteiras = INT(A04 × LAMI × (1 + A06/100) ÷ (A07 × A07A)) + 1 |
| A11A × A11B | formato da folha inteira (cm) |
| A12 | gramatura |
| FC1 × FC2 | formato da folha impressa (cm) |
| A13 | papel = m² da folha × gramatura × A09 × R$/kg do substrato |
| A19 | copiagem (chapas) |
| A20 | impressão: (hora × A08 ÷ fl/h + acerto) × passadas; passadas = ⌈cores ÷ cores por passada⌉ (KBA 4, bicolor 2) |
| A22…A32B | tintas: m² da folha × A09 ÷ rendimento × cobertura × R$/kg |
| A33 / A34 | plástico (m² da folha impressa × A08 × R$/m²) e verniz (R$/m² por folha, com mínimo, × A08) |
| A35, A40A, A41A, A42A | guilhotina, colagem, dobragem e empacotamento, por unidade com quebra |
| A37A / A38A / A47 | corte e vinco, relevo e hot stamping: hora × A08 ÷ fl/h da faixa + acerto |
| A36, A39, A44 | faca, clichê e clichê do hot (valores digitados) |
| A43 | carreto (uma vez por orçamento) |
| GOFR1 | gofragem: A08 × R$ por mil folhas ÷ 1.000 |
| A49 | custo do componente = soma dos itens |

**Totais do orçamento:**
- Custo = soma dos componentes.
- Fator = 100 ÷ (100 − encargos − despesa financeira − lucro).
- Despesa financeira = média dos prazos × % a cada 30 dias.
- Venda = custo × fator.
- Unitário = venda ÷ quantidade, com 4 casas.

**Arredondamento:** como o FoxPro grava, com R$ em 2 casas.

**Conferência do porte:** em 22/12/2026, fora do repositório, o motor foi comparado ao sistema da gráfica em 40 orçamentos reais e em 2.000 orçamentos sorteados, campo a campo. Não houve nenhuma diferença.

## Da S.O.D. para o orçamento

- **Aproveitamento da ficha técnica**, por exemplo "4 em 1/2 de 660x960mm":
  - folha inteira 66×96 cm;
  - 2 folhas impressas por folha inteira;
  - 4 produtos por folha impressa;
  - folha impressa de 48×66 cm.
- **Papel:** vem do substrato do componente, com a gramatura do cadastro.
- **Cores:** "4x0" dá 4 e "4x4" dá 8.
- **Quantidades:** vêm do campo da S.O.D. ("10.000 / 20.000"). A primeira é a principal e as outras vão para "várias quantidades".
- **Acabamentos:** a laminação sugere um plástico e o verniz sugere um verniz. Hot stamping, relevo e gofragem já vêm marcados. Cartucho já vem com corte e vinco e colagem automática.
- Tudo pode ser mudado na tela.

## PDF

O botão **Gerar PDF** da tela do orçamento tem duas opções, geradas no navegador com jsPDF (`src/lib/orcamento/pdf.ts`, textos em `documento.ts`):
- **Proposta para o cliente:** cliente, produto (papel, impressão e acabamentos em palavras simples), preço, outras quantidades e condições. Não mostra custo nem margem. Se houver preço negociado, é ele que vai no PDF.
- **Relatório interno:** a proposta mais a folha, as unidades por folha, a máquina, o custo de cada etapa, o mark-up item a item, a conta do fator e os avisos. Todas as páginas levam "uso interno".

Os impostos citados na proposta são os encargos do mark-up com percentual, menos a comissão. A condição de pagamento vem do cadastro do cliente; se estiver vazia, vem dos prazos do mark-up.

## Pendências

Registradas na D-035:
- permissão para mudar o mark-up de um orçamento;
- levar o preço aprovado ao pedido;
- ligar cada etapa ao seu equipamento em `equipamentos`;
- importar os orçamentos antigos como histórico;
- confirmar o valor da colagem manual e os percentuais de impostos.

As melhorias de lógica levantadas na revisão do sistema da gráfica ainda não entraram, porque mudam preço. Estão no documento `MELHORIAS-PARA-MIGRACAO.md` do repositório Sistema-Or-amento. Exemplos:
- quebra fixa por acerto mais quebra percentual;
- guardar os preços usados em cada orçamento;
- carreto por peso.
