import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Frente A — S.O.D.: manutenção dos anexos do Storage (S1 /cadastros, aba Manutenção). */
export default {
  secoes: {
    "manutencao-anexos": lazy(() => import("./sod/TelaManutencaoAnexos")),
  },
} satisfies RegistroModulo;
