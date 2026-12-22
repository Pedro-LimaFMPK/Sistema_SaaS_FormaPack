# Estado do sistema — passagem para o novo sistema de orçamentos

> Escrito em 22/12/2026 pelo Claude, a pedido do Pedro, para outra conversa do Claude que vai subir o **novo sistema de orçamentos** neste repositório. Leia este documento inteiro antes de mexer no código. Depois, leia `CLAUDE.md` (regras do projeto) e `docs/01-decisoes.md` (decisões D-001 a D-034).

## 1. O que é o projeto

Sistema interno da **Formapack**, indústria gráfica de embalagens (caixas rígidas, cartuchos, sacolas, food box). Ele junta dois sistemas antigos feitos no Lovable:
- **S1 (formapackorc):** S.O.D., orçamento, pedidos, F8 e PCP.
- **S2 (controledevigencias):** acessos, faturamento, romaneios, logística e documentos.

As pessoas envolvidas:
- **Pedro Lima:** dono das decisões de produto nesta fase.
- **Júlio César:** fez o porte do Comercial e das outras frentes.
- **Daniela:** design system.

Idioma em tudo: português do Brasil. Isso vale para a interface, a documentação e as mensagens de commit.

## 2. Stack e onde roda

| Parte | O quê |
|---|---|
| App | **TanStack Start** (React 19, funções de servidor `createServerFn`), TanStack Router, React Query, Tailwind CSS 4, componentes shadcn/Radix |
| Banco | **Supabase** na nuvem, região São Paulo. Projeto `formapack-sistema-sp`, ref `lciisxshuygmkjluydhu`. Não existe Supabase local nem homologação (D-019). |
| Hospedagem | **Vercel**, projeto `sistema_saas_formapack`. Publica sozinha a cada push na `main` → `sistemasaasformapack.vercel.app`, protegido pelo login do time na Vercel. |
| Repositório | `github.com/Pedro-LimaFMPK/Sistema_SaaS_FormaPack`, branch `main`. ⚠️ O repositório está **público** e contém dados de clientes (`supabase/seed.sql`, `docs/dados/seeds/clientes.csv`). Pendente: torná-lo privado. **Não grave nenhuma chave no repositório.** |

**Comandos:**
- `npm run dev` abre a prévia em http://localhost:3000.
- Antes de cada push, rode: `npm run typecheck`, `npm run lint`, `npm test`, `npm run verificar-tokens` e `npm run build`.
- `npm run verificar-tokens` barra cor, fonte ou raio fixos no código. Tudo tem que vir dos tokens do design system (D-012 a D-018, `docs/10-design-system.md`).

