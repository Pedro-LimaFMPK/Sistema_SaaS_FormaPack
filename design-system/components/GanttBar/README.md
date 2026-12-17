# GanttBar

Linha do tempo da programação: uma linha por máquina, uma barra por O.S., colorida pelo status.

## Partes
- `fp-gantt`: grade com coluna de máquinas (nome + setor) e trilho com divisões por hora.
- `fp-bar` + `fp-bar-{aguardando|setup|producao|parada|concluida}`: barra de 32px, `radius-sm`, texto `status-on` (ou `status-setup-on` no setup).
- `is-atrasada`: anel `destructive` em volta da barra.
- `fp-agora`: linha vertical laranja (`marca-laranja`) marcando o horário atual.

## O que você fornece
Máquinas (do cadastro de equipamentos), início e fim de cada O.S., status, se está atrasada; escala de tempo (hora, turno, dia).

## Regras
- Texto da barra: número curto da O.S. primeiro, produto depois; corta com reticências.
- Setup é uma barra própria, antes da produção, para o tempo de acerto aparecer.
- Atraso é anel, não cor de preenchimento: a barra continua mostrando o status real.
- Arrastar uma barra: `shadow-md` enquanto se move.
