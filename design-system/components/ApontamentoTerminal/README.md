# ApontamentoTerminal

Tela de apontamento que o operador vê depois de ler o QR Code da O.S.: entrada, saída e ocorrências com um toque.

## Partes
- Setor (`chao-titulo`), número da O.S. (`chao-numero`, 64px, legível a 2 m) e status.
- Dados da O.S. em `chao-corpo` (22px) com números tabulares; barra de progresso em `primary`.
- Ações em `BotaoSimbolo` (círculos de 96px com símbolo e rótulo embaixo), só as válidas para o status atual, na ordem fixa definida em `BotaoSimbolo`.

## O que você fornece
Setor do terminal, O.S. lida, status atual, meta e quantidade feita, e as ações válidas para o status (a tabela de status → ações está em `BotaoSimbolo`).

## Regras
- Tema claro sempre (ambiente iluminado); contraste mínimo 4,5:1 já garantido pelos tokens.
- Alvos de toque ≥ `alvo-toque-chao` com `space-3` entre eles: operador de luva.
- Nada de digitação livre: ocorrência abre uma lista de motivos em botões grandes.
- Confirme cada ação com retorno visível (status muda na hora) e permita desfazer por alguns segundos.
