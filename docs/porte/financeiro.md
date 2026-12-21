# Porte — Financeiro/Administrativo (frente D, S2 "controledevigencias")

## Telas

| Legado (S2) | Sistema novo | Arquivos |
|---|---|---|
| `/faturamento` | `/financeiro/faturamento` | `src/telas/financeiro/s2/faturamento/` |
| `/romaneios` | `/financeiro/etiquetas-romaneios` (aba Romaneios) | `src/telas/financeiro/s2/romaneios/TelaRomaneios.tsx` |
| `/etiquetas` | `/financeiro/etiquetas-romaneios` (aba Etiquetas personalizadas) | `src/telas/financeiro/s2/romaneios/EtiquetasAvulsas.tsx` |
| `/documentos` | `/financeiro/documentos` | `src/telas/financeiro/s2/documentos/TelaDocumentos.tsx` |
| `/documentos/novo` | `/financeiro/documentos/novo` (detalhe com id `novo`) | `src/telas/financeiro/s2/documentos/TelaNovoDocumento.tsx` |
| `/planner` | `/financeiro/vencimentos` (seção nova em `modulos.ts`) | `src/telas/financeiro/s2/documentos/TelaPlanner.tsx` |
| API `POST /api/public/receber-nota-fiscal` | igual | `src/routes/api/public/receber-nota-fiscal.ts` |
| API `POST /api/public/notas-fiscais` | igual | `src/routes/api/public/notas-fiscais.ts` |

Regras de negócio do S2 em `src/lib/s2/` (faturamento, relatório, manutenção, duplicidade,
reenvio, Nota Já XML, bancos, romaneios, documentos), com os testes do S2 portados.
`src/telas/financeiro/s2/ui.tsx` tem a seleção (sobre `SelectNativo`), caixa de marcação,
liga/desliga, progresso e confirmação com a API do shadcn usada no legado, desenhados com
os tokens do sistema novo.

## Banco (migrações)

- `20261219040000_financeiro.sql`: `bancos_faturamento`, `faturamento_notas` (estrutura do S2,
  índices de duplicidade normalizados), `issuers`, `documents`, `document_versions`,
  `document_subitems`; funções `pode_acessar_financeiro()`, `pode_ver_romaneios()`,
  `pode_gerir_romaneios()`; gatilho `auditar_faturamento_nota` (toda gravação em nota fiscal
  vai para `auditoria`, inclusive da integração, com `origem` = integração/usuário);
  buckets privados `faturamento-documentos` e `documentos`.
- `20261219060000_romaneios.sql` (roda **depois** da migração 05 da frente E, que cria
  `delivery_receipts`/`delivery_receipt_items`): numeração ROM-001… (gatilho
  `delivery_receipts_numero` e padrão), número único, FK `issuer_id → issuers`,
  `updated_at`, políticas de gravação, tabela + gatilho `historico_movimentacao_itens`
  (como no S2, leitura só admin) e a função `salvar_romaneio()` (romaneio + itens numa
  transação).

Acesso: tudo do Financeiro por `pode_acessar_modulo('financeiro') or eh_admin()`. Romaneios:
leitura por Financeiro, Expedição e Comercial; gravação por Financeiro e Expedição. Emissores:
leitura também por Expedição/Comercial (aparecem no romaneio). Bucket `documentos`: logos
(`logotipos/`) e canhotos de romaneio (`romaneios/`) também para quem vê/grava romaneios.

### Tabelas compartilhadas com a frente E

`delivery_requests`, `delivery_receipts`, `delivery_receipt_items`, `products` e o bucket
`notas-fiscais` são **criados pela frente E** (20261219050000). A frente D não os cria; a API
`notas-fiscais` grava em `delivery_requests` com service_role. A frente E deixou a gravação
de romaneios e o histórico de itens para a frente D (migração 06 acima).

## Variáveis de ambiente (`.env.example`, seção "Frente D — Financeiro")

- `FATURAMENTO_API_KEY` — obrigatória para `receber-nota-fiscal` (cabeçalho `x-api-key`).
- `APPS_SCRIPT_API_TOKEN` — obrigatória para `notas-fiscais` (cabeçalho `x-api-token`).
- Usam também `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (só servidor).

## Defeitos corrigidos

1. `receber-nota-fiscal` aceitava a chave fixa `formapack-faturamento-2026` quando
   `FATURAMENTO_API_KEY` faltava. Agora sem a variável responde 503 e a chave é comparada em
   tempo constante (`src/lib/s2/chave-api.ts`). Mesmo tratamento para o token de `notas-fiscais`.
2. Buckets privados com link assinado (o S2 não criava os buckets em migração).
3. Notas fiscais: leitura antes era de "admin/faturamento/diretoria" por nome de setor; agora
   pelo módulo Financeiro, e toda inclusão/alteração/exclusão fica em `auditoria` (LGPD).
4. Romaneio: a edição apagava os itens e depois inseria os novos em chamadas separadas; se a
   inserção falhasse o romaneio ficava sem itens. Agora `salvar_romaneio()` faz tudo numa
   transação.
5. Documentos: "Excluir documento" apagava direto do menu; agora pede confirmação.

## Decisões e o que ficou de fora

- Cotações e avaliação de fornecedor (abas do detalhe do documento) e Produtos/Kardex são da
  frente E/Compras. No romaneio o item é digitado (sem seletor de produto; `product_id` fica nulo).
- Cadastro rápido de cliente dentro do romaneio foi retirado: clientes são o cadastro mestre
  (Cadastros → Clientes). O romaneio busca clientes por nome/razão social/CNPJ/código e aceita
  recebedor digitado. O cadastro mestre guarda o endereço de entrega em uma linha, que vai para
  o campo de logradouro; CEP preenche os demais pelo ViaCEP.
- Bancos: no S2 só Financeiro/Admin via bancos; agora quem tem o módulo Financeiro (a tela já
  exige o módulo). Exclusão de banco só admin.
- O relatório de e-mail (`faturamento-report.ts`) e os impressos (`impressao.ts`) usam cores
  em CSS inline (cliente de e-mail / janela de impressão): exceções no `verificar-tokens`.
- Logística, Motorista, Assinados, Solicitações de entrega e Configurações: frente E.
