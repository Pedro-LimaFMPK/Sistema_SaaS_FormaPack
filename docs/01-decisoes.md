# Registro de Decisões

> Uma entrada por decisão. Não apagar decisões antigas: se mudar, criar nova entrada que substitui a anterior.
> Formato: ID · data · quem decidiu · decisão · motivo

## D-001 · 10/12/2026 · Júlio
**Decisão:** o contexto compartilhado da equipe fica nos documentos do Projeto (pasta `contexto/`), não nos chats.
**Motivo:** cada conversa com o Claude é individual; chats compartilhados são somente leitura. Os documentos do Projeto são visíveis a todos os membros e a toda nova conversa.

## D-002 · 11/12/2026 · Júlio
**Decisão:** ao final de cada conversa relevante, quem conversou pede ao Claude para registrar as atualizações nos documentos do Projeto (ver prompt padrão abaixo).
**Motivo:** manter todos com o mesmo contexto. Registrar logo ao terminar reduz o risco de duas pessoas sobrescreverem o mesmo documento.

## D-003 · 11/12/2026 · Júlio
**Decisão:** quando o repositório de código for criado, a documentação oficial migra para o repo (`docs/` + `CLAUDE.md` na raiz), mantendo o Projeto sincronizado.
**Motivo:** o Claude Code lê o repositório automaticamente, e o git dá versionamento e histórico.

## D-004 · 11/12/2026 · Pedro (registrado por Júlio)
**Decisão:** infraestrutura do sistema:
- **Banco de dados e backend:** Supabase (Postgres, Auth, Storage, Realtime)
- **Hospedagem da aplicação:** Vercel
- **Backup:** servidor físico na própria Formapack, com sincronização periódica, como camada extra de proteção

**Motivo:** dados críticos exigem banco gerenciado com recuperação por minuto (PITR); Supabase e Vercel têm região em São Paulo (baixa latência no apontamento por QR Code); Realtime atende ao Gantt e aos painéis do PCP; RLS separa o acesso por setor no próprio banco; dados no Brasil simplificam a LGPD. O Railway foi descartado para o banco por não ter região na América do Sul e deixar operação e recuperação por nossa conta.

**Detalhamento:** `contexto/04-infraestrutura.md`.
**Conversa de origem:** https://claude.ai/share/e3b30812-ad63-4b40-820a-d299153dfe77

## D-005 · 11/12/2026 · Júlio — ⚠️ em revisão
**Decisão:** as tarefas em segundo plano (PDFs, e-mails, rotinas agendadas) rodam nas Edge Functions do Supabase, sem serviço separado.
**Motivo:** a base de código já usa React, dados vindos do Lovable e funções no Supabase; evita um terceiro fornecedor.
**Revisão (11/12/2026):** a análise do código do Lovable (`05-analise-sistema-lovable.md`) mostrou que o sistema atual não usa Edge Functions: usa funções de servidor do TanStack Start, e os PDFs são gerados no navegador. Proposta: manter as funções de servidor rodando no Vercel e usar Edge Functions só para rotinas agendadas e webhooks. Aguardando confirmação da equipe.

## D-006 · 11/12/2026 · Júlio
**Decisão:** por ora, sem cópia em nuvem externa (S3/R2). O backup fica no Supabase e no servidor físico local.
**Motivo:** ainda em definição; começar simples.
**Risco aceito:** se o servidor local for destruído, restam só os 7 dias de backup do Supabase. Reavaliar até a entrada em produção. Opção em avaliação: Google Drive do plano Google da empresa.

## D-007 · 17/12/2026 · Júlio
**Decisão:** o sistema se organiza a partir do HUB Formapack com 6 módulos (Comercial, Compras, Produção, Estoque, Expedição, Financeiro/Administrativo) e um conjunto de cadastros mestres compartilhados. O acesso a cada módulo depende do privilégio do usuário. O que já existe nos dois sistemas Lovable (formapackorc e controledevigencias) é aproveitado e otimizado.
**Motivo:** mapa de sessões desenhado pelo Júlio; detalhes em `contexto/06-mapa-modulos.md` e no whiteboard https://claude.ai/artifact/9eQqxheNUBJdzc7SSDpS42.

