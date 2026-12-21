import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Estoque — produtos e extrato Kardex do S2. */
export default {
  secoes: {
    itens: lazy(() => import("./s2/TelaItens")),
  },
} satisfies RegistroModulo;
