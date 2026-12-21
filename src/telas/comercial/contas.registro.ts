import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Gerenciamento de Contas (D-028): overview e dossiê da marca (/comercial/contas/<marca>). */
export default {
  secoes: {
    contas: lazy(() => import("./contas/TelaContas")),
  },
  detalhes: {
    contas: lazy(() => import("./contas/TelaConta")),
  },
} satisfies RegistroModulo;
