/**
 * Porte de S1 src/lib/uploads.ts. Diferença: o bucket `request-files` é privado,
 * então anexos guardam `storage://bucket/caminho` no lugar da URL pública e a
 * exibição usa link assinado (resolveStorageFileUrl), como o S1 já fazia.
 */
import { supabase } from "@/lib/supabase/client";
import type { Attachment, AttachmentClassification } from "./pricing";

export const BUCKET = "request-files";

export const ACCEPTED_EXT = ["pdf", "jpg", "jpeg", "png", "ai", "dxf", "cdr"];
export const ACCEPTED_MIME = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/postscript", // .ai
  "image/vnd.adobe.photoshop",
  "application/octet-stream", // .dxf / .cdr often
  "image/x-coreldraw",
  "image/x-dxf",
];

export function isAcceptedFile(file: File): boolean {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return ACCEPTED_EXT.includes(ext);
}

export function attachmentExt(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

function safeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

/** Referência durável a um arquivo do bucket privado (S1 guardava URL pública). */
export function storageRef(path: string, bucket: string = BUCKET): string {
  return `storage://${bucket}/${path}`;
}

function rid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export async function uploadAttachment(
  file: File,
  itemId: string,
  classification: AttachmentClassification,
): Promise<Attachment> {
  const path = `${itemId}/${rid()}-${safeName(file.name)}`;
  const { error } = await supabase().storage.from(BUCKET).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type || undefined,
  });
  if (error) throw error;

  // Bucket privado: guarda a referência durável; a URL assinada é gerada no uso.
  return {
    id: rid(),
    name: file.name,
    size: file.size,
    mime: file.type || "application/octet-stream",
    url: storageRef(path),
    path,
    classification,
    uploadedAt: new Date().toISOString(),
  };
}

export async function deleteAttachment(att: Attachment): Promise<void> {
  await supabase().storage.from(BUCKET).remove([att.path]);
}

export async function uploadEngineeringFile(
  file: File,
  requestId: string,
  kind: "desenho" | "prototipo",
  itemId?: string,
): Promise<{ url: string; path: string; name: string }> {
  const scope = itemId ? `${requestId}/${itemId}` : requestId;
  const path = `engineering/${scope}/${kind}-${rid()}-${safeName(file.name)}`;
  const { error } = await supabase().storage.from(BUCKET).upload(path, file, {
    cacheControl: "3600",
    upsert: true,
    contentType: file.type || undefined,
  });
  if (error) throw error;
  return { url: storageRef(path), path, name: file.name };
}

export async function deleteEngineeringFile(path: string): Promise<void> {
  await supabase().storage.from(BUCKET).remove([path]);
}

/**
 * Extrai o path do bucket a partir de uma URL pública/assinada (legacy) ou
 * retorna o próprio valor caso já seja um path.
 */
export function extractStoragePath(pathOrUrl: string): string {
  if (!pathOrUrl) return pathOrUrl;
  const markers = [
    `/storage/v1/object/public/${BUCKET}/`,
    `/storage/v1/object/sign/${BUCKET}/`,
    `/storage/v1/object/${BUCKET}/`,
  ];
  for (const m of markers) {
    const i = pathOrUrl.indexOf(m);
    if (i >= 0) return pathOrUrl.slice(i + m.length).split("?")[0];
  }
  return pathOrUrl;
}

/**
 * Gera uma Signed URL temporária para um arquivo do bucket privado.
 * Aceita o path do objeto ou uma URL pública/assinada antiga.
 */
export async function getSignedFileUrl(
  pathOrUrl: string,
  expiresIn = 3600,
): Promise<string | null> {
  return resolveStorageFileUrl(pathOrUrl, expiresIn);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

const KNOWN_BUCKETS = ["request-files", "plantas-tecnicas", "system-assets"] as const;

/** Decompõe uma referência (path, URL pública/assinada antiga) em bucket + path permanente. */
export function parseStorageRef(fileRef: string): { bucket: string; path: string } | null {
  const ref = (fileRef || "").trim();
  if (!ref || ref.startsWith("blob:") || ref.startsWith("data:")) return null;
  const sm = ref.match(/^storage:\/\/([^/]+)\/(.+)$/);
  if (sm) return { bucket: sm[1]!, path: sm[2]! };
  const m = ref.match(/\/storage\/v1\/object\/(?:public\/|sign\/|authenticated\/)?([^/?#]+)\/([^?#]+)/);
  if (m) return { bucket: m[1]!, path: safeDecode(m[2]!) };
  if (/^https?:\/\//i.test(ref)) return null;
  const clean = ref.replace(/^\/+/, "");
  const first = clean.split("/")[0] ?? "";
  if ((KNOWN_BUCKETS as readonly string[]).includes(first)) return { bucket: first, path: clean.slice(first.length + 1) };
  return { bucket: BUCKET, path: clean };
}

function safeDecode(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}

/** Gera uma URL válida no momento do uso (assinada 24h) para qualquer referência salva. */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}

export async function resolveStorageFileUrl(fileRef: string, expiresIn = 60 * 60 * 24, opts?: { name?: string }): Promise<string | null> {
  if (!fileRef) return null;
  if (fileRef.startsWith("data:")) return fileRef;
  const parsed = parseStorageRef(fileRef);
  if (!parsed) return /^https?:\/\//i.test(fileRef) ? fileRef : null;
  const sign = async (bucket: string, path: string) => {
    const attempt = supabase().storage.from(bucket).createSignedUrl(path, expiresIn)
      .then(({ data }) => data?.signedUrl ?? null).catch(() => null);
    return withTimeout(attempt, 2000, null);
  };
  // Só caminhos diretos e previsíveis nos buckets conhecidos (sem varredura recursiva).
  const decoded = safeDecode(safeDecode(parsed.path));
  const paths = [...new Set([parsed.path, decoded])];
  const buckets = [parsed.bucket, ...KNOWN_BUCKETS.filter((b) => b !== parsed.bucket)];
  for (const b of buckets) for (const p of paths) {
    const url = await sign(b, p);
    if (url) return url;
  }
  void opts;
  console.error("[storage] não foi possível resolver", parsed);
  return null;
}

/** Baixa o arquivo direto pelo Storage autenticado (sem depender de CORS/URL), com fallback por URL. */
export async function fetchStorageFileBlob(fileRef: string): Promise<Blob | null> {
  const parsed = parseStorageRef(fileRef);
  if (parsed) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const data = await withTimeout(supabase().storage.from(parsed.bucket).download(parsed.path).then((r) => r.data).catch(() => null), 2500, null);
      if (data && data.size > 0) return data;
    }
    const decoded = safeDecode(safeDecode(parsed.path));
    if (decoded !== parsed.path) {
      const data = await withTimeout(supabase().storage.from(parsed.bucket).download(decoded).then((r) => r.data).catch(() => null), 2500, null);
      if (data && data.size > 0) return data;
    }
  }
  const url = await resolveStorageFileUrl(fileRef);
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: "cors" });
    return res.ok ? await res.blob() : null;
  } catch {
    return null;
  }
}
