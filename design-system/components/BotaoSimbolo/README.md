# BotaoSimbolo

Botão redondo com símbolo universal de controle (iniciar, pausar, próxima etapa, finalizar, ocorrência) para o operador agir sem ler: é o botão do terminal de chão de fábrica.

## Símbolos e cores
| Classe | Símbolo | Ação | Cor do círculo |
|---|---|---|---|
| `fp-simbolo-iniciar` | ▶ triângulo | Iniciar setup ou produção | `status-producao` (azul) |
| `fp-simbolo-pausar` | ❚❚ duas barras | Pausar (intervalo, troca de turno) | `status-setup` (âmbar) |
| `fp-simbolo-proxima` | ▶❚ triângulo + barra | Encerrar o setup e passar para a produção, ou passar a O.S. para o próximo setor | contorno `foreground` |
| `fp-simbolo-finalizar` | ✓ visto | Finalizar a O.S. neste setor | `status-concluida` (verde) |
| `fp-simbolo-ocorrencia` | ! exclamação | Registrar parada ou problema | `destructive` (vermelho) |

Os desenhos são SVG inline de 24×24 com `fill: currentColor`; copie-os da prévia.

## Tamanhos
- Padrão: círculo de 96px (`alvo-toque-chao` + `space-6`), símbolo de 44px, rótulo de 18px em maiúsculas embaixo. Terminal de chão de fábrica.
- `fp-simbolo-sm`: círculo de `alvo-toque` (40px), sem rótulo visível, com `aria-label` e `title`. Escritório: barra de ações do Gantt, linha da lista de O.S.

## O que você fornece
O `<button class="fp-simbolo fp-simbolo-{ação}">` com o círculo, o SVG do símbolo e o rótulo; quais ações valem para o status atual da O.S.

## Regras
- **O rótulo fica.** O símbolo é lido primeiro, a palavra tira a dúvida. Parada de máquina é sempre Ocorrência; o visto é só Finalizar.
- **A cor do círculo é a cor do status que a ação produz:** Iniciar leva a "Em produção" (azul), Finalizar leva a "Concluída" (verde), Ocorrência leva a "Parada" (vermelho). O operador vê no botão a mesma cor que vai aparecer no selo e no Gantt.
- Mostre só as ações válidas para o status, na ordem fixa da tabela (da esquerda para a direita), para o mesmo botão estar sempre no mesmo lugar:
  - Aguardando → Iniciar.
  - Em setup → Próxima etapa, Ocorrência.
  - Em produção → Pausar, Ocorrência, Finalizar.
  - Pausada → Iniciar, Finalizar.
  - Parada → Iniciar (retomar), Finalizar.
- O símbolo de Iniciar substitui o de Pausar no mesmo lugar quando a O.S. está pausada.
- Finalizar e Ocorrência pedem confirmação em tela cheia (Finalizar: quantidade boa e refugo; Ocorrência: lista de motivos).
- Cores planas, sem brilho nem degradê: o círculo inteiro tem de passar 3:1 com o fundo.
