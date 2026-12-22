import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/**
 * Frente B — Pedidos (Contas e Métricas: contas.registro.ts, D-028).
 * Orçamentos: novo sistema de orçamentos da gráfica (D-035), no lugar do orçamento
 * do S1 retirado em 22/12/2026 (D-034). Lista em /comercial/orcamentos e o orçamento
 * de um item em /comercial/orcamentos/<id da S.O.D.>?item=<item>.
 */
export default {
  secoes: {
    pedidos: lazy(() => import("./orcamentos-pedidos/TelaPedidos")),
    orcamentos: lazy(() => import("./orcamentos-pedidos/TelaOrcamentos")),
  },
  detalhes: {
    pedidos: lazy(() => import("./orcamentos-pedidos/TelaPedido")),
    orcamentos: lazy(() => import("./orcamentos-pedidos/TelaOrcamento")),
  },
} satisfies RegistroModulo;
