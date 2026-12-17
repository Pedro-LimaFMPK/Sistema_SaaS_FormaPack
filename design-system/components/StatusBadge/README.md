# StatusBadge

Selo com o status de uma O.S. ou etapa: sempre com a palavra, nunca só a cor.

## Status
| Classe | Status | Marcador |
|---|---|---|
| `fp-status-aguardando` | Aguardando | círculo vazado |
| `fp-status-setup` | Em setup (preparação de máquina) | círculo |
| `fp-status-producao` | Em produção | círculo |
| `fp-status-parada` | Parada / ocorrência | losango |
| `fp-status-concluida` | Concluída | círculo |

`fp-atraso` é um aviso à parte (não é um status): a O.S. pode estar "Em produção" e atrasada ao mesmo tempo.

## O que você fornece
O texto do status (as cinco palavras acima, sem variações) e a classe correspondente.

## Regras
- A palavra é obrigatória: verde e vermelho se confundem para quem tem daltonismo. O marcador de forma (vazado, losango) reforça.
- Mesmas cores das barras do Gantt (`status-*`), dos gráficos e do terminal de apontamento.
- Não use o laranja da marca para status: laranja é marca e foco, não alerta.
