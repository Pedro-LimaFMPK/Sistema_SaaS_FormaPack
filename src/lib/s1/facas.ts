// =============================================================================
// FORMAPACK — Catálogo de Facas (FormaFinder) — porte do S1 (src/lib/facas.ts).
// Tabela `facas`. Um Conjunto (faca mestra) agrupa N componentes pelo campo
// `faca_mestra_id`. Leitura e escrita pelo cliente do navegador, sob RLS.
// =============================================================================

import { supabase } from "@/lib/supabase/client";
import { CATEGORIES, type CategoryId, type ModelId } from "./pricing";

export interface FacaRow {
  total_poses?: number | null;
  id: string;
  produto: string;
  referencia: string | null;
  numero: string | null;
  cliente: string | null;
  l: number | null;
  a: number | null;
  p: number | null;
  ativo: string | null;
  pdf: string | null;
  categoria: string | null;
  tipo_componente: string | null;
  faca_mestra_id: string | null;
  verificacao_fisica: boolean | null;
}

export interface FacaGrupo {
  mestraId: string;
  produto: string;
  categoria: string | null;
  cliente: string | null;
  numero: string | null;
  referencia: string | null;
  largura: number;
  altura: number;
  profundidade: number;
  componentes: number;
  auditadas: number;
}

export const TIPOS_COMPONENTE = [
  "Único",
  "Tampa",
  "Base",
  "Berço",
  "Luva",
  "Gaveta",
  "Forro/Estrutural",
  "Conjunto Completo",
] as const;

export type TipoComponente = (typeof TIPOS_COMPONENTE)[number];
export type FiltroAuditoria = "todas" | "auditadas" | "pendentes";

export interface BuscaFacaParams {
  largura?: number;
  altura?: number;
  profundidade?: number;
  toleranciaMm: number;
  /** Rótulo da categoria como gravado no banco (ex.: "Caixa Rígida") ou "todas" */
  categoria?: string;
  texto?: string;
  auditoria?: FiltroAuditoria;
  page: number;
  pageSize: number;
}

