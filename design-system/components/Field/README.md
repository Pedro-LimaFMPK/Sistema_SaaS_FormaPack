# Field

Campo de formulário com rótulo, controle e texto de ajuda ou erro.

## Partes
- `fp-label`: estilo `rotulo` (12px, maiúsculas, espaçado). Sempre visível: placeholder não substitui rótulo.
- `fp-input` / `fp-select`: altura `alvo-toque`, borda `input`, `radius-md`.
- `fp-help`: estilo `small` em `muted-foreground`. Em erro, a classe `is-erro` no `fp-field` pinta borda e ajuda com `destructive`.

## O que você fornece
O `<label class="fp-field">` envolvendo rótulo, controle e ajuda; o valor; a mensagem de erro (frase que diz como corrigir, não só "Campo inválido").

## Regras
- Números (quantidade, medidas em mm, preço) em `fp-num` (números tabulares) e alinhados à direita em tabelas.
- Unidades no rótulo ou como sufixo: "Largura (mm)".
- Em telas de chão de fábrica evite digitação: use botões grandes, leitura de QR Code e listas de escolha.
