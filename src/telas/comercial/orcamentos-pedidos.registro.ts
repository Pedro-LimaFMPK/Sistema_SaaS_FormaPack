import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Frente B — Orçamentos, Pedidos, Gerenciamento de contas e Métricas comerciais. */
export default {
  secoes: {
    orcamentos: lazy(() => import("./orcamentos-pedidos/TelaOrcamentos")),
    pedidos: lazy(() => import("./orcamentos-pedidos/TelaPedidos")),
    contas: lazy(() => import("./orcamentos-pedidos/TelaContas")),
    metricas: lazy(() => import("./orcamentos-pedidos/TelaMetricas")),
  },
  detalhes: {
    orcamentos: lazy(() => import("./orcamentos-pedidos/TelaOrcamento")),
    pedidos: lazy(() => import("./orcamentos-pedidos/TelaPedido")),
  },
} satisfies RegistroModulo;
