import { useEffect, useState } from "react";
import { FileText, Loader2, Maximize2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { resolveStorageFileUrl } from "@/lib/s1/uploads";

const ehPdf = (nome?: string, ref?: string) =>
  /\.pdf(\?|$)/i.test(nome || "") || /\.pdf(\?|$)/i.test(ref || "");

/** Porte de S1 DrawingPreview: miniatura do desenho técnico com ampliação e zoom. */
export function DrawingPreview({ fileUrl, fileName }: { fileUrl?: string; fileName?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [estado, setEstado] = useState<"loading" | "ready" | "error">("loading");
  const [aberto, setAberto] = useState(false);
  const [zoom, setZoom] = useState(1);
  const pdf = ehPdf(fileName, fileUrl);

  useEffect(() => {
    let ativo = true;
    setEstado("loading");
    setUrl(null);
    if (!fileUrl) return;
    void resolveStorageFileUrl(fileUrl)
      .catch(() => null)
      .then((resolvida) => {
        if (!ativo) return;
        if (!resolvida) setEstado("error");
        else {
          setUrl(resolvida);
          if (pdf) setEstado("ready");
        }
      });
    return () => {
      ativo = false;
    };
  }, [fileUrl, pdf]);

  if (!fileUrl) return null;
  const ampliar = () => {
    setZoom(1);
    setAberto(true);
  };

  return (
    <>
      <div className="relative mt-2 flex h-40 items-center justify-center overflow-hidden rounded-md border border-border bg-card p-2">
        {estado === "error" ? (
          <span className="texto-small text-muted-foreground">Prévia indisponível</span>
        ) : null}
        {estado === "loading" ? (
          <Loader2
            aria-hidden
            className="absolute size-icone-md animate-spin text-muted-foreground"
          />
        ) : null}
        {url && !pdf && estado !== "error" ? (
          <img
            src={url}
            alt={fileName ? `Desenho técnico ${fileName}` : "Desenho técnico"}
            className={`max-h-full w-full cursor-zoom-in object-contain ${estado === "ready" ? "" : "opacity-0"}`}
            onLoad={() => setEstado("ready")}
            onError={() => setEstado("error")}
            onClick={ampliar}
          />
        ) : null}
        {url && pdf ? (
          <button
            type="button"
            onClick={ampliar}
            className="flex flex-col items-center gap-1 texto-small peso-titulo"
          >
            <FileText aria-hidden className="size-8 text-destructive" />
            PDF técnico anexado
            <span className="text-primary">Pré-visualizar</span>
          </button>
        ) : null}
        {url && estado === "ready" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={ampliar}
            aria-label="Ampliar"
            className="absolute top-1.5 right-1.5"
          >
            <Maximize2 aria-hidden />
          </Button>
        ) : null}
      </div>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="flex h-[92vh] w-[95vw] max-w-none flex-col gap-2 p-3">
          <div className="flex items-center gap-2 pr-8">
            <DialogTitle className="min-w-0 flex-1 truncate texto-small peso-titulo">
              {fileName || "Desenho técnico"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Visualização ampliada do desenho técnico
            </DialogDescription>
            {!pdf ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Diminuir zoom"
                  onClick={() => setZoom((z) => Math.max(0.25, z / 1.25))}
                >
                  <Minus aria-hidden />
                </Button>
                <span className="w-12 text-center texto-small num">{Math.round(zoom * 100)}%</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Aumentar zoom"
                  onClick={() => setZoom((z) => Math.min(8, z * 1.25))}
                >
                  <Plus aria-hidden />
                </Button>
              </>
            ) : null}
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-md border border-border bg-card">
            {url ? (
              pdf ? (
                <iframe src={url} title="PDF técnico" className="h-full w-full" />
              ) : (
                <img
                  src={url}
                  alt="Desenho técnico ampliado"
                  style={{ width: `${zoom * 100}%` }}
                  className="mx-auto block max-w-none object-contain"
                />
              )
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