## D-008 · 17/12/2026 · Júlio
**Decisão:** Pré-Impressão e Desenvolvimento ficam juntos, como uma seção do módulo Produção (prototipagem, ficha F8, catálogo de facas, aprovação de arte). O Comercial abre a S.O.D., e a solicitação chega nessa seção.
**Motivo:** a Formapack não tem divisão separada entre Pré-Impressão e Desenvolvimento; manter o desenvolvimento fora do módulo comercial.

## D-009 · 17/12/2026 · Júlio — ⏳ pendente
**Decisão:** as regras de permissão por perfil (quem vê e faz o quê em cada módulo) serão definidas depois. Até lá, o HUB é construído com o filtro por perfil preparado e o administrador vendo tudo.
**Base técnica:** modelo de acesso do sistema controledevigencias (papéis, setores, módulos por usuário), ver `07-analise-sistema-vigencias.md`.

## D-010 · 17/12/2026 · Júlio
**Decisão:** setores produtivos: o Verniz faz parte de Impressão Silk; Fresa e Montagem de Caixa Rígida ganham seções próprias de apontamento em Produção.
**Motivo:** os equipamentos de verniz são operados pelo setor de Silk; fresa e montagem de caixa rígida têm máquinas e apontamentos próprios.

## D-011 · 17/12/2026 · Júlio
**Decisão:** cadastros mestres:
- Fornecedores vêm só da planilha CADASTRO_FORNECEDORES (os sistemas Lovable não tinham esse cadastro em uso).
- Facas e demais ferramentais ficam fora da primeira carga: os dados têm muitos conflitos e serão filtrados antes.
- Clientes: "Cubo In Box" é outro CNPJ da Formapack (campo `empresa`); Embalaê é um parceiro de produtos alimentícios, tratado como representante (campo `representante`).

**Detalhamento:** `contexto/08-cadastros-mestres.md`; pendências em `contexto/09-pendencias.md`.

