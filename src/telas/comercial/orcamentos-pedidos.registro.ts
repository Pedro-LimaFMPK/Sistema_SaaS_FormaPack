import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Frente B — Orçamentos e Pedidos (Contas e Métricas: contas.registro.ts, D-028). */
export default {
  secoes: {
    orcamentos: lazy(() => import("./orcamentos-pedidos/TelaOrcamentos")),
    pedidos: lazy(() => import("./orcamentos-pedidos/TelaPedidos")),
  },
  detalhes: {
    orcamentos: lazy(() => import("./orcamentos-pedidos/TelaOrcamento")),
    pedidos: lazy(() => import("./orcamentos-pedidos/TelaPedido")),
  },
} satisfies RegistroModulo;
