# Porte da S.O.D. (frente A)

Porte das telas de S.O.D. do S1 (formapackorc) para o sistema novo. As funcionalidades são as mesmas do legado; o layout segue o design system (`docs/10-design-system.md`).

## Telas

| S1 (legado) | Sistema novo |
|---|---|
| `/solicitacoes` (Histórico de Solicitações) | `/comercial/sod` (aceita `?q=` e `?status=a,b`) |
| `/historico-sod` (só redirecionava para `/solicitacoes`) | `/comercial/sod` |
| `/nova` (Nova Solicitação) | `/comercial/sod-nova` |
| `/solicitacao/$id` (Edição de SOD) | `/comercial/sod/<id>` |
| `/repeticao/nova` (Novo Item de Repetição) | `/comercial/repeticao` |
| `/cadastros`, aba Manutenção (anexos do Storage) | `/cadastros/manutencao-anexos` |

Links para outras frentes: orçamento em `/comercial/orcamentos/<id>?item=<itemId>` e pedido em `/comercial/pedidos/<id>` (frente B).

Código: `src/telas/comercial/sod/` (telas, componentes e `regras.ts` com as regras puras e testes), `src/telas/cadastros/sod/`, `src/lib/s1/monday-sod*.ts` e `src/lib/s1/storage-recovery.*`.

## Integrações

- **Monday:** `MONDAY_API_TOKEN` (obrigatório para o envio) e `MONDAY_BOARD_ID` (opcional; padrão é o quadro do S1), lidos só no servidor. Sem o token, a ação avisa que a integração não está configurada; a S.O.D. é salva do mesmo jeito.
- **PDF da S.O.D.:** fontes Noto Sans em `public/fonts` (licença OFL em `public/fonts/OFL.txt`).
- **Anexos:** bucket privado `request-files`, sempre por link assinado.

## Defeitos do legado corrigidos

1. **Item de repetição nunca salvava.** O S1 exigia o "Número do Pedido", mas o campo é bloqueado ("Gerado automaticamente ao salvar"). A exigência saiu. A tela também não tinha link no menu: agora tem seção própria e botão no histórico.
2. **Papel especial do cadastro.** O S1 testava papel especial pelo id fixo (`papel-especial…`), mas os substratos vêm do banco pelo nome; o campo do detalhe nunca aparecia e a validação bloqueava. Agora a regra é pelo nome (`isPapelEspecial`), e a mesma validação vale na edição da S.O.D. aberta.
3. **Acabamentos do cadastro (`novo:`)** não contavam no aviso de configuração incompleta. Agora contam.
4. **Monday sem token** lançava "Serviço indisponível". Agora aparece uma mensagem clara e o resto funciona. Na Nova S.O.D., se o Monday falhar depois de salvar, a tela avisa e vai para o detalhe (no S1 ficava na tela e reenviar criava uma S.O.D. duplicada).
5. **Anexos no Monday** iam como URL pública. Agora vai o nome do arquivo e a S.O.D. onde ele está.
6. **Varredura de anexos** (usa a chave `service_role` e regrava as S.O.D.) podia ser disparada por qualquer usuário logado. Agora só o administrador (`eh_admin`).
7. **Gravação a cada tecla** nos campos de texto da engenharia e nos dados do cliente do detalhe. Agora grava 600 ms depois da última alteração.
8. **Componente principal da engenharia** vinha com um substrato padrão errado (busca aproximada). Agora vem do substrato escolhido na embalagem.

## Decisões

- O confete do envio (canvas-confetti) foi omitido (decorativo).
- O FormaFinder (busca por IA na lista) e o "molde" do Catálogo de Facas na Nova S.O.D. ficaram fora: são da frente de Produção/IA e as facas ainda não entram (CLAUDE.md).
- A seleção de aprovação e de responsável usa select nativo com a palavra do status (não só a cor).

## Pendências

- O número do pedido / Guia O.P. do item de repetição é gerado pelo banco no S1; no banco novo isso é da frente B (Pedidos). Até lá o pedido de repetição fica salvo sem número.
- Nada foi testado contra o banco da nuvem nem contra o Monday real.

> **Atualização 21/12/2026 (D-025):** o envio ao Monday foi retirado. A S.O.D. é só salva no sistema.
