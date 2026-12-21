/**
 * Porte de S1 src/lib/storage-recovery.functions.ts.
 * Correção de segurança: no S1 qualquer usuário logado disparava a varredura,
 * que usa a chave service_role e regrava todas as S.O.D.; aqui só administrador.
 */
import { createServerFn } from "@tanstack/react-start";
import { exigirLogin } from "@/lib/supabase/middleware";

export const reconcileStorageFn = createServerFn({ method: "POST" })
  .middleware([exigirLogin])
  .inputValidator((d: { offset?: number; limit?: number }) => ({
    offset: Math.max(0, Number(d?.offset) || 0),
    limit: Math.min(50, Math.max(1, Number(d?.limit) || 10)),
  }))
  .handler(async ({ data, context }) => {
    const { data: admin, error } = await context.supabase.rpc("eh_admin");
    if (error || admin !== true) {
      throw new Error("Só o administrador pode verificar e reconectar os anexos.");
    }
    const { reconcileBatch, countRequests } = await import("./storage-recovery.server");
    const [total, r] = await Promise.all([countRequests(), reconcileBatch(data.offset, data.limit)]);
    return { total, ...r };
  });
