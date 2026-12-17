# AjusteRaios

Simulador para testar o raio dos cantos ao vivo: arraste o controle e botões, campos, selos, cartões e barras do Gantt mudam na hora.

## Como funciona
- O controle vai de 0 a 20px e aplica o mesmo valor a `radius-none`, `radius-sm`, `radius-md` e `radius-lg` (o sistema usa os quatro iguais). `radius-full` não muda: pílulas e círculos continuam redondos.
- "Do sistema" volta ao valor gravado nos tokens; "Reto" (0) e "Arredondado" (12px) são atalhos para comparar.
- É só uma simulação dentro deste cartão. Para gravar, altere os tokens de raio em Cantos: todos os componentes do design system leem esses tokens e mudam juntos.

## O que você fornece
Nada: o cartão já traz as amostras. Para incluir outro componente na comparação, coloque-o em `.fp-ajuste-amostras`.
