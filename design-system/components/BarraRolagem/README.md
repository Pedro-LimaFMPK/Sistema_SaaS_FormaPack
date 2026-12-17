# BarraRolagem

Barra de rolagem fina e discreta para páginas, tabelas, menus e a barra lateral: trilho em `scrollbar-track`, alça em pílula em `scrollbar-thumb`.

## Partes
- Espessura `barra-rolagem` (8px); a alça tem 2px de folga para o trilho, então aparece com 4px e engrossa visualmente em hover (`scrollbar-thumb-hover`).
- Alça com `radius-full`; sem setas nas pontas.
- Dentro da `sidebar`: trilho na cor da própria barra lateral e alça em `scrollbar-sidebar-thumb`.

## O que você fornece
Nada além do contêiner: o estilo é global em `bundle.css`. Para uma área com rolagem própria use `fp-rolagem` (`overflow: auto` e rolagem que não "vaza" para a página).

## Regras
- A página rola inteira; tabelas e listas longas rolam dentro do cartão com o cabeçalho fixo.
- Nunca esconda a barra de rolagem: ela mostra que há mais conteúdo.
- Chrome, Edge e Safari usam a espessura exata; o Firefox usa a versão fina do próprio navegador com as mesmas cores.
- No terminal de chão de fábrica evite rolagem: tudo cabe na tela.
