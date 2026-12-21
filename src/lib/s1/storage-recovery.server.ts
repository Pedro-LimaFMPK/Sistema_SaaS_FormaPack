/**
 * Porte de S1 src/lib/storage-recovery.server.ts (só servidor, usa service_role).
 * Varre os buckets e reconecta anexos de S.O.D./F8 cujo caminho salvo não existe
 * mais. A função de servidor que chama isto exige administrador.
 */
import { supabaseAdmin } from "@/lib/supabase/admin.server";
import {
  collectFileRefs,
  deepReplaceStrings,
  pickStorageMatch,
  type StorageObjectRef,
} from "./storage-recovery";
import { parseStorageRef } from "./uploads";

let cache: { at: number; objects: StorageObjectRef[] } | null = null;

const PROJECT_BUCKETS = ["request-files", "plantas-tecnicas", "system-assets"] as const;

async function listFolder(bucket: string, prefix: string, out: StorageObjectRef[], depth: number) {
  if (depth > 1) return; // raiz + no máximo 1 nível de subpasta (igual ao S1)
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabaseAdmin.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error || !data?.length) return;
    for (const e of data) {
      const full = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.id) out.push({ bucket, path: full, updatedAt: e.updated_at ?? e.created_at ?? null });
      else await listFolder(bucket, full, out, depth + 1);
    }
    if (data.length < 1000) return;
  }
}

/** Índice de todos os objetos físicos dos buckets (cache de 5 min). */
async function storageIndex(force = false): Promise<StorageObjectRef[]> {
  if (!force && cache && Date.now() - cache.at < 5 * 60_000) return cache.objects;
  const objects: StorageObjectRef[] = [];
  for (const b of PROJECT_BUCKETS) await listFolder(b, "", objects, 0);
  cache = { at: Date.now(), objects };
  return objects;
}

/** Referência gravada: `storage://bucket/caminho` (bucket privado, sem URL pública). */
function refFor(o: StorageObjectRef): string {
  return `storage://${o.bucket}/${o.path}`;
}

const COLS = ["items", "engineering", "f8", "itens_conjugados"] as const;

async function applyReplacements(map: Map<string, string>): Promise<number> {
  if (!map.size) return 0;
  let rows = 0;
  for (let from = 0; ; from += 200) {
    const { data, error } = await supabaseAdmin
      .from("requests")
      .select(`id, ${COLS.join(", ")}`)
      .range(from, from + 199);
    if (error || !data?.length) break;
    for (const row of data as unknown as Array<Record<string, unknown>>) {
      const patch: Record<string, unknown> = {};
      for (const c of COLS) {
        const r = deepReplaceStrings(row[c], map);
        if (r.changed) patch[c] = r.value;
      }
      if (Object.keys(patch).length) {
        const { error: upErr } = await supabaseAdmin
          .from("requests")
          .update(patch as never)
          .eq("id", row["id"] as string);
        if (!upErr) rows++;
      }
    }
    if (data.length < 200) break;
  }
  return rows;
}

function existsIn(index: Set<string>, ref: string): boolean {
  const p = parseStorageRef(ref);
  return !!p && index.has(`${p.bucket}/${p.path}`);
}

export async function countRequests(): Promise<number> {
  const { count } = await supabaseAdmin.from("requests").select("id", { count: "exact", head: true });
  return count ?? 0;
}

/** Verifica um lote de S.O.D./F8 (offset/limit) e reconecta anexos perdidos. */
export async function reconcileBatch(offset: number, limit: number) {
  const objects = await storageIndex(offset === 0);
  const keys = new Set(objects.map((o) => `${o.bucket}/${o.path}`));
  const map = new Map<string, string>();
  const missing = new Set<string>();
  let checked = 0;
  const { data } = await supabaseAdmin
    .from("requests")
    .select(COLS.join(", "))
    .order("id")
    .range(offset, offset + limit - 1);
  const rows = (data ?? []) as unknown as Array<Record<string, unknown>>;
  for (const row of rows) {
    for (const c of COLS) {
      for (const { ref, name } of collectFileRefs(row[c])) {
        if (map.has(ref) || missing.has(ref)) continue;
        checked++;
        if (existsIn(keys, ref)) continue;
        const match = pickStorageMatch([ref, name ?? ""], objects, parseStorageRef(ref)?.path);
        if (match) map.set(ref, refFor(match));
        else missing.add(ref);
      }
    }
  }
  const rowsUpdated = await applyReplacements(map);
  return {
    processed: rows.length,
    checked,
    recovered: map.size,
    notFound: missing.size,
    rowsUpdated,
    notFoundSamples: [...missing].slice(0, 15).map((r) => {
      const nome = r.split("/").pop() ?? r;
      try {
        return decodeURIComponent(nome);
      } catch {
        return nome;
      }
    }),
  };
}
