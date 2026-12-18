import { MODO_PREVIA } from "@/lib/previa";
import { supabase } from "@/lib/supabase/client";

/** Ações registradas na auditoria (as mesmas do S2). */
export type AcaoAuditoria = "CRIOU" | "EDITOU" | "EXCLUIU" | "DESATIVOU" | "REATIVOU";

/**
 * Grava a ação na `auditoria` do sistema novo (função `registrar_auditoria`,
 * que usa sempre o usuário logado). Nunca lança erro: a auditoria não pode
 * quebrar a operação do usuário. Porte de S2 src/lib/audit.ts (logAudit).
 */
export async function logAudit(acao: AcaoAuditoria, entidade: string, detalhes?: string | null) {
  if (MODO_PREVIA) return;
  try {
    await supabase().rpc("registrar_auditoria", {
      _acao: acao,
      _entidade: entidade,
      _detalhes: detalhes ? { texto: detalhes } : {},
    });
  } catch {
    /* auditoria silenciosa */
  }
}
