import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Frente D — telas do S2 (controledevigencias) no módulo Financeiro/Administrativo. */
export default {
  secoes: {
    faturamento: lazy(() => import("./s2/faturamento/TelaFaturamento")),
  },
  detalhes: {},
} satisfies RegistroModulo;
