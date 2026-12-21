import { lazy } from "react";
import type { RegistroModulo } from "@/telas/registro";

/** Configurações — usuários, setores e auditoria (porte de /configuracoes do S2). */
export default {
  secoes: {
    usuarios: lazy(() => import("./s2/TelaUsuarios")),
    setores: lazy(() => import("./s2/TelaSetores")),
    auditoria: lazy(() => import("./s2/TelaAuditoria")),
  },
} satisfies RegistroModulo;
