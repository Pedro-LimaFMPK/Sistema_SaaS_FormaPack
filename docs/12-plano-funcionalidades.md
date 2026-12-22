# Plano — porte das funcionalidades dos sistemas legados

> Proposto pelo Claude em 17/12/2026, a pedido do Pedro. **Validado pelo Júlio em 18/12/2026** (defeitos dos legados são corrigidos e registrados). **Porte concluído em 21/12/2026** (§8).
> Regra do Pedro: **as funcionalidades não mudam**; só o layout segue o design system novo.
> Base: inventário completo dos dois legados (S1 formapackorc ≈ 29 mil linhas, 25 telas; S2 controledevigencias ≈ 27 mil linhas, 20 telas, 3 APIs).

## 1. Como o porte vai ser feito
1. **Lógica copiada, não reescrita.** As regras de negócio dos legados (`src/lib/*.ts` — motor de orçamento, markup divisor, alocação de máquinas, F8 conjugada, faturamento, romaneios, Nota Já XML, relatórios) entram praticamente iguais, com **os testes dos legados rodando no projeto novo** como prova de que o comportamento não mudou (S1: 14 arquivos de teste; S2: 11).
2. **Telas refeitas** com os componentes do design system, mantendo cada campo, filtro, ação, validação, status e mensagem.
3. **Estrutura dos dados operacionais mantida** (ex.: `requests` com JSONB do S1; `faturamento_notas`, `delivery_receipts`, `delivery_requests`, `documents` do S2), para o código e os testes funcionarem sem adaptação. Só os **cadastros mestres** (clientes, fornecedores, substratos, acabamentos, equipamentos) e o **acesso** (perfis, papéis, setores) são os do sistema novo — com uma camada de compatibilidade para o código antigo.
4. **Um banco, um login** (Supabase na nuvem, D-019).
5. **Cada fase termina com prévia local para o Pedro validar**, testes passando e commits.

## 2. Onde cada tela antiga entra no sistema novo
| Módulo novo → seção | Tela legada |
|---|---|
| Comercial → S.O.D. | S1 `/nova`, `/solicitacoes`, `/solicitacao/$id` (+ engenharia, Monday, PDF briefing, CSV ArtPro+, FormaFinder) |
| Comercial → Orçamentos | S1 `/orcamento/$id` (motor, alocação de máquinas, 3 PDFs) |
| Comercial → Pedidos | S1 `/pedidos`, `/pedido/$id` (Guia O.P., PDF, Monday) |
| Comercial → Clientes | S1 cadastro de clientes + S2 clientes (unificados) |
| Produção → Pré-Impressão/Desenvolvimento | S1 `/f8-dashboard`, `/ficha-f8/$id`, F8 conjugada, catálogo de facas, aprovação de arte |
| Produção → PCP | S1 `/pcp` (ordens e subelementos), `/tv-dashboard` |
| Expedição → Solicitações e entregas | S2 `/logistica`, `/logistica/nova-solicitacao`, `/comercial`, `/motorista`, `/assinados` |
| Expedição → Rotas, motoristas e veículos | S2 `/logistica/nova-rota`, FleetManager, cadastro de motoristas/veículos |
| Financeiro → Faturamento | S2 `/faturamento` (+ bancos, Nota Já, relatórios, manutenção) |
| Financeiro → Etiquetas e romaneios | S2 `/romaneios`, `/etiquetas` |
| Financeiro → Documentos e vencimentos | S2 `/documentos`, `/documentos/novo`, `/planner` |
| ~~Compras → Cotações e avaliação~~ | Retirada (D-029) |
| Compras → Solicitações, Pagamentos, Substratos, Facilities | **Novo, concluído em 22/12/2026** (D-030 a D-033); falta ligar ao Estoque e ao Financeiro |
| Estoque → Itens | S2 produtos + extrato Kardex |
| Cadastros | S1 `/cadastros` (substratos, acabamentos, equipamentos, importador, manutenção de anexos) + S2 produtos, emissores |
| Configurações | S2 `/configuracoes` (usuários, setores, auditoria) |
| Rotas públicas | S1 `/aprovar-arte/$token`, `/f8-view/$id`; S2 APIs `receber-nota-fiscal`, `notas-fiscais`, `solicitacoes-entrega` |

Sem nada a portar (eram só "em breve" nos legados): Estoque → Controle de estoque, PCP → Métricas, HUB O.S., F8 Produção.

