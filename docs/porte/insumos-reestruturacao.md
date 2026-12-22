# Reestruturação de insumos (D-030) — aplicada em 22/12/2026

Situação em 22/12/2026: 172 cadastros de insumo, 52 grupos, e cada insumo preso a um fornecedor.
Proposta aprovada por Pedro na conversa de 22/12/2026. **Papéis não mudam** (decisão pendente com Júlio e Compras).

## Estrutura nova

| Tabela | O que guarda |
|---|---|
| `grupos_insumo` | Lista curta de grupos. |
| `insumos` | Um cadastro por material, sem fornecedor e sem medida no nome. |
| `insumo_fornecedores` | Quem fornece cada insumo, com código no fornecedor, prazo, condição de pagamento, frete e ficha técnica. |

A medida e a quantidade são informadas na solicitação de compra. O fornecedor é escolhido numa lista suspensa que mostra só quem fornece aquele insumo.

## Grupos

| Grupo novo | Vem de |
|---|---|
| Plastificação › BOPP / PEBD / Poliéster | Bopp · BOPP e Serviço · BOPP e Álcool · BOPP e PE · Pebd e poliester · Poliéster Cristal |
| Tintas Offset | Tinta Offset |
| Vernizes | Verniz · Verniz kba · Verniz Offset e Tintas |
| Químicos e Peças Offset | Produtos e peças kba · Químicos KBA · Produtos Químicos e Limpeza KBA · Insumos Gráficos · Blanqueta offset · Carvão |
| Silk | Produtos Químicos Silk · Tintas e Químicos Silk · Produtos silk · Verniz Silk · Tensionamento de tela Silk |
| Colas | Colas · Cola Animal · Cola Animal e Fita p/ Caixa Rígida · Cola Bastão e Technomelt |
| Hot Stamping | Hot Stamping · Teflon/manta térmica |
| Alças e Fitas | Alças · Alças/Fitas · Fitas para Alças |
| Acessórios | Ilhoses · Chapinhas · Ímãs · Eva · Pet · Pp |
| Facas e Clichês | Facas de corte e vinco · Clichês · Canaletas para corte e vinco |
| Embalagem de Expedição | Caixas de Embarque · Filme Stretch e Fita Gomada · Saco Plástico e Filme Stretch · Etiqueta de expedição |
| Limpeza | Pano · Produtos de limpeza |
| Serviços | Serviço |
| Papéis *(sem mudança)* | Papéis · Papéis Especiais · Cartão paraná · Papel camurça · Microondulado — ficam como estão |

## Juntas (vários cadastros → um insumo)

| Insumo novo | Fornecedores | Cadastros que somem |
|---|---|---|
| BOPP Brilho | Frantin, Big American, Uvpack, Celimar | 4 |
| BOPP Fosco | Frantin, Big American, Uvpack, Quimagraf, Celimar, W do Brasil, PSG | 7 (inclui "650 MM" e "800 MM") |
| BOPP Ouro | Frantin, Big American, Uvpack | 3 |
| BOPP Prata | Frantin, Big American, Uvpack | 3 |
| BOPP Preto Brilho | Big American, Uvpack | 2 |
| BOPP Preto Fosco | Big American, Uvpack | 2 |
| BOPP Anti-risco | Frantin, Big American, Uvpack, Quimagraf | 4 |
| BOPP Soft Touch | Frantin, Big American, Uvpack, Quimagraf | 4 |
| PEBD | Celimar, Meteora | 2 |
| Álcool Isopropílico | Metalgamica, Quimagraf, Druck Chemie, Superset | 4 |
| Filme Stretch | Top Film, Duofilme | 2 |
| Fita de Cetim | Cordon/Najar, Progresso, Cinderela, Complementum | — |
| Fita de Gorgurão | Cordon/Najar, Progresso, Cinderela | — (as 6 linhas "gorgurão / cetim" viram estes 2) |
| Clichê | Forte Relevo, Bronzart, Suplema, Brazillaser | 4 |
| Faca de Corte e Vinco | Brazillaser, Laser Facas, Real Laser | 3 |
| Canaleta para Corte e Vinco | Promaster | 2 (0,40×1,00 e 0,40×1,40) |
| Ímã de Neodímio | Gregory Bannwart | 2 (10×2 e 8×1,5) |

Ajuste de Pedro: o grupo é **Plastificação**, com os tipos BOPP (Brilho, Fosco, Ouro, Prata, Preto, Soft Touch, Anti-risco…), PEBD e Poliéster. PET e PP foram para Acessórios.

Os demais insumos (tintas Huber/Sunchemical/Toyo, vernizes Topcoat, colas, químicos Silk, hot stamping, caixas de embarque etc.) continuam um a um, só mudam de grupo. Os nomes desses insumos não foram alterados (muitos têm códigos e siglas); só os insumos juntados ganharam nome novo.

## Cadastros sem nome de insumo (17 linhas)

Hoje são fornecedores ligados só a um grupo. Proposta:

- Quando a descrição do fornecedor cita um produto claro, vira insumo com esse nome. Exemplos: Alphadruck → "Alpha Cola 380"; Genesis → "Tinta UV Inisilk Branco"; Plascony → "PP Fosco Liso 0,60 mm"; Derflon → "Teflon"; Fenix → liga em "Pano de Limpeza".
- Kurz, Braslimpo e Nathuralgroup: um insumo genérico do grupo ("Hot Stamping — diversos" e semelhantes).
- Os 9 de **Serviços** (Packgraf, Hl, PlastSet, Transmogi…): um insumo "Serviço terceirizado". A descrição de cada fornecedor continua no cadastro dele.

## Fica para conferir com você

- **Papel calibrado (Metalgamica):** é papel de calço da impressora, não substrato. Por ora não mexo; continua como está.
- O campo de texto "insumos fornecidos" do fornecedor continua guardado; a lista oficial passa a vir das ligações insumo × fornecedor.

## Ajuste de 22/12/2026 — Hot Stamping por fabricante

No Hot Stamping o material é um código do fabricante (ex.: Crown XP77-260E, ouro). O grupo ganhou os tipos **Crown**, **Kurz** e **MP do Brasil** (migração 20261222170000). As "linhas" antigas (Linha Xp, Linha Sp, M816, MKC, WAP, Kurz — Diversos) ficaram embaixo do fabricante até a equipe cadastrar os códigos. Teflon saiu do cadastro (não é insumo de hot stamping; migração 20261222190000).

**Códigos de bobina (22/12/2026):** cada bobina é cadastrada pelo código e pela cor. Crown: XP77-260E — Ouro, XP77-100E — Prata, XP77-000E — Preto (migração 20261222180000); a "Linha Xp" ficou inativa. **Pendente:** lista de códigos da Crown (linha SP e outras cores), da MP do Brasil (M816, MKC, WAP) e da Kurz, para trocar as linhas genéricas.
