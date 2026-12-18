/**
 * Porte de S1 src/lib/sod-pdf-fonts.ts.
 * No S1 os arquivos .ttf vinham do servidor de arquivos do Lovable; aqui são
 * servidos pelo próprio sistema em /fonts (public/fonts). Pendência: copiar os
 * três arquivos Noto usados no S1 para public/fonts (etapa dos PDFs da S.O.D.).
 */
import type { jsPDF } from "jspdf";

const ARQUIVOS = ["/fonts/sod-noto-Regular.ttf", "/fonts/sod-noto-SemiBold.ttf", "/fonts/sod-noto-Italic.ttf"];

let fonts: Promise<string[]> | undefined;

/** Embed real 400/600/italic weights rather than synthetic heavy bold. */
export async function registerSodFonts(doc: jsPDF): Promise<void> {
  fonts ??= Promise.all(
    ARQUIVOS.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Não foi possível carregar a fonte do PDF.");
      const bytes = new Uint8Array(await response.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(binary);
    }),
  ).catch((error) => {
    fonts = undefined;
    throw error;
  });
  const data = await fonts;
  for (const [index, style] of ["normal", "bold", "italic"].entries()) {
    const font = data[index];
    if (!font) continue;
    const filename = `SodNoto-${style}.ttf`;
    doc.addFileToVFS(filename, font);
    doc.addFont(filename, "SodNoto", style);
  }
}
