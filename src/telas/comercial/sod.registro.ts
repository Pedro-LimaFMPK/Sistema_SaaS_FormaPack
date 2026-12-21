import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Frente A — S.O.D. (porte do S1: /solicitacoes, /nova, /solicitacao/$id, /repeticao/nova). */
export default {
  secoes: {
    sod: lazy(() => import("./sod/TelaListaSod")),
    "sod-nova": lazy(() => import("./sod/TelaNovaSod")),
    repeticao: lazy(() => import("./sod/TelaRepeticao")),
  },
  detalhes: {
    sod: lazy(() => import("./sod/TelaDetalheSod")),
  },
} satisfies RegistroModulo;
