import { db } from "./db";
import {
  findNotaDuplicada,
  normalizeNumeroNfKey,
  onlyDigits,
  type NotaIdentidade,
} from "./faturamento";

export type NotaExistente = {
  id: string;
  numero_nf: string;
  chave_acesso: string | null;
  empresa_emissora: string | null;
  cnpj_emissor: string;
  tipo_nota: string;
  status_nota: string | null;
};

const COLS = "id, numero_nf, chave_acesso, empresa_emissora, cnpj_emissor, tipo_nota, status_nota";

/** Postgres unique-violation code, raised when two saves race past the lookup below. */
export const UNIQUE_VIOLATION = "23505";

/**
 * Looks up an already-registered invoice with the same chave_acesso or the same
 * number (ignoring leading zeros) + issuer + type. `ignoreId` skips the invoice being edited.
 */
export async function buscarNotaDuplicada(
  candidate: NotaIdentidade,
  ignoreId?: string | null,
): Promise<NotaExistente | null> {
  const found: NotaExistente[] = [];

  const chave = onlyDigits(candidate.chave_acesso);
  if (chave) {
    const { data, error } = await db()
      .from("faturamento_notas")
      .select(COLS)
      .eq("chave_acesso", chave);
    if (error) throw error;
    found.push(...(data ?? []));
  }

  const numero = (candidate.numero_nf ?? "").trim();
  if (numero) {
    const key = normalizeNumeroNfKey(numero).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const { data, error } = await db()
      .from("faturamento_notas")
      .select(COLS)
      .filter("numero_nf", "match", `^\\s*0*${key}\\s*$`);
    if (error) throw error;
    found.push(...(data ?? []));
  }

  return findNotaDuplicada(candidate, found, ignoreId);
}
