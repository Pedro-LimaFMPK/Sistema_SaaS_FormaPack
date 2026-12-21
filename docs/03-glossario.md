# Glossário Formapack

> Termos do negócio e do sistema, para que equipe e Claude falem a mesma língua. Definições marcadas com (a validar) precisam de confirmação da equipe.

## Empresa e comercial
- **Formapack:** empresa principal (Forma Pack Gráfica e Editora).
- **Cubo In Box:** outro CNPJ da Formapack. No cadastro de clientes, campo `empresa`.
- **Embalaê:** parceiro de produtos alimentícios, tratado como representante. No cadastro de clientes, campo `representante`.
- **Representante:** parceiro que vende para a Formapack e atende clientes próprios.
- **Vendedor:** pessoa da equipe comercial responsável pelo cliente.

## Produtos
- **Embalagem rígida:** caixa estruturada, geralmente papelão rígido revestido. (a validar)
- **Embalagem cartonada:** embalagem em cartão / cartolina, normalmente cortada e vincada. (a validar)
- **Food box:** embalagem para alimentos. (a validar: requisitos específicos de material)
- **Categorias de produto (sistema):** Caixa Rígida, Cartucho, Sacola, Food Box / Alimentício, Berços e Acessórios, Outros.

## Processos e documentos
- **S.O.D.:** Solicitação de Desenvolvimento. Início do fluxo de um novo produto / orçamento.
- **Prototipagem:** confecção de protótipo / amostra da embalagem antes da produção.
- **Ficha técnica de aproveitamento:** cálculo de como as peças são distribuídas na folha / substrato para minimizar perda. (a validar)
- **Ficha F8:** ficha técnica de produção por componente, usada no sistema Lovable; tem versão manual e conjugada, e uma visão de produção acessada por QR Code. (a validar: relação com a ficha técnica de aproveitamento)
- **F8 conjugada:** ficha F8 de vários produtos ou componentes impressos na mesma folha, com distribuição das poses da faca.
- **Faca:** ferramenta de corte e vinco da embalagem. O sistema tem catálogo de facas, com número de poses (peças por folha).
- **Pose:** cada peça que a faca corta numa folha.
- **Faca existente:** marcação de que o componente usa uma faca já existente, sem custo de ferramental novo.
- **Ferramentais:** facas, clichês e demais ferramentas de produção.
- **Ficha de orçamento:** documento final do orçamento enviado ao cliente.
- **Markup divisor:** método de preço do legado: impostos, despesas e lucro editáveis dividem o custo para chegar ao preço.
- **Pedido:** pedido do comercial; o número é gerado automaticamente pelo banco.
- **Guia O.P.:** número da ordem de produção de cada item do pedido, gerado automaticamente pelo banco.
- **Aprovação de arte:** envio da arte ao cliente por link, onde ele comenta e aprova ou reprova.
- **O.S.:** Ordem de Serviço / ordem de produção.
- **PCP:** Planejamento e Controle da Produção.
- **Gantt:** gráfico de barras no tempo para visualizar a programação das O.S. por setor / máquina.
- **Apontamento:** registro feito pelo operador de entrada, saída e ocorrências de uma O.S. em um setor, via leitura de QR Code.
- **Empenho:** reserva de material (ex.: substrato) para uma O.S.
- **Romaneio:** documento que lista o que sai numa entrega.
- **Paletização:** montagem dos itens acabados em paletes para expedição.

## Setores produtivos
- **Pré-Impressão / Desenvolvimento:** preparação de arquivos, provas e matrizes; desenvolvimento de embalagens (S.O.D., F8, facas, aprovação de arte).
- **Impressão Offset:** impressão do substrato (KBA, Heidelberg).
- **Impressão Silk:** serigrafia; inclui a máquina de verniz.
- **Corte / Refile:** corte das folhas (guilhotinas).
- **Laminação:** aplicação de filme sobre o impresso.
- **Corte e Vinco:** corte da embalagem com faca.
- **Hotstamping:** aplicação de película metalizada por calor e pressão.
- **Fresa:** fresagem de cartão Paraná.
- **Colagem Automática:** coladeiras.
- **Montagem de Caixa Rígida:** capa dura, pistão, acoplamento base + capa.
- **Acabamento gráfico:** etapas finais. (a validar)

## Dados mestres
- **Substratos:** materiais base (papéis, cartões etc.).
- **Acabamentos:** processos e insumos de acabamento, com unidade de cobrança e prazo.
- **Equipamentos:** máquinas por setor (29 cadastradas), com custo/hora e setup.
- **Fornecedores e insumos:** vêm da planilha CADASTRO_FORNECEDORES.
- **Clientes:** cadastro de clientes.

## Sistemas e ferramentas
- **S1 — formapackorc (Lovable):** sistema legado em produção (comercial, SOD, orçamento, pedidos, F8, PCP). Ver `05-analise-sistema-lovable.md`.
- **S2 — controledevigencias (Lovable):** sistema legado em produção (HUB, acessos, faturamento, romaneios, logística, documentos). Ver `07-analise-sistema-vigencias.md`.
- **app.formapack.ind.br:** sistema anterior, onde ainda estão os arquivos das facas.
- **FormaFinder:** assistente de IA do S1 para buscar facas.
- **HUB O.S.:** tela do S1 que concentra as ordens de serviço.
- **Monday.com:** CRM usado pelo Comercial, PCP e outras áreas até o sistema novo. Descontinuado (D-025): o sistema novo não se integra a ele; tudo fica no banco do sistema.
