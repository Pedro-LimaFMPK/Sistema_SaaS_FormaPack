import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Frente D — telas do S2 (controledevigencias) no módulo Financeiro/Administrativo. */
export default {
  secoes: {
    faturamento: lazy(() => import("./s2/faturamento/TelaFaturamento")),
    "etiquetas-romaneios": lazy(() => import("./s2/romaneios/TelaEtiquetasRomaneios")),
    documentos: lazy(() => import("./s2/documentos/TelaDocumentos")),
    vencimentos: lazy(() => import("./s2/documentos/TelaPlanner")),
  },
  detalhes: {
    // /financeiro/documentos/novo
    documentos: lazy(() => import("./s2/documentos/TelaNovoDocumento")),
  },
} satisfies RegistroModulo;
