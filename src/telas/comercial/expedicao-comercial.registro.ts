import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Comercial — previsões de entrega (tela /comercial do S2). */
export default {
  secoes: {
    "previsao-entrega": lazy(() => import("./s2/TelaPrevisoesEntrega")),
  },
  detalhes: {
    "previsao-entrega": lazy(() => import("@/telas/expedicao/s2/TelaSolicitacao")),
  },
} satisfies RegistroModulo;
