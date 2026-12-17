# Sidebar

Navegação principal do sistema, agrupada pelos quatro módulos.

## Partes
- `fp-sidebar`: largura `sidebar-largura` (248px), fundo `sidebar` (verde muito escuro no claro), logo branca no topo.
- `fp-nav-grupo`: nome do módulo em maiúsculas.
- Item ativo: `aria-current="page"`, fundo `sidebar-accent` e um quadrado laranja de 6px à direita (eco do símbolo).

## O que você fornece
A lista de módulos e telas que o perfil do usuário pode ver (permissões por setor), e a tela atual.

## Regras
- Use `formapack-logo-branco.svg` aqui; nunca a logo colorida sobre o verde escuro.
- Telas que o perfil não acessa não aparecem (não mostre itens desabilitados).
- No terminal de chão de fábrica não há sidebar: a tela é o apontamento.
