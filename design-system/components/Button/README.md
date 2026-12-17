# Button

Botão de ação, em seis variantes e três tamanhos; uma ação `primary` por tela.

## Variantes
| Classe | Quando usar |
|---|---|
| `fp-btn-primary` | A ação principal da tela (Salvar, Confirmar, Iniciar). Verde da marca. |
| `fp-btn-destaque` | Chamada para criar algo novo ou abrir o leitor de QR Code ("Novo orçamento", "Ler QR Code"). No máximo uma por tela, e nunca ao lado de outro `destaque`. |
| `fp-btn-secondary` | Ação de apoio com peso (Duplicar, Exportar). |
| `fp-btn-outline` | Cancelar, Voltar, ações neutras. |
| `fp-btn-ghost` | Ações em barras de ferramentas e dentro de tabelas. |
| `fp-btn-destructive` | Excluir, cancelar O.S. Sempre pede confirmação. |

## Tamanhos
- Padrão: altura `alvo-toque` (40px), texto `body`.
- `fp-btn-sm`: 32px, para filtros e tabelas densas. Não use em telas de toque.
- `fp-btn-chao`: altura `alvo-toque-chao` (72px), texto `chao-botao` em maiúsculas, `radius-lg`. Só no terminal de chão de fábrica, nas telas de confirmação (quantidade, motivo de ocorrência); as ações do operador usam `BotaoSimbolo`.

## O que você fornece
Um `<button>` com a classe base `fp-btn` + uma variante; o rótulo; `disabled` quando a ação não está disponível (e um texto de ajuda dizendo por quê).

## Regras
- Peso do texto: Helvetica Bold em `primary`, `destaque`, `destructive` e `fp-btn-chao`; Helvetica Regular em `secondary`, `outline` e `ghost`.
- Rótulo começa com verbo, em caixa de frase: "Salvar orçamento", não "SALVAR" nem "Orçamento salvo". Exceção: `fp-btn-chao`, em maiúsculas.
- Ícone (Lucide, `icone-md`) à esquerda do rótulo, nunca sozinho sem `aria-label`.
- Foco: anel `ring` de 2px com folga de 2px; não remova.
- Em shadcn: `primary` → `variant="default"`; `destaque` é uma variante nova a adicionar no `buttonVariants`.
