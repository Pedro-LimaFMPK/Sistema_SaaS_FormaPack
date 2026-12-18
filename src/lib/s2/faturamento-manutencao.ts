import { db } from "./db";
import { isClienteSemNome, isNotaDuplicada, onlyDigits, type FaturamentoNota } from "./faturamento";

/** Pause between public CNPJ lookups, so the free service does not block the caller. */
export const INTERVALO_CONSULTA_CNPJ_MS = 450;

type NotaNome = Pick<FaturamentoNota, "id" | "cliente_nome" | "cliente_cnpj">;

/** Client CNPJ (14 digits) of an invoice, read from its own field or from the placeholder name. */
export function cnpjClienteDaNota(
  nota: Pick<NotaNome, "cliente_nome" | "cliente_cnpj">,
): string | null {
  const doCampo = onlyDigits(nota.cliente_cnpj);
  if (doCampo.length === 14) return doCampo;
  const doNome = onlyDigits(nota.cliente_nome);
  return doNome.length === 14 ? doNome : null;
}

/** Invoices without a real client name, grouped by client CNPJ; the rest cannot be looked up. */
export function agruparNotasSemNome(notas: NotaNome[]): {
  porCnpj: Map<string, string[]>;
  semCnpj: number;
  total: number;
} {
  const porCnpj = new Map<string, string[]>();
  let semCnpj = 0;
  let total = 0;
  for (const nota of notas) {
    if (!isClienteSemNome(nota.cliente_nome)) continue;
    total += 1;
    const cnpj = cnpjClienteDaNota(nota);
    if (!cnpj) {
      semCnpj += 1;
      continue;
    }
    porCnpj.set(cnpj, [...(porCnpj.get(cnpj) ?? []), nota.id]);
  }
  return { porCnpj, semCnpj, total };
}

type NotaGrupo = Pick<
  FaturamentoNota,
  | "id"
  | "numero_nf"
  | "tipo_nota"
  | "cnpj_emissor"
  | "empresa_emissora"
  | "status_nota"
  | "banco_id"
  | "criado_em"
> & { chave_acesso?: string | null };

/**
 * Groups of invoices that are the same one under the duplicate rule (same chave_acesso, or
 * number ignoring leading zeros + issuer + type). Same number from different issuers is not
 * a duplicate. In each group the first invoice is the one to keep: a cancelled one wins
 * (cancellation is never undone), then the one with a bank, then the oldest.
 */
export function agruparNotasDuplicadas<T extends NotaGrupo>(notas: T[]): T[][] {
  const grupos: T[][] = [];
  for (const nota of notas) {
    const grupo = grupos.find((g) => g.some((n) => isNotaDuplicada(nota, n)));
    if (grupo) grupo.push(nota);
    else grupos.push([nota]);
  }
  const peso = (n: T) => (n.status_nota === "Cancelada" ? 0 : n.banco_id ? 1 : 2);
  return grupos
    .filter((g) => g.length > 1)
    .map((g) => [...g].sort((a, b) => peso(a) - peso(b) || a.criado_em.localeCompare(b.criado_em)));
}

/** Fields that identify or date an invoice, never copied from a duplicate. */
const CAMPOS_FIXOS_UNIFICACAO = new Set([
  "id",
  "numero_nf",
  "tipo_nota",
  "cnpj_emissor",
  "status_nota",
  "categoria_operacao",
  "criado_em",
  "updated_at",
]);

const semValor = (v: unknown) =>
  v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

/**
 * What the kept invoice receives from its duplicates: only fields it has empty (bank, files,
 * client, dates...), and a real client name in place of a placeholder. Filled values stay.
 */
export function montarUnificacaoNota(
  manter: Record<string, unknown>,
  duplicadas: Record<string, unknown>[],
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const outra of duplicadas) {
    for (const [campo, valor] of Object.entries(outra)) {
      if (CAMPOS_FIXOS_UNIFICACAO.has(campo) || semValor(valor) || campo in patch) continue;
      const atual = manter[campo];
      const nomeMelhor =
        campo === "cliente_nome" &&
        isClienteSemNome(atual as string | null) &&
        !isClienteSemNome(valor as string);
      if (semValor(atual) || nomeMelhor) patch[campo] = valor;
    }
  }
  return patch;
}

