import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Telas da Produção portadas do S1 (formapackorc). */
export default {
  secoes: {
    "pre-impressao": lazy(() => import("./s1/TelaF8Dashboard")),
  },
  detalhes: {
    "pre-impressao": lazy(() => import("./s1/FichaF8")),
  },
} satisfies RegistroModulo;
