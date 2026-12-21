import { MODO_PREVIA } from "@/lib/previa";
import { registrarAuditoriaFn } from "./auditoria.functions";
import type { AcaoAuditoria } from "./configuracoes";

export type { AcaoAuditoria };

/**
 * Registra uma ação na auditoria. Nunca lança erro: a auditoria não pode
 * quebrar a operação do usuário (S2 logAudit).
 */
export async function logAudit(acao: AcaoAuditoria, entidade: string, texto?: string | null) {
  if (MODO_PREVIA) return;
  try {
    await registrarAuditoriaFn({ data: { acao, entidade, texto: texto ?? null } });
  } catch {
    /* auditoria silenciosa */
  }
}
