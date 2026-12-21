import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Expedição — porte do S2 (logística, rotas, motorista e assinados). */
export default {
  secoes: {
    entregas: lazy(() => import("./s2/TelaLogistica")),
    rotas: lazy(() => import("./s2/TelaRotas")),
    motorista: lazy(() => import("./s2/TelaMotorista")),
    assinados: lazy(() => import("./s2/TelaAssinados")),
  },
  detalhes: {
    entregas: lazy(() => import("./s2/TelaSolicitacao")),
  },
} satisfies RegistroModulo;