## 3. Fases
| Fase | Conteúdo | Tamanho |
|---|---|---|
| **0. Fundação** | Supabase da nuvem ligado; migrações dos legados unificadas; buckets privados; funções de servidor com login obrigatório; Configurações (usuários, setores, módulos, auditoria) do S2; testes (vitest) | Médio |
| **1. Cadastros** | Clientes (unificado S1+S2, importador XLSX), fornecedores, substratos, acabamentos, equipamentos, produtos + Kardex, motoristas, veículos, emissores, bancos | Médio |
| **2. Comercial** | S.O.D. completa, orçamento (motor + PDFs), pedidos + Guia O.P., Monday | Grande |
| **3. Produção** | Ficha F8 (a maior tela: 3,8 mil linhas), F8 conjugada, PDFs SRA3 e lote ZIP, QR, aprovação de arte (portal público + e-mail), PCP ordens e subelementos, catálogo de facas (vazio até a equipe liberar os dados, D-011), TV, FormaFinder | Muito grande |
| **4. Financeiro e Expedição** | Faturamento + API de notas, romaneios, etiquetas, logística, motorista, assinados, APIs de entrega | Muito grande |
| **5. Documentos e Compras** | Documentos e vencimentos, versões e laudos, planner, alertas, fornecedores, cotações, avaliações | Médio |

Ordem sugerida: 0 → 1 → 2 → 3 → 4 → 5 (cada fase depende dos cadastros). As fases 4 e 5 não dependem da 2 e 3 e podem andar em paralelo, se você preferir.

## 4. O que muda por obrigação (segurança, CLAUDE.md) — sem mudar a função
Achados nos legados que **não** podem ser copiados:
- S2: chave padrão escrita no código na API de notas (`receber-nota-fiscal`) → chave obrigatória por variável de ambiente.
- S2: usuário podia alterar o próprio setor/módulos (`profiles_update_own`) → só admin.
- S2: primeiro cadastro virava admin; cadastro aberto → sem cadastro público, admin por script.
- S1: qualquer usuário logado lia e escrevia tudo (sem papéis) → acesso pelo modelo de módulos (admin vê tudo até a D-009).
- S1: bucket `request-files` público e QR gerado por site de terceiro (`api.qrserver.com`) → buckets privados com links assinados; QR gerado no próprio sistema.
- S1: TV do PCP e funções com chave de serviço acessíveis sem/qualquer login → exigem login e papel.
- S1: IDs da F8 pública fáceis de adivinhar → link com token longo (o QR antigo continua funcionando).
- S1: fontes do PDF e IA (FormaFinder) dependem do Lovable → fontes empacotadas; IA por outro provedor.

## 5. Comportamentos estranhos encontrados — decidir antes (ver perguntas)
1. S1 `/repeticao/nova`: a tela não salva (exige um número que está bloqueado) e nenhum link leva a ela.
2. S1 ficha F8, visão do cliente: os botões Aprovar/Reprovar só mostram uma mensagem, não gravam.
3. S1 dashboard F8: "Excluir" apaga a S.O.D. inteira, não só a F8.
4. S1 orçamento: o cálculo não é salvo (só a alocação de máquinas).
5. S2 logística: dois status diferentes para "saiu para entrega" ("Em Rota" pelo bipe de NF, "Em Trânsito" pela tela de nova rota).
6. S2: solicitações de entrega só funcionavam para admin (Comercial, Logística e Motorista ficavam com telas vazias).

## 6. O que preciso de vocês
| Item | Para quê | Fase |
|---|---|---|
| Projeto Supabase na nuvem + autorizar o conector (`/mcp`) ou `.env.local` preenchido | Banco real (sem ele, só prévia sem dados) | 0 |
| `MONDAY_API_TOKEN` | Envio de S.O.D./pedidos e TV | 2 |
| `RESEND_API_KEY`, remetente e e-mails de aviso | Aviso de aprovação de arte | 3 |
| Chave de IA para o FormaFinder (o gateway do Lovable não funciona fora dele) | Busca de facas por IA | 3 |
| `FATURAMENTO_API_KEY` e `APPS_SCRIPT_API_TOKEN` novos (não reaproveitar os antigos) | Robôs de notas e entregas | 4 |
| Licença/arquivos das fontes do PDF da S.O.D. (hoje vêm do Lovable) | PDFs idênticos | 2 |

## 7. Andamento
### Fase 1 — Cadastros do S1 (18/12/2026)
Portado de S1 `/cadastros`: Clientes, Fornecedores, Substratos, Acabamentos, Equipamentos e "Importar CSV / Carga em lote" (agora "Importar clientes"). Mesmas ações: busca, novo, editar, arquivar (clientes e fornecedores), excluir (acabamentos), ativar/desativar, valor do substrato editado na própria linha, filtro por setor, importação com mapeamento automático de colunas, deduplicação e atualização por código → CNPJ → id, com barra de progresso.