/** Razão Social from the public BrasilAPI; null when the CNPJ is unknown or the service fails. */
export async function consultarRazaoSocial(
  cnpj: string,
  buscar: typeof fetch = fetch,
  esperar: (ms: number) => Promise<void> = pausa,
): Promise<string | null> {
  for (let tentativa = 0; tentativa < 2; tentativa += 1) {
    let res: Response;
    try {
      res = await buscar(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
    } catch {
      return null;
    }
    if (res.status === 429 && tentativa === 0) {
      await esperar(3000);
      continue;
    }
    if (!res.ok) return null;
    const corpo = (await res.json().catch(() => null)) as { razao_social?: unknown } | null;
    const razao = typeof corpo?.razao_social === "string" ? corpo.razao_social.trim() : "";
    return razao || null;
  }
  return null;
}

function pausa(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type ResultadoManutencao = {
  notasAtualizadas: number;
  cnpjsNaoEncontrados: string[];
  notasSemCnpj: number;
  duplicadasUnificadas: number;
};

const LOTE_IDS = 100;

/**
 * Fills the client name of every invoice that lacks one (registered clients first, then the
 * public CNPJ lookup, one request at a time) and merges duplicated invoices into one.
 * Runs with the signed-in user's own permissions.
 */
export async function executarManutencaoNotas(opcoes: {
  notas: (NotaNome & NotaGrupo)[];
  clientesPorCnpj: Map<string, string>;
  onProgresso?: (feitos: number, total: number) => void;
}): Promise<ResultadoManutencao> {
  const { notas, clientesPorCnpj, onProgresso } = opcoes;
  const resultado: ResultadoManutencao = {
    notasAtualizadas: 0,
    cnpjsNaoEncontrados: [],
    notasSemCnpj: 0,
    duplicadasUnificadas: 0,
  };

  // 1. Duplicates first, so a name is not looked up for an invoice about to be removed.
  const removidas = new Set<string>();
  for (const grupo of agruparNotasDuplicadas(notas)) {
    const ids = grupo.map((n) => n.id);
    const { data, error } = await db().from("faturamento_notas").select("*").in("id", ids);
    if (error) throw error;
    const completas = new Map((data ?? []).map((n) => [n.id, n as Record<string, unknown>]));
    const manterId = ids[0];
    const manter = manterId ? completas.get(manterId) : undefined;
    const outras = ids
      .slice(1)
      .map((id) => completas.get(id))
      .filter((n): n is Record<string, unknown> => n !== undefined);
    if (!manterId || !manter || outras.length === 0) continue;

    const { chave_acesso: chave, ...patch } = montarUnificacaoNota(manter, outras);
    if (Object.keys(patch).length > 0) {
      const { error: upErr } = await db()
        .from("faturamento_notas")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", manterId);
      if (upErr) throw upErr;
    }
    const outrasIds = outras.map((n) => String(n["id"]));
    const { error: delErr } = await db().from("faturamento_notas").delete().in("id", outrasIds);
    if (delErr) throw delErr;
    // The access key is unique, so it moves only after its duplicate is gone.
    if (chave) {
      const { error: chErr } = await db()
        .from("faturamento_notas")
        .update({ chave_acesso: String(chave) })
        .eq("id", manterId);
      if (chErr) throw chErr;
    }
    for (const id of outrasIds) removidas.add(id);
    resultado.duplicadasUnificadas += outrasIds.length;
  }

  // 2. Client names.
  const { porCnpj, semCnpj } = agruparNotasSemNome(notas.filter((n) => !removidas.has(n.id)));
  resultado.notasSemCnpj = semCnpj;
  const cnpjs = Array.from(porCnpj.keys());
  let consultouApi = false;
  for (const [i, cnpj] of cnpjs.entries()) {
    onProgresso?.(i, cnpjs.length);
    let nome = clientesPorCnpj.get(cnpj) ?? null;
    if (!nome) {
      if (consultouApi) await pausa(INTERVALO_CONSULTA_CNPJ_MS);
      consultouApi = true;
      nome = await consultarRazaoSocial(cnpj);
    }
    if (!nome) {
      resultado.cnpjsNaoEncontrados.push(cnpj);
      continue;
    }
    const ids = porCnpj.get(cnpj) ?? [];
    for (let ini = 0; ini < ids.length; ini += LOTE_IDS) {
      const lote = ids.slice(ini, ini + LOTE_IDS);
      const { error } = await db()
        .from("faturamento_notas")
        .update({ cliente_nome: nome, updated_at: new Date().toISOString() })
        .in("id", lote);
      if (error) throw error;
      resultado.notasAtualizadas += lote.length;
    }
  }
  onProgresso?.(cnpjs.length, cnpjs.length);
  return resultado;
}
