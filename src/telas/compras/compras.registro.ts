import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Compras — cotações e avaliação de fornecedores (S2). */
export default {
  secoes: {
    cotacoes: lazy(() => import("./s2/TelaCotacoes")),
  },
} satisfies RegistroModulo;