**Variáveis de ambiente** (só os nomes; os valores ficam na Vercel e no `.env.local`, nunca no código):
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (navegador); `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (servidor)
- `SUPABASE_SERVICE_ROLE_KEY`: só em código de servidor.
- `ANTHROPIC_API_KEY`: usada pelo FormaFinder.
- `APP_URL`, `APPS_SCRIPT_API_TOKEN`
- `VITE_MODO_PREVIA`: prévia sem banco, lendo os CSV de `docs/dados/seeds`.

## 3. Como o código está organizado

- **Menu:** módulos e seções ficam em `src/lib/modulos.ts`.
- **Rotas genéricas:**
  - `/$modulo/$secao` mostra a tela da seção.
  - `/$modulo/$secao/$id` mostra um registro aberto.
- **Registro de telas:** cada módulo registra suas telas em `src/telas/<modulo>/*.registro.ts`. O formato é:

```ts
export default {
  secoes:   { slug: lazy(() => import("./Tela")) },        // /<modulo>/<slug>
  detalhes: { slug: lazy(() => import("./TelaDetalhe")) }, // /<modulo>/<slug>/<id>
} satisfies RegistroModulo;
```

  Uma seção sem tela registrada mostra "Em construção". A tela desenha a própria página com `<Pagina>`.
- **Componentes do design system:** ficam em `src/components/ds/`. Os principais são `DataTable` (aceita as opções `aoAbrirLinha` e `cabecalhoEscuro`), `Card`, `Field`, `DialogoFormulario`, `EstadoVazio`, `Selo` e `StatusBadge`. Os componentes de base estão em `src/components/ui/`.
- **Gravação no banco:** use `exigirBanco()` e `mensagemErro()` de `src/lib/gravacao.ts`. O acesso do usuário vem de `useAcesso()`, em `src/lib/acesso.ts`.
- **Migrações:** ficam em `supabase/migrations/AAAAMMDDhhmmss_nome.sql`.
  - Cada mudança no banco vira um arquivo novo e também é aplicada no projeto da nuvem.
  - Correção de dados entra como migração, nunca editando o seed.
  - **RLS ligado em todas as tabelas.** Buckets do Storage são privados, com links assinados.

## 4. Situação dos módulos (22/12/2026)

As telas dos dois sistemas antigos foram portadas em 21/12 pelo Júlio, com o Claude. **Elas ainda não foram testadas com dados reais.**

| Módulo | Situação |
|---|---|
| **Compras** | ✅ Fechado e validado pelo Pedro (D-029 a D-033). Detalhes na seção 6. |
| **Comercial** | Têm tela: S.O.D., Item de repetição, Pedidos, Gerenciamento de contas (D-028), Previsões de entrega e **Orçamentos (novo sistema, D-035)**. |
| **Expedição** | Têm tela: Entregas, Rotas, Motorista e Notas assinadas. |
| **Estoque** | Têm tela: Controle (do S1) e Itens/Kardex (do S2). Ainda não recebe os insumos de Compras. |
| **Financeiro** | Têm tela: Faturamento, Etiquetas e romaneios, Documentos e vencimentos. Faltam: Emissão de NF-e, Pagamentos e DHO/RH. |
| **Produção** | Têm tela: Pré-Impressão/F8, PCP, Catálogo de facas, HUB O.S. e TV do PCP. Faltam: F8 Produção, Almoxarifado, Qualidade e os 10 setores de chão de fábrica. |
| **Cadastros** | Todas as seções têm tela. Insumos foram reorganizados por grupo (D-030). |
| **Configurações** | Usuários, Setores e Auditoria têm tela. Os setores de usuário **ainda não estão cadastrados**: hoje todos os usuários são administradores (D-024, provisório). |

Para mais detalhes: as pendências estão em `docs/09-pendencias.md`, e o que foi portado de cada frente está em `docs/porte/`.

## 5. Orçamentos: o que saiu, o que ficou e onde encaixar o novo sistema

### Saiu (D-034)
- Tela e lista de orçamento: `TelaOrcamento.tsx`, `TelaOrcamentos.tsx`, `partes-orcamento.tsx` e `EquipamentosOrcamento.tsx`.
- Lógica de apoio da tela: `orcamento-tela.ts` e `orcamento-salvo.ts`.
- Motor de cálculo e markup: `src/lib/s1/orcamento-calc.ts`, `markup-divisor.ts` e `orcamento-interno-pdf.ts`, mais os testes deles.
- Os botões "Gerar orçamento" (em `src/telas/comercial/sod/TelaDetalheSod.tsx`) e "Orçamento" (em `TelaListaSod.tsx`). No lugar de cada botão ficou um comentário marcando onde ele volta.
- Quem quiser consultar o código antigo encontra no histórico do git, no commit anterior ao que registra a D-034.

### Ficou (outras partes dependem disso)
- **Tabela `orcamentos`** no banco, hoje **vazia**.
  - Colunas: `id`, `request_id` (id da S.O.D.), `item_id`, `entradas` jsonb, `resultados` jsonb, `quantidades` int[], `preco_unitario`, `preco_total`, `custo_industrial`, `atualizado_por`, `created_at`, `updated_at`.
  - Tem um registro por S.O.D. + item. O RLS usa `pode_trabalhar_solicitacoes()`.
- **Leitura para o Gerenciamento de Contas:**
  - A função `listarOrcamentosFn`, em `src/telas/comercial/orcamentos-pedidos/orcamentos.functions.ts`, lê os campos de resumo dessa tabela.
  - As métricas de Contas, em `carteira.ts`, contam os itens "com e sem orçamento" a partir dela.
  - **Se o novo sistema gravar em outro lugar, ajuste `listarOrcamentosFn` e o tipo `ResumoOrcamento`.**
- `brl()` e `parseQuantities()`, agora em `src/lib/s1/formatos.ts`. São usados por Pedidos, Contas e Representantes.
- O catálogo antigo de substratos, em `src/lib/s1/substratos-legado.ts`. Serve só para mostrar o nome do substrato em S.O.D. antigas.
- A alocação de máquinas por S.O.D.: coluna `requests.equipamentos_alocados`, RPC `save_request_equipamentos` e `saveRequestEquipmentFn`, em `src/lib/s1/requests.functions.ts`.

### Dados disponíveis para o orçamento
- **S.O.D.:** tabela `requests`, com os tipos em `src/lib/s1/requests.ts`.
  - Os itens ficam em `items` jsonb. Cada item tem a ficha técnica em `engineering`, com componentes, `substrateId`/`substratoNome`, faca e aproveitamento.
  - Um item pode ser orçado quando a ficha está concluída (`engineering.concluida`) ou quando tem componentes. A função `itensElegiveis()` está em `carteira.ts`.
- **Cadastros:**
  - `substratos`: valor e unidade de cobrança.
  - `acabamentos`: valor.
  - `equipamentos`: custo/hora e tempo de acerto **ainda não informados nos 29 equipamentos**. Está pendente no nome do Pedro.
  - `insumos`, `grupos_insumo` e `insumo_fornecedores` (D-030).
  - `clientes` e `representantes` (comissão, D-028).
- **Pedidos** (`TelaPedidos.tsx`, `TelaPedido.tsx` e `GeradorPedido.tsx`, em `src/telas/comercial/orcamentos-pedidos/`): o pedido é gerado a partir da S.O.D. e **não lê** a tabela `orcamentos`. Se o novo orçamento tiver que alimentar o preço do pedido, essa ligação ainda precisa ser feita.

> **Atualização 22/12/2026 (D-035):** o novo sistema de orçamentos já entrou nos pontos abaixo. Veja `docs/14-orcamento-grafica.md`.

### Onde encaixar
1. A tela vai na seção **Comercial › Orçamentos**, que já existe no menu com o slug `orcamentos` em `src/lib/modulos.ts`. Registre-a em `src/telas/comercial/orcamentos-pedidos.registro.ts`:
   - em `secoes.orcamentos` vai a lista;
   - em `detalhes.orcamentos` vai o orçamento aberto (`/comercial/orcamentos/<id>`).
2. Recoloque os botões da S.O.D. nos dois comentários marcados com D-034.
3. Siga o design system: tokens, Helvetica, raio de 15px e status sempre escrito por extenso. Valide no banco com RLS e gatilhos, não só na tela.
4. Registre a decisão nova em `docs/01-decisoes.md`. A próxima livre é a **D-035**.

## 6. Compras (fechado em 22/12/2026), para referência
- **Insumos (D-030):**
  - Um cadastro por material. O grupo pode ter um nível de tipo, como em Plastificação › BOPP › BOPP Fosco.
  - Os fornecedores de cada insumo ficam em `insumo_fornecedores`.
  - Papéis não foram mexidos.
  - O Hot Stamping é separado por fabricante: Crown, Kurz e MP do Brasil. A lista de códigos das bobinas ainda vai ser enviada por Compras.
- **Solicitações de compra (D-031):** tabela `solicitacoes_compra`, com um produto por solicitação.
  - Os status andam em sequência: Aguardando aprovação → Em andamento → Aguardando pagamento → Aguardando chegada → Finalizado. Também existe Cancelado.
  - O fornecedor (cadastrado ou "Outros", com nome digitado) e o valor são informados ao passar para Aguardando pagamento. Depois disso ficam travados.
  - As regras valem no banco, por gatilho e RLS.
- **Valor restrito (D-032):** a coluna `valor_total` não pode ser lida direto da tabela. Quem tem permissão lê pela função `valores_solicitacoes_compra`: administrador, ou papel gestor dos setores `pcp`, `compras` ou `financeiro`.
- **Pagamentos (D-033):** lista ordenada por `ordem_pagamento`, com 0 primeiro. Só PCP, Compras e Financeiro acessam, e só PCP e Compras mudam a ordem.

## 7. Cuidados
- **Não mexa sem combinar com o Pedro ou o Júlio:** em Compras (fechado) nem nos módulos de outras pessoas.
- **Mostre o plano antes de programar uma etapa** e espere a validação, como manda o `CLAUDE.md`.
- **Nunca grave chaves ou senhas no código.** A `service_role` só pode aparecer em código de servidor.
- **Respostas ao Pedro:** curtas e objetivas. Os detalhes vão para `docs/`.
- **Publicação:** o push na `main` publica direto na Vercel. Teste antes com `npm run build`.
