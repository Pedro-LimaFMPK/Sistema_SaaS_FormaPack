# Porte da Produção (Frente C) — S1 formapackorc

Telas do S1 trazidas para o sistema novo com o design system (tokens, Lucide,
status com palavra). A lógica é a do legado; mudanças estão listadas abaixo.

## Telas

| S1 (legado) | Sistema novo |
| --- | --- |
| `/f8-dashboard` | `/producao/pre-impressao` (Dashboard F8, Criar F8 Manual, importar CSV, Nova F8 Conjugada) |
| `/ficha-f8/$id` (e `?view=client`) | `/producao/pre-impressao/<id>` (e `?view=client`) |
| PDF SRA3 da F8 e lote ZIP | mesma ficha (`f8-pdf.ts`, JSZip) — QR agora gerado no navegador |
| `AprovacaoArteButton` | botão na ficha F8 + selo no dashboard (tempo real) |
| `/aprovar-arte/$token` | `/aprovar-arte/$token` (público, sem login) |
| `/f8-view/$id` | `/f8-view/<token ou id>` (público, sem login) |
| `/pcp` e `/pcp/ordens` | `/producao/pcp` (cartões + Ordens de Produção com subelementos e anexos) |
| `/catalogo-facas` + FormaFinder | `/producao/catalogo-facas` |
| `/tv-dashboard` | `/producao/tv-pcp` (tela cheia) |
| `/hub-os` | `/producao/hub-os` |
| `/estoque` | `/estoque/controle` |
| `/f8-producao`, `/pcp/metricas` | eram só "em breve" no S1: `f8-producao` fica com o quadro "Em construção" e Métricas aparece como "Em preparação" no PCP |

Seções novas em `src/lib/modulos.ts` (Produção, grupo "Planejamento e apoio"):
`catalogo-facas`, `f8-producao`, `hub-os`, `tv-pcp`.

## Banco (`supabase/migrations/20261219030000_producao.sql`)
- `facas` (colunas do S1), `buscar_facas_grupos`, `search_formafinder_tools`, FK da F8 conjugada e trigger `validate_f8_conjugada`.
- `op_subelementos`, `op_anexos` (PCP).
- `aprovacoes_arte` (+ `origem` portal/interna, `criado_por`), `aprovacoes_comentarios`, realtime.
- `f8_links` (token longo do QR da F8 pública).
- Buckets privados `system-assets` e `plantas-tecnicas`.
- RLS: leitura por quem trabalha com S.O.D. (`pode_trabalhar_solicitacoes`), escrita por quem acessa Produção; comentários e decisões do portal só pelo servidor, depois de validar o token.

## Defeitos do S1 corrigidos (plano §5)
1. **Excluir no Dashboard F8 e na ficha apagava a S.O.D. inteira.** Agora `excluirF8Fn` limpa só a F8; a ficha manual (sem S.O.D. nem pedido) é apagada por inteiro.
2. **Aprovar/Reprovar na visão do cliente da ficha só mostrava mensagem.** Agora grava em `aprovacoes_arte` (origem `interna`, validador = usuário logado), exige comentário para reprovar e dispara o e-mail.

## Segurança (plano §4)
- TV do PCP: no S1 a função não pedia login; agora exige login e acesso ao módulo Produção. Sem `MONDAY_API_TOKEN`, a TV mostra o aviso.
- F8 pública: no S1 abria pelo ID da S.O.D. (fácil de adivinhar). O QR novo leva um token de 64 caracteres (`f8_links`); o QR antigo por ID continua abrindo. A leitura usa `service_role` só no servidor e devolve apenas os dados de conferência, com links assinados (12 h).
- QR Code gerado no navegador (`qrcode`), sem enviar o link para api.qrserver.com.
- FormaFinder: troca o gateway de IA do Lovable pela API da Anthropic (`claude-sonnet-5-5`), chamada do servidor com `ANTHROPIC_API_KEY`; a busca no acervo roda com o usuário logado (RLS), não com `service_role`.
- Resend: remetente vem de `RESEND_FROM` (sem valor padrão); sem as variáveis a decisão é gravada e o e-mail não sai (log no servidor).
- Busca de facas soltas: o texto é limpo antes de entrar no filtro do PostgREST.
- PDFs da F8 usam as fontes embutidas do jsPDF (nada carregado do Lovable).

## Melhorias pequenas
- Ordens de Produção: o produto da O.P. também é achado pela chave `item::componente` da F8 (no S1, com chaves nesse formato, a O.P. mostrava o nome do componente no lugar do produto).
- TV do PCP no fundo branco do chão de fábrica (D-016), com botão de sair.
- Visualizador F8 do chão de fábrica no fundo branco (era escuro no S1).

## Fora desta etapa
- Dados de facas: o catálogo começa vazio até a equipe liberar o acervo (D-011). Tela, busca, cadastro e FormaFinder já funcionam.
- F8 Produção, HUB O.S. (além do atalho para a TV), Métricas/Programação do PCP e Estoque de produtos prontos: no S1 eram só telas "em breve"; vieram iguais.
- "Utilizar este molde em Nova S.O.D." grava o molde (`formapack:molde-selecionado`) e abre `/comercial/sod`; o pré-preenchimento depende da tela da Frente A ler `takeMolde()`.

## Variáveis de ambiente
`RESEND_API_KEY`, `RESEND_FROM`, `APROVACAO_NOTIFY_EMAILS`, `ANTHROPIC_API_KEY`, `MONDAY_API_TOKEN`, `MONDAY_PCP_WORKSPACE_ID` (ver `.env.example`).

> **Atualização 21/12/2026:** a TV do PCP lê os pedidos do sistema (D-025, sem Monday) e o aviso por e-mail da aprovação de arte foi retirado (D-026).
