import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Telas do Estoque portadas do S1 (formapackorc). */
export default {
  secoes: {
    controle: lazy(() => import("./s1/TelaEstoque")),
  },
} satisfies RegistroModulo;