## D-012 · 17/12/2026 · Daniela
**Decisão:** o padrão visual do sistema é o design system Formapack (https://claude.ai/artifact/Q6oBWJ2CsF7qhurbsj518E), detalhado em `contexto/10-design-system.md`. Ele é a fonte oficial de cores, tipografia, espaçamentos, raios e componentes: no código, tudo entra pelos tokens (`tokens.css`), sem valores fixos. As cores partem da logo (laranja #F36218, verde #176042, cinza #656262): verde para a ação principal, laranja para marca, foco e chamadas de criação/QR Code.
**Motivo:** um só padrão para os seis módulos e para o chão de fábrica; os nomes dos tokens seguem o shadcn, já usado nos legados (Tailwind 4 + shadcn/Radix).

## D-013 · 17/12/2026 · Daniela
**Decisão:** o texto principal no tema claro é azul-marinho #031027 (`foreground`, `card-foreground`, `popover-foreground`).
**Motivo:** escolha da direção visual; contraste de 19:1 com o branco.

## D-014 · 17/12/2026 · Daniela
**Decisão:** tipografia em Helvetica: Bold (700) em títulos, números de destaque e botões que precisam se destacar; Regular (400) em todo o texto base. Sem outros pesos nem itálico. Substitui a Futura Md BT, base inicial.
**Motivo:** comparação com Futura e Gotham: a Helvetica é a mais legível em números e tabelas (algarismos de largura igual). A Gotham foi descartada também porque o arquivo recebido não tinha licença.
**Atenção:** onde a Helvetica não vem instalada (Windows, Android, terminais) aparece a Arimo, com as mesmas medidas. A licença web da Helvetica está em `09-pendencias.md`.

## D-015 · 17/12/2026 · Daniela
**Decisão:** raio único de 15px nos cantos de botões, campos, cartões, selos, diálogos e terminal; círculos e pílulas continuam redondos.
**Motivo:** escolha da direção visual, testada no simulador de raios do design system.

## D-016 · 17/12/2026 · Daniela
**Decisão:** no terminal de apontamento, as ações do operador são botões redondos com símbolo e rótulo: Iniciar ▶ (azul), Pausar ❚❚ (âmbar), Próxima etapa ▶❚ (contorno), Finalizar ✓ (verde), Ocorrência ! (vermelho). A cor do botão é a cor do status que a ação gera. Só aparecem as ações válidas para o status, sempre na mesma ordem.
**Motivo:** o operador age pelo símbolo, sem precisar ler; o rótulo tira a dúvida entre ações parecidas (parar a máquina é sempre Ocorrência, o ✓ é só Finalizar).

## D-017 · 17/12/2026 · Daniela
**Decisão:** barra de rolagem fina (8px), com alça em pílula e sem setas, inspirada no Atlas Service Desk.
**Motivo:** referência escolhida pela direção visual; menos peso visual nas listas, tabelas e no menu.

## D-018 · 17/12/2026 · Daniela
**Decisão:** o sistema tem dois temas, fundo branco e fundo preto, com os mesmos tokens. O terminal de chão de fábrica usa sempre o fundo branco (proposta do design system, a validar com o Pedro na operação).
**Motivo:** os dois temas foram apresentados lado a lado (canvas "Formapack — Programação da produção" e componente TelaPCP do design system); o fundo branco lê melhor no ambiente iluminado da fábrica.

## D-019 · 17/12/2026 · Pedro
**Decisão:** um único projeto Supabase na nuvem (região São Paulo) para o sistema. Sem Supabase local, sem Docker e sem projeto de homologação separado. O repositório local guarda os arquivos; antes de publicar qualquer versão, o Claude mostra uma prévia local para validação.
**Substitui:** a linha "Ambientes: homologação e produção como projetos Supabase separados" do CLAUDE.md.
**Motivo:** simplicidade de operação nesta fase.

## D-020 · 17/12/2026 · Pedro
**Decisão:** enquanto a Daniela não definir tokens próprios por módulo, as cores dos módulos usam a paleta azul-marinho, verde, branco e laranja, só com tokens existentes: Comercial `primary` (verde), Compras `destaque` (laranja), Produção `foreground` (azul-marinho), Estoque `secondary` (verde claro), Expedição `accent` (laranja claro), Financeiro/Administrativo `card` com borda `foreground` (branco), Cadastros e Configurações `muted`.
**Substitui:** a proposta de cores por módulo do mapa (`06-mapa-modulos.md` §6, item 6: roxo, magenta, azul).
**Motivo:** manter o sistema dentro da marca sem criar cores fora do design system.

## D-021 · 17/12/2026 · Pedro
**Decisão:** papéis base do sistema: `admin`, `gestor`, `usuario`, `operador`. Acesso aos módulos pelo modelo do S2: setores com módulos padrão e módulos liberados por usuário (que substituem os do setor). Nenhum usuário vira administrador automaticamente; o primeiro admin é definido por `npm run criar-admin`.
**Motivo:** base técnica preparada para a D-009, que continua pendente (admin vê tudo).
**Detalhamento:** `docs/11-plano-etapa-3.md` §5 e `supabase/migrations/20261217010000_acesso.sql`.

## D-022 · 17/12/2026 · Pedro — ❌ revogada (ver D-023)
**Decisão:** a interface usa a fonte **Inter** (variável, empacotada no app) no lugar de Helvetica/Arimo, com pesos 400 (texto), 500 (botões e menus) e 600 (títulos); títulos com espaçamento levemente fechado. Botões e itens de menu ganham transições suaves (180 ms) e leve elevação no hover. Logo da barra lateral centralizada, com 20px de margem das bordas.
**Substitui:** a parte de tipografia da D-014 (família Helvetica/Arimo e pesos 400/700), até validação.
**Motivo:** o Pedro achou a interface com aparência "iniciante"; no Windows a Helvetica não existe e a Arimo deixava o texto com cara de Arial. Os valores ficam em `src/styles/globals.css` (bloco "2b"), sobre os tokens do design system, sem editar a cópia de `design-system/`.

## D-023 · 17/12/2026 · Pedro
**Decisão:** revoga a D-022. A fonte é a da D-014: **Helvetica Bold (700) e Regular (400)**, sem Arimo como substituta e sem outra fonte. Onde a Helvetica não estiver instalada, aparece a sans-serif do sistema até a licença web da Helvetica ser resolvida (pendência). "Melhorar o layout" quer dizer fluidez: animações e transições, não troca de identidade visual. Mantidos da D-022: botões e menus com transições suaves e a logo da barra lateral centralizada com 20px de margem.
**Motivo:** o padrão visual é o do design system (D-012, D-014); a fluidez é o que faltava.

## D-024 · 18/12/2026 · Pedro — ⏳ provisória
**Decisão:** até a D-009, todo usuário do sistema é administrador (o gatilho `novo_usuario` dá os papéis `usuario` e `admin`).
**Motivo:** permissões por perfil ainda pendentes; libera a equipe para testar todos os módulos.
**Detalhamento:** `supabase/migrations/20261218174846_todos_admin_provisorio.sql` (aplicada no banco antes de entrar no repositório).

## D-025 · 21/12/2026 · Júlio
**Decisão:** o Monday.com será descontinuado. O sistema novo não se integra a ele: saem o envio de S.O.D. e pedidos, a sincronização de quadros e a leitura dos quadros do PCP. Todas as informações ficam no banco do Supabase do sistema novo.
**Consequências:** a TV do PCP passa a mostrar os pedidos do próprio sistema (status "Aguardando PCP" e "Em Produção", uma linha por produto, com O.P., quantidade e previsão de entrega; atrasado vira alerta). As colunas `monday_*` de `requests` foram removidas (migração 20261221010000).
**Motivo:** o Monday é o CRM usado pelo Comercial e outras áreas e fica obsoleto com o sistema novo.

## D-026 · 21/12/2026 · Júlio
**Decisão:** da aprovação de arte online do S1, o sistema novo herda só a estrutura validada (link com token, portal público do cliente, comentários por face, decisão gravada e visão do cliente na ficha F8). O aviso por e-mail não foi concluído no S1 (sem chaves configuradas) e não é herdado: o disparo de avisos será desenhado do zero.
**Motivo:** o envio de e-mails nunca funcionou no legado; melhor definir o fluxo de avisos no sistema novo.

## D-027 · 21/12/2026 · Júlio
**Decisão:** as integrações do Financeiro com sistemas externos ficam para depois que a infraestrutura e a segurança estiverem instaladas, por tratarem de dados sigilosos. Não há integração com o Nota Já hoje. As rotas `/api/public/receber-nota-fiscal`, `/api/public/notas-fiscais` e `/api/public/solicitacoes-entrega` existem no sistema novo, mas ficam fechadas: sem `FATURAMENTO_API_KEY` e `APPS_SCRIPT_API_TOKEN` na Vercel, recusam todas as chamadas.
**Contexto:** no legado "Sistema administrativo" (S2), um Google Apps Script lê os e-mails, lista as NFs recebidas e calcula o faturamento a partir dos XML anexos. O S2 recebeu notas em 21/12/2026 (3.347 no total), então essa integração está ativa no legado.
**Variáveis da Vercel em 21/12/2026:** `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY` e `APP_URL` (a URL do sistema na Vercel) cadastradas em Production.

## D-028 · 22/12/2026 · Júlio
**Decisão:** o **Gerenciamento de Contas** é a principal área do Comercial: overview de tarefas, pedidos, negociações, follow-ups e métricas, no estilo do MVP "Hub Comercial" do S1 (21/12/2026). As seções **Clientes** e **Métricas comerciais** saem do menu do Comercial e passam para dentro de Contas (abas). Clientes novos podem ser cadastrados por três caminhos: S.O.D., Cadastros › Clientes e Gerenciamento de Contas.
**Representantes:** "Vendedor" passa a se chamar **Representante** em todo o sistema. Novo cadastro `representantes` (Cadastros › Representantes: nome, e-mail, telefone, comissão padrão, meta mensal, ativo) e `clientes.representante_id`, carregado dos nomes existentes: representante do cliente = vendedor, senão o texto de representante (Embalaê); **"Plaza" e "Rodrigo Plaza" viram um só, "Rodrigo Plaza"**; **"Sara" não é criada e os clientes dela vão para "Formapack"** (conta da casa). As colunas de texto `vendedor` e `representante` de `clientes` foram removidas (ficam `negociante_original`, `empresa` e `comissao_pct`).
**Também entram:** alerta operacional por cliente, Matriz de Contatos por Função da marca (`cliente_contatos`: comercial/compras, marketing/agência, financeiro) e motivo de perda da S.O.D. cancelada ou sem retorno.
**Detalhamento:** `supabase/migrations/20261222000000_representantes_contas.sql` e `docs/porte/contas.md`.

## D-029 · 22/12/2026 · Pedro
**Decisão:** a seção "Cotações e avaliação de fornecedores" (vinda do S2) sai do módulo Compras. Telefone, e-mail, nome e ramo do fornecedor ficam no cadastro de fornecedores e de insumos; o sistema não avalia fornecedores.
**Consequências:** tela, item de menu e tabelas `quotes` e `evaluations` removidos (migração 20261221140000; as tabelas estavam vazias). Compras fica com Fornecedores, Insumos, Facilities e Compras e empenho de substratos.
**Motivo:** a tela confundia e não tem uso no processo de compras da Formapack.

## D-030 · 22/12/2026 · Pedro
**Decisão:** insumo deixa de ser cadastrado por fornecedor. Cada material tem um cadastro só (ex.: "BOPP Fosco"), dentro de um grupo e, quando houver, de um tipo (Plastificação › BOPP › BOPP Fosco). Medida e quantidade são informadas na solicitação de compra; o fornecedor é escolhido numa lista com quem fornece aquele insumo. A seção "Compras e empenho de substratos" passa a se chamar **Substratos**. Fornecedores e Insumos ficam só em Cadastros (saíram de Compras para não repetir). A tela de Insumos não mostra fornecedor: mostra um botão por grupo, que abre o que há dentro (separado por tipo), e uma busca por nome ou código.
**Consequências:** tabelas `grupos_insumo` e `insumo_fornecedores`; `insumos` perde fornecedor, código, prazo, pagamento, frete e ficha técnica, que passam para a ligação (migração 20261222100000). 172 cadastros viraram 123 em 13 grupos de trabalho, lista conferida em `docs/porte/insumos-reestruturacao.md`. Papéis não foram juntados nem renomeados.
**Pendente:** regra dos papéis (Júlio e Compras); cadastro e edição de insumos e ligações na tela; solicitação de compra.
**Motivo:** o mesmo material aparecia várias vezes (um por fornecedor e por medida), o que dificultava achar e comprar.

## D-031 · 22/12/2026 · Pedro
**Decisão:** Compras passa a ter **solicitações de compra**, um produto por solicitação. Menu: Solicitações (acompanhar), Substratos (pedir insumo para a produção, escolhido no cadastro) e Facilities (pedir peças e manutenção da empresa, descritas em texto). Campos: produto, quantidade, unidade, medida, tem O.S.? (sim/não e número), prioridade (baixa, média, alta, urgente), data ideal na fábrica e observação sem limite. Antes de enviar, um resumo pede confirmação.
**Status, em sequência:** Aguardando aprovação → Em andamento → Aguardando pagamento → Aguardando chegada → Finalizado, mais Cancelado. Datas gravadas pelo banco: abertura, aprovação (ao entrar em andamento), finalização e cancelamento.
**Quem faz o quê:** quem abriu vê as suas, edita e cancela só enquanto aguarda aprovação; gestor e administrador veem todas; Compras vê todas, muda o status um passo por vez, informa o fornecedor ao passar para Aguardando pagamento e pode cancelar. Depois disso o fornecedor não muda (nem Financeiro no pagamento, nem Almoxarifado na chegada; migração 20261222130000). Junto com o fornecedor, Compras informa o **valor total da compra** (já cotado), que o Financeiro usa no pagamento; também fica travado (migração 20261222150000; as solicitações de teste nº 4 a 6, finalizadas antes, ficaram sem valor). Quando a loja não é fornecedor cadastrado (ex.: Mercado Livre), Compras escolhe "Outros" e digita onde comprou, com a mesma trava (migração 20261222140000). A lista abre em "Todas", mostra o número da O.S., tem cabeçalho cinza-escuro (token `tabela-cabecalho`) e abre a solicitação ao clicar em qualquer parte da linha. Enquanto não houver setores de usuário, "Compras" é o administrador; depois, o setor `compras`. Regras no banco (gatilho e RLS), migração 20261222120000.
**Pendente:** ao mover para Finalizado, o Almoxarifado dará entrada do item no estoque de insumos (estoque ainda não construído); Financeiro e Almoxarifado movendo os status deles quando houver setores de usuário; vários produtos por solicitação (Pedro avaliando); ligar o número da O.S. à tabela de O.S. quando existir; entrada e saída de insumos.
**Motivo:** organizar as compras da fábrica com responsável, prazo e histórico de cada pedido.

## D-032 · 22/12/2026 · Pedro
**Decisão:** o valor das compras é restrito. Só veem o valor o administrador e quem é do setor **PCP, Compras ou Financeiro** com cargo de **coordenação para cima** (papel gestor). Os demais veem a solicitação sem o valor.
**Consequências:** a coluna `valor_total` de `solicitacoes_compra` não é lida pela tabela por nenhum usuário; quem pode lê pela função `valores_solicitacoes_compra` (migração 20261222160000). Coluna nova nessa tabela precisa entrar no GRANT de colunas. Setores esperados com os identificadores `pcp`, `compras` e `financeiro`; enquanto não houver setores de usuário, só o administrador vê (e hoje todos são administradores, D-024).
**Motivo:** proteger a imagem financeira da empresa e evitar comentários sobre valores de compra.

## D-033 · 22/12/2026 · Pedro
**Decisão:** Compras ganha a tela **Pagamentos**: tudo que está em "Aguardando pagamento", na **ordem de pagamento** definida por PCP ou Compras (0 paga primeiro, depois 1, 2…; ajustada com setas de subir e descer ou digitando o número; vários itens podem ter o mesmo número; sem ordem vai para o fim; empate pela data ideal). O Financeiro vê a lista para saber o que pagar primeiro.
**Acesso:** só PCP, Compras e Financeiro (e administrador) abrem a tela e veem essas solicitações; só PCP e Compras mudam a ordem, e só enquanto aguarda pagamento. O valor segue a D-032 (coordenação para cima). Regras no banco: migração 20261222200000.
**Pendente:** esconder o item "Pagamentos" do menu para quem não tem acesso (hoje a tela mostra "Acesso restrito"); setores `pcp`, `compras` e `financeiro` a cadastrar.
**Motivo:** o Financeiro saber o que pagar primeiro quando o material é urgente.

## D-034 · 22/12/2026 · Pedro
**Decisão:** o orçamento portado do S1 sai do sistema para entrar um **novo sistema de orçamentos**, preparado por Pedro em outra conversa do Claude. O Júlio liberou a área.
**Consequências:** retirados a lista e a tela de orçamento, o motor de cálculo (`orcamento-calc`), o markup divisor, a alocação de máquinas na tela do orçamento e os 3 PDFs do orçamento; a seção Comercial › Orçamentos mostra "Em construção"; os botões "Gerar orçamento"/"Orçamento" da S.O.D. foram tirados. Ficam: a tabela `orcamentos` (vazia em 22/12/2026), a leitura dela para o Gerenciamento de Contas, `brl`/`parseQuantities` (`src/lib/s1/formatos.ts`), o catálogo antigo de substratos para S.O.D. antigas (`substratos-legado.ts`), Pedidos e a S.O.D. Pontos de encaixe do novo sistema: `docs/13-estado-do-sistema.md`.
**Motivo:** substituir a lógica de orçamento pela versão nova, sem quebrar Contas, Pedidos e S.O.D.

## D-035 · 22/12/2026 · Pedro
**Decisão:** entra o **novo sistema de orçamentos**: o cálculo do sistema de orçamentos da gráfica (o CUSTO.EXE em FoxPro, passado para a web em dez/2026), com o mesmo resultado, e **todos os preços e parâmetros editáveis** em Cadastros › Orçamentos: hora, acerto e chapa de cada máquina, velocidade por faixa de folhas, mão de obra (colagem, dobragem, guilhotina, gofragem, carreto…), tintas, vernizes, plásticos, embalagens e o mark-up padrão. Os impostos são uma **lista de encargos** (nome e %), para trocar PIS/COFINS por IBS/CBS sem mudar o sistema. Cada orçamento guarda o próprio mark-up e pode ser ajustado sozinho.
**Como funciona:** Comercial › Orçamentos lista os orçamentos e os itens de S.O.D. prontos para orçar; o orçamento abre em `/comercial/orcamentos/<S.O.D.>?item=<item>` já preenchido pela ficha técnica (substrato, aproveitamento, cores, quantidades, acabamentos). Um item pode ter vários componentes (custos somam, mark-up uma vez, carreto uma vez). Tem várias quantidades, avisos de item com custo zero, preço por milheiro, preço negociado com o lucro que sobra e situação (rascunho, enviado, aprovado, perdido com motivo). Grava na tabela `orcamentos` (uma linha por item), que continua alimentando o Gerenciamento de Contas. Os botões "Gerar orçamento" e "Orçamento" voltaram para a S.O.D.
**Consequências:** tabelas `orcamento_parametros`, `orcamento_faixas`, `orcamento_materiais` e `orcamento_configuracao`; `orcamentos` ganha `numero`, `situacao` e `motivo_perda` (migração 20261222210000). Lê quem trabalha com S.O.D. ou Cadastros; grava preço quem tem Cadastros; toda alteração de preço vai para a auditoria. O papel vem de `substratos` (R$/kg). Como o repositório é público, a migração cria os preços **zerados**: os valores reais são carregados direto no banco e mantidos pela tela. Motor em `src/lib/orcamento/motor.ts`, conferido contra o sistema da gráfica em 40 orçamentos reais e 2.000 sorteados sem nenhuma diferença (os testes do repositório usam preços fictícios). Detalhes em `docs/14-orcamento-grafica.md`.
**Pendente:** ~~PDF do orçamento para o cliente~~ (feito); quem pode mudar o mark-up de um orçamento (hoje qualquer um que orça; no sistema antigo havia senha); levar o preço aprovado para o pedido; ~~ligar as etapas ao cadastro de `equipamentos`~~ (D-036); importar os 21.936 orçamentos do sistema antigo como histórico; confirmar o valor da colagem manual (`*08`, no antigo "colagem automática especial") e os percentuais de impostos.
**Motivo:** levar para o sistema novo o orçamento que a gráfica usa hoje, sem mudar preço, e deixar a equipe ajustar preços e impostos sem depender de programação.

---

## D-036 · 22/12/2026 · Pedro
**Decisão:** cada etapa do orçamento roda numa **máquina do cadastro `equipamentos`**, que passa a ser o cadastro único de máquinas. No orçamento, cada componente mostra em que máquina vai cada etapa (impressão, corte e vinco, relevo, hot stamping e colagem), com **velocidade, custo-hora, acerto e ferramenta (chapa, faca, clichê) editáveis só naquele orçamento**. O custo-hora é **só da máquina** (sem operador; a mão de obra do operador será cadastrada depois). O custo-hora inicial é o da "Relação de máquinas" (KBA R$ 301, bicolor R$ 96, corte e vinco R$ 63, hot R$ 53…). A velocidade segue as **faixas por tiragem de cada máquina**; sem faixa, vale a produtividade do cadastro, que é a referência (a planilha não substitui as velocidades já cadastradas). A **colagem continua cobrada por cartucho**; a coladeira escolhida é só informativa. As perdas da máquina (produção e acerto) podem ser em %, folhas ou cartuchos.
**Como funciona:** Cadastros › Orçamentos ganhou a aba Máquinas (velocidade, conta em folhas ou cartuchos, custo-hora, cores por passada e a máquina sugerida de cada etapa), que grava no mesmo `equipamentos` de Cadastros › Equipamentos, e a aba Velocidades por tiragem passou a ser por máquina. No orçamento, o campo mudado fica destacado, não é sobrescrito pelo cadastro ("Recalcular preços" respeita) e volta ao cadastro com "Usar valores do cadastro". A tela avisa quando a folha impressa não cabe nas medidas da máquina e quando a máquina está sem custo-hora ou velocidade. O relatório interno em PDF lista as máquinas.
**Consequências:** migração 20261222230000: `equipamentos` ganha `unidade_produtividade`, `cores_por_passada`, perdas com unidade e `updated_at`, com auditoria; recebe os dados da planilha onde estavam vazios e 8 máquinas que faltavam (soldas, ilhós, fita cantoneira, chapinhas, montagem manual). `orcamento_faixas` passa a ter `equipamento_id` no lugar de `maquina`; as faixas de hot, corte e vinco e relevo da bicolor saem (eram ligadas à impressora). `orcamento_configuracao.maquinas_padrao`. Saem de `orcamento_parametros` os custos-hora e as cores por passada. Os preços dos orçamentos novos caem, sobretudo na bicolor (hora de R$ 500 para R$ 96). O custo-hora não vai para o repositório (público): é carregado direto no banco.
**Pendente:** mão de obra do operador por hora (o tempo de acerto é do operador); usar as perdas da máquina na quebra do orçamento; dimensionar a colagem pela hora da coladeira, se a equipe quiser.
**Motivo:** quem orça escolhe a máquina e ajusta velocidade, hora e acerto ali mesmo, com um cadastro de máquinas só para o sistema todo.

---

## Prompt padrão de fim de conversa

> Registre as atualizações desta conversa nos documentos da pasta `contexto/` do Projeto: novas decisões em 01-decisoes.md, avanços em 02-roadmap-e-status.md, novos termos em 03-glossario.md, mudanças de equipe em 00-equipe-e-personas.md, infraestrutura em 04-infraestrutura.md, módulos em 06-mapa-modulos.md e pendências em 09-pendencias.md. Leia cada documento antes de alterar e indique meu nome como autor.
