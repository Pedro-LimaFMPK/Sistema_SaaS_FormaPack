import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/**
 * Frente B — Pedidos (Contas e Métricas: contas.registro.ts, D-028).
 * Orçamentos: o antigo orçamento do S1 foi retirado em 22/12/2026 (D-034); a seção
 * mostra "Em construção" até o novo sistema de orçamentos registrar a tela aqui.
 */
export default {
  secoes: {
    pedidos: lazy(() => import("./orcamentos-pedidos/TelaPedidos")),
  },
  detalhes: {
    pedidos: lazy(() => import("./orcamentos-pedidos/TelaPedido")),
  },
} satisfies RegistroModulo;