export interface BuscaFacaResultado {
  grupos: FacaGrupo[];
  total: number;
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

export async function buscarFacas(p: BuscaFacaParams): Promise<BuscaFacaResultado> {
  const { data, error } = await supabase().rpc("buscar_facas_grupos", {
    p_l: p.largura && p.largura > 0 ? p.largura : null,
    p_a: p.altura && p.altura > 0 ? p.altura : null,
    p_p: p.profundidade && p.profundidade > 0 ? p.profundidade : null,
    p_tol: p.toleranciaMm,
    p_categoria: !p.categoria || p.categoria === "todas" ? null : p.categoria,
    p_texto: p.texto?.trim() ? p.texto.trim() : null,
    p_auditoria: !p.auditoria || p.auditoria === "todas" ? null : p.auditoria,
    p_limit: p.pageSize,
    p_offset: (p.page - 1) * p.pageSize,
  });
  if (error) throw error;
  const rows = (data ?? []) as Array<Record<string, unknown>>;
  return {
    total: rows.length > 0 ? Number(rows[0]!["total_grupos"]) : 0,
    grupos: rows.map((r) => ({
      mestraId: String(r["mestra_id"]),
      produto: (r["produto"] as string) ?? "Sem nome",
      categoria: (r["categoria"] as string) ?? null,
      cliente: (r["cliente"] as string) ?? null,
      numero: (r["numero"] as string) ?? null,
      referencia: (r["referencia"] as string) ?? null,
      largura: num(r["l"]),
      altura: num(r["a"]),
      profundidade: num(r["p"]),
      componentes: Number(r["componentes"] ?? 0),
      auditadas: Number(r["auditadas"] ?? 0),
    })),
  };
}

export const FACA_COLS =
  "id, produto, referencia, numero, cliente, l, a, p, ativo, pdf, categoria, tipo_componente, faca_mestra_id, verificacao_fisica, total_poses";

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Peças (componentes) de um conjunto pelo faca_mestra_id (texto exato). */
export async function listarComponentes(mestraId: string): Promise<FacaRow[]> {
  const sb = supabase();
  const { data, error } = await sb
    .from("facas")
    .select(FACA_COLS)
    .eq("faca_mestra_id", mestraId)
    .order("tipo_componente", { ascending: true });
  if (error) throw error;
  const rows = (data ?? []) as FacaRow[];
  if (rows.length > 0) return rows;
  // Faca solta: o "mestraId" é o próprio id do registro.
  if (!isUuid(mestraId)) return [];
  const { data: single, error: e2 } = await sb.from("facas").select(FACA_COLS).eq("id", mestraId).maybeSingle();
  if (e2) throw e2;
  return single ? [single as FacaRow] : [];
}

export interface FacaInput {
  total_poses?: number | null;
  produto: string;
  cliente?: string | null;
  referencia?: string | null;
  numero?: string | null;
  categoria?: string | null;
  tipo_componente?: string | null;
  l?: number | null;
  a?: number | null;
  p?: number | null;
  ativo?: string | null;
  pdf?: string | null;
}

export async function atualizarFaca(id: string, input: Partial<FacaInput>): Promise<void> {
  const { error } = await supabase().from("facas").update(input).eq("id", id);
  if (error) throw error;
}

export async function criarFaca(input: FacaInput): Promise<FacaRow> {
  const { data, error } = await supabase().from("facas").insert(input).select(FACA_COLS).single();
  if (error) throw error;
  return data as FacaRow;
}

export async function excluirFaca(id: string): Promise<void> {
  const { error } = await supabase().from("facas").delete().eq("id", id);
  if (error) throw error;
}

// Plantas técnicas (PDF vetor / .ai) — bucket privado `plantas-tecnicas`
export const PLANTAS_BUCKET = "plantas-tecnicas";

function safeName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

/** Envia a planta técnica e grava o caminho no campo `pdf` da faca. */
export async function uploadPlantaTecnica(facaId: string, file: File): Promise<string> {
  const path = `${facaId}/${Date.now()}-${safeName(file.name)}`;
  const { error } = await supabase()
    .storage.from(PLANTAS_BUCKET)
    .upload(path, file, { upsert: true, contentType: file.type || undefined });
  if (error) throw error;
  await atualizarFaca(facaId, { pdf: path });
  return path;
}

/** Link temporário (7 dias) da planta para o representante compartilhar. */
export async function linkPlantaTecnica(pathOrUrl: string): Promise<string> {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const { data, error } = await supabase()
    .storage.from(PLANTAS_BUCKET)
    .createSignedUrl(pathOrUrl, 60 * 60 * 24 * 7);
  if (error || !data?.signedUrl) throw error ?? new Error("Falha ao gerar link.");
  return data.signedUrl;
}

/** Remove da busca os caracteres que mudam o filtro do PostgREST (vírgula, parênteses…). */
export function textoBuscaSeguro(texto: string): string {
  return texto.replace(/[,()*%\\:."']/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** Facas por texto, para o fluxo de vinculação de conjunto. */
export async function buscarFacasSoltas(texto: string): Promise<FacaRow[]> {
  const t = textoBuscaSeguro(texto);
  if (!t) return [];
  const { data, error } = await supabase()
    .from("facas")
    .select(FACA_COLS)
    .or(`produto.ilike.%${t}%,referencia.ilike.%${t}%,numero.ilike.%${t}%,cliente.ilike.%${t}%`)
    .limit(30);
  if (error) throw error;
  return (data ?? []) as FacaRow[];
}

export async function confirmarNoEstoque(id: string) {
  const { error } = await supabase().from("facas").update({ verificacao_fisica: true }).eq("id", id);
  if (error) throw error;
}

export async function marcarNaoEncontrada(id: string) {
  const { error } = await supabase().from("facas").delete().eq("id", id);
  if (error) throw error;
}

/** Agrupa várias facas sob um mesmo faca_mestra_id, definindo o tipo de cada peça. */
export async function vincularConjunto(mestraId: string, pecas: { id: string; tipo: string }[]) {
  for (const peca of pecas) {
    const { error } = await supabase()
      .from("facas")
      .update({ faca_mestra_id: mestraId, tipo_componente: peca.tipo })
      .eq("id", peca.id);
    if (error) throw error;
  }
}

// Reuso de molde → pré-carregamento da tela de Nova S.O.D.
export const MOLDE_STORAGE_KEY = "formapack:molde-selecionado";

export interface MoldePrefillItem {
  nomeProduto: string;
  modelId: ModelId;
  width: number;
  height: number;
  length: number;
  codigoItem?: string;
}

export interface MoldePrefill {
  categoria: CategoryId;
  nome: string;
  items: MoldePrefillItem[];
}

const CATEGORIA_POR_LABEL: Record<string, CategoryId> = Object.fromEntries(
  CATEGORIES.map((c) => [c.label.toLowerCase(), c.id]),
) as Record<string, CategoryId>;

export function categoriaIdFromLabel(label: string | null | undefined): CategoryId {
  if (!label) return "outros";
  return CATEGORIA_POR_LABEL[label.toLowerCase()] ?? "outros";
}

const MODELO_PADRAO: Record<CategoryId, ModelId> = {
  "caixa-rigida": "rigida-tampa-base",
  cartucho: "cartucho-simples",
  "food-box": "food-click",
  sacolas: "sacola-padrao",
  outros: "outros-tags",
};

export function grupoToPrefill(grupo: FacaGrupo, componentes: FacaRow[]): MoldePrefill {
  const categoria = categoriaIdFromLabel(grupo.categoria);
  const modelId = MODELO_PADRAO[categoria];
  const pecas = componentes.length > 0 ? componentes : [];
  return {
    categoria,
    nome: grupo.produto,
    items:
      pecas.length > 0
        ? pecas.map((c) => ({
            nomeProduto:
              pecas.length > 1 && c.tipo_componente && c.tipo_componente !== "Único"
                ? `${grupo.produto} — ${c.tipo_componente}`
                : grupo.produto,
            modelId,
            width: num(c.l),
            height: num(c.a),
            length: num(c.p),
            codigoItem: c.numero ?? c.referencia ?? undefined,
          }))
        : [
            {
              nomeProduto: grupo.produto,
              modelId,
              width: grupo.largura,
              height: grupo.altura,
              length: grupo.profundidade,
              codigoItem: grupo.numero ?? grupo.referencia ?? undefined,
            },
          ],
  };
}

export function storeMolde(prefill: MoldePrefill) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(MOLDE_STORAGE_KEY, JSON.stringify(prefill));
}

export function takeMolde(): MoldePrefill | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(MOLDE_STORAGE_KEY);
  if (!raw) return null;
  sessionStorage.removeItem(MOLDE_STORAGE_KEY);
  try {
    return JSON.parse(raw) as MoldePrefill;
  } catch {
    return null;
  }
}
