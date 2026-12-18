/**
 * Renderização de PDFs de arte em imagem (PNG data URL) via PDF.js.
 * Usado para exibir preview da arte na tela e no PDF A3 exportado.
 */

let pdfjsPromise: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | null = null;

async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const worker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
      pdfjs.GlobalWorkerOptions.workerSrc = (worker as { default: string }).default;
      return pdfjs;
    })();
  }
  return pdfjsPromise;
}

function blobIsPdf(blob: Blob, url?: string): boolean {
  if (blob.type === "application/pdf") return true;
  if (url && /\.pdf(\?|$)/i.test(url)) return true;
  return false;
}

/** Converte a Página 1 de um PDF em PNG (data URL) em alta resolução. */
export async function pdfFirstPageToPng(
  source: Blob | ArrayBuffer,
  scale = 2.0,
): Promise<string | null> {
  try {
    const pdfjs = await getPdfjs();
    const buf = source instanceof Blob ? await source.arrayBuffer() : source;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    const page = await doc.getPage(1);
    // Mantém o aspect-ratio original: reduz a escala (nunca corta) se exceder o limite.
    const base = page.getViewport({ scale });
    const MAX = 4000;
    const fator = Math.min(1, MAX / Math.max(base.width, base.height));
    const viewport = fator < 1 ? page.getViewport({ scale: scale * fator }) : base;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL("image/png");
    void (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
    return dataUrl;
  } catch (e) {
    console.error("[pdf-preview] falha ao renderizar PDF", e);
    return null;
  }
}

/**
 * Recebe a URL de um arquivo de arte. Se for PDF, devolve a Página 1 já
 * renderizada como PNG (data URL). Caso contrário devolve a própria URL.
 */
export async function artDisplayUrl(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  if (typeof window === "undefined") return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const blob = await res.blob();
    if (!blobIsPdf(blob, url)) return url;
    return (await pdfFirstPageToPng(blob)) ?? url;
  } catch {
    return url;
  }
}

/** Conta as páginas de um PDF (0 em caso de falha). */
export async function pdfNumPages(source: Blob): Promise<number> {
  try {
    const pdfjs = await getPdfjs();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await source.arrayBuffer()) })
      .promise;
    const n = doc.numPages;
    void (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
    return n;
  } catch {
    return 0;
  }
}

/** Renderiza uma página específica do PDF como arquivo PNG. */
export async function pdfPageToPngFile(
  source: Blob,
  pageNum: number,
  fileName: string,
  scale = 2.0,
): Promise<File | null> {
  try {
    const pdfjs = await getPdfjs();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await source.arrayBuffer()) })
      .promise;
    const page = await doc.getPage(pageNum);
    const base = page.getViewport({ scale });
    const fator = Math.min(1, 4000 / Math.max(base.width, base.height));
    const viewport = fator < 1 ? page.getViewport({ scale: scale * fator }) : base;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    void (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
    return blob ? new File([blob], fileName, { type: "image/png" }) : null;
  } catch (e) {
    console.error("[pdf-preview] falha ao extrair página", e);
    return null;
  }
}

/** Renderiza o arquivo local (antes/depois do upload) quando for PDF. */
export async function artDisplayFromFile(file: File, fallbackUrl: string): Promise<string> {
  if (!blobIsPdf(file, file.name)) return fallbackUrl;
  return (await pdfFirstPageToPng(file)) ?? fallbackUrl;
}
