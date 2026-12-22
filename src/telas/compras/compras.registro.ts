import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Compras (D-029, D-030). Facilities e Substratos ainda sem tela. */
export default {
  secoes: {
    fornecedores: lazy(() => import("./TelaFornecedoresCompras")),
    insumos: lazy(() => import("./TelaInsumosCompras")),
  },
} satisfies RegistroModulo;
