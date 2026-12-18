import { createCsrfMiddleware, createStart } from "@tanstack/react-start";
import { anexarSessao } from "@/lib/supabase/middleware";

// Definir este arquivo desliga o CSRF automático; ele é recolocado aqui para
// proteger as funções de servidor de chamadas de outros sites.
const csrf = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === "serverFn" });

export const startInstance = createStart(() => ({
  functionMiddleware: [anexarSessao],
  requestMiddleware: [csrf],
}));