Diferenças, todas por causa do cadastro v2 já aprovado (D-010, D-011):
- **Clientes:** "Negociante / Representante" virou três campos (empresa que atende, representante, vendedor); "Faturamento" virou uma lista (nota de venda / romaneio); e-mails viram lista; CNPJ/CPF guardado só com dígitos (11 ou 14). Na importação, a coluna "Negociante" é separada nesses campos e o texto original fica guardado. O código CLI-0000 continua gerado pelo banco.
- **Fornecedores:** os campos são os da planilha CADASTRO_FORNECEDORES (tipo, regime, telefones e e-mails comercial/financeiro, grupo, insumos). "Arquivar" desativa o fornecedor.
- **Substratos:** sem "Unidade de medida" (repetia a de cobrança); ganham gramatura e espessura.
- **Equipamentos:** o setor é um dos 14 setores produtivos (Verniz dentro de Silk; Guilhotina = Corte/Refile; Coladeira = Colagem Automática).
- **Aplicações** (substratos e acabamentos): mesmos rótulos na tela; no banco ficam os identificadores das categorias de produto.
- **Quem grava:** usuários com o módulo Cadastros (clientes também pelo Comercial). No S1 qualquer usuário logado gravava.
- **Manutenção de anexos** (S1): entra junto com a S.O.D., porque verifica os anexos das S.O.D. e F8.
- Testes portados: validação de equipamentos (S1). Novos: regras de clientes e importação.

### Fase 2 — S.O.D., etapa 1: banco e regras (18/12/2026)
- **Referência do S1 atualizada:** `legado/formapackorc-atual` = zip de 09/12 + 9 arquivos mais novos do Lovable (commit e0f09b4, 11/12): `pricing.ts` (permissão de acabamento só pelo cadastro), `budget-parameters.ts` (P.E. Brilho conta como laminação), `ItemForm.tsx` e testes. Ver `ORIGEM.md` na pasta.
- **Banco (migração `20261218020000_solicitacoes.sql`, aplicada):** tabela `requests` com a mesma estrutura do S1, operações atômicas por embalagem, vínculo automático com o cadastro de clientes (por id, CNPJ/CPF ou nome; cria se não existir) já nas colunas do cadastro v2, tempo real e bucket `request-files` **privado**. Acesso: quem tem Comercial ou Produção (no S1, qualquer usuário logado).
- **Regras portadas para `src/lib/s1/`:** bibliotecas puras do S1 copiadas sem mudança (motor de orçamento, markup divisor, alocação de máquinas, regras de acabamento, F8, CSV ArtPro+, PDFs) e as que acessam o banco adaptadas ao cadastro v2 (clientes, substratos, acabamentos, equipamentos, uploads com link assinado). **Os 16 arquivos de teste do S1 rodam no sistema novo: 121 testes passando** (inclui os do motor de orçamento). Únicas adaptações nos testes: aplicações como identificadores (substratos) — mesmo comportamento.
- **Funções de servidor** de S.O.D. e clientes portadas, com login obrigatório e RLS do usuário.
- **Pendências desta fase:** fontes Noto do PDF da S.O.D. (vinham do servidor do Lovable; vão para `public/fonts`); telas (histórico, nova S.O.D., edição/engenharia); Monday (`MONDAY_API_TOKEN`).

## 8. Porte concluído (21/12/2026, Júlio com o Claude)
Todas as telas dos dois legados foram portadas, em 5 frentes. Detalhes, defeitos corrigidos e o que ficou de fora em `docs/porte/`:
- `sod.md` — S.O.D. (lista, nova, detalhe em tempo real, repetição, PDF, Monday, manutenção de anexos).
- `orcamentos-pedidos.md` — orçamento (cálculo agora salvo), pedidos e Guia O.P., contas, métricas.
- `producao.md` — F8 (ficha, dashboard, conjugada, PDFs, QR), aprovação de arte pública, catálogo de facas e FormaFinder (IA da Anthropic), PCP, HUB O.S., TV, estoque do S1.
- `financeiro.md` — faturamento e APIs de notas, romaneios, etiquetas, documentos, vencimentos.
- `expedicao-compras-config.md` — entregas, rotas, motorista, comprovantes, API de entregas, cotações, itens e Kardex, configurações (convite por e-mail).

Banco: migrações 20261219020000 a 20261221000000 aplicadas no projeto da nuvem em 21/12/2026. Verificação: 316 testes, typecheck, lint, tokens, migrações (PGlite) e build. As telas não foram testadas com dados reais antes da publicação: validar em uso.
Fora do porte: migração dos dados antigos dos legados (S.O.D., notas, entregas) — pendente.
