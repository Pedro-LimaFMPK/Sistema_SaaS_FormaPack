import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Telas da Produção portadas do S1 (formapackorc). */
export default {
  secoes: {
    "pre-impressao": lazy(() => import("./s1/TelaF8Dashboard")),
    pcp: lazy(() => import("./s1/TelaPcp")),
    "catalogo-facas": lazy(() => import("./s1/TelaCatalogoFacas")),
    "hub-os": lazy(() => import("./s1/TelaHubOs")),
    "tv-pcp": lazy(() => import("./s1/TelaTvPcp")),
  },
  detalhes: {
    "pre-impressao": lazy(() => import("./s1/FichaF8")),
  },
} satisfies RegistroModulo;
