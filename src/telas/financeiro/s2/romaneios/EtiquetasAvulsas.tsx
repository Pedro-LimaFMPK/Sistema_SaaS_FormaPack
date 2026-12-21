/** Etiquetas personalizadas (S2 /etiquetas): etiqueta avulsa 10 x 8 cm para pastas e documentos. */
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Eye, Printer, Tags } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ds/Card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEmissores, signedUrl, type Emissor } from "@/lib/s2/gestao";
import { abrirJanelaImpressao, escalaEtiqueta, htmlEtiquetaAvulsa } from "@/lib/s2/impressao";
import { cn } from "@/lib/utils";

export function EtiquetasAvulsas() {
  const { data: emissores = [], isLoading } = useEmissores();
  const [emissorId, setEmissorId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [copies, setCopies] = useState(1);
  const emissor: Emissor | undefined = useMemo(
    () => emissores.find((e) => e.id === emissorId) ?? emissores[0],
    [emissores, emissorId],
  );
  const previewRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const subRef = useRef<HTMLParagraphElement>(null);
  const [previewLogo, setPreviewLogo] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    if (!emissor?.logo_url) {
      setPreviewLogo(null);
      return;
    }
    void signedUrl(emissor.logo_url).then((u) => ativo && setPreviewLogo(u));
    return () => {
      ativo = false;
    };
  }, [emissor]);

  // Ajusta as fontes para caber no visor, como na etiqueta impressa (10 x 8 cm).
  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    const fit = () => {
      const w = preview.clientWidth;
      const ptToPx = (pt: number) => (pt * 0.352778 * w) / 100;
      const sc = escalaEtiqueta(title.trim().length);
      let tPx = ptToPx(sc.titlePt);
      let sPx = ptToPx(sc.subPt);
      const t = titleRef.current;
      const s = subRef.current;
      t?.style.setProperty("font-size", `${tPx}px`);
      t?.style.setProperty("font-weight", String(sc.weight));
      s?.style.setProperty("font-size", `${sPx}px`);
      const body = t?.parentElement;
      if (!body) return;
      let guarda = 0;
      while (body.scrollHeight > body.clientHeight + 1 && guarda < 300 && tPx > 4) {
        tPx *= 0.96;
        sPx *= 0.96;
        t?.style.setProperty("font-size", `${tPx}px`);
        s?.style.setProperty("font-size", `${sPx}px`);
        guarda++;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(preview);
    return () => ro.disconnect();
  }, [title, subtitle, previewLogo, emissor]);

  async function gerar(imprimir: boolean) {
    if (!title.trim()) return void toast.error("Informe o nome do documento / pasta.");
    if (!emissor) return void toast.error("Cadastre uma razão social com logo em Romaneios.");
    const qtd = Math.max(1, Math.min(200, Math.round(copies || 1)));
    abrirJanelaImpressao(
      htmlEtiquetaAvulsa({
        logo: await signedUrl(emissor.logo_url),
        issuerName: emissor.name,
        title: title.trim(),
        subtitle: subtitle.trim(),
        copies: qtd,
        imprimir,
      }),
    );
  }

  const n = title.length;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Card className="gap-6 p-5">
        <div className="flex flex-col gap-2">
          <Label>Logo da etiqueta</Label>
          <p className="texto-small text-muted-foreground">
            Selecione a empresa cuja logo será impressa no centro superior.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {isLoading ? <p className="text-muted-foreground">Carregando empresas…</p> : null}
            {!isLoading && emissores.length === 0 ? (
              <p className="text-muted-foreground">
                Nenhuma razão social cadastrada. Cadastre em Romaneios → “Nova razão social”.
              </p>
            ) : null}
            {emissores.map((e) => {
              const ativo = emissor?.id === e.id;
              return (
                <button
                  key={e.id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => setEmissorId(e.id)}
                  className={cn(
                    "relative flex flex-col items-center gap-2 rounded-md border-2 p-4 text-center fluido",
                    ativo ? "border-primary bg-secondary" : "border-border hover:border-input",
                  )}
                >
                  {ativo ? (
                    <span className="absolute top-2 right-2 rounded-full bg-primary p-0.5 text-primary-foreground">
                      <Check aria-hidden className="size-3" />
                    </span>
                  ) : null}
                  <Tags aria-hidden className="size-icone-md text-muted-foreground" />
                  <span className="peso-titulo">{e.name}</span>
                  <span className="texto-small text-muted-foreground">
                    {e.logo_url ? "Logo cadastrada" : "Sem logo (usa o nome)"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="et-title">Nome do documento / pasta</Label>
          <Input
            id="et-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: AVCB - Sede Administrativa"
          />
          <div className="flex items-start justify-between gap-3 texto-small">
            <span className="text-muted-foreground">
              Recomendado: até 20 caracteres para leitura ideal (fonte grande).
            </span>
            <span
              className={cn("shrink-0 num", n > 80 ? "text-destructive" : "text-muted-foreground")}
            >
              {n} caracteres{n > 80 ? " (fonte pequena)" : n > 45 ? " (fonte média)" : ""}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="et-sub">Descrição / observação (opcional)</Label>
          <Textarea
            id="et-sub"
            rows={3}
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Ex.: Ano 2024 · Pasta 01 · Sala de documentos"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="et-copies">Quantidade de cópias</Label>
          <Input
            id="et-copies"
            type="number"
            min={1}
            max={200}
            value={copies}
            onChange={(e) => setCopies(Number(e.target.value))}
            className="w-32"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void gerar(false)}>
            <Eye aria-hidden /> Visualizar impressão
          </Button>
          <Button onClick={() => void gerar(true)}>
            <Printer aria-hidden /> Imprimir etiqueta
          </Button>
        </div>
      </Card>
      <Card className="p-5">
        <p className="peso-titulo">Pré-visualização (10 x 8 cm)</p>
        <div
          ref={previewRef}
          className="mt-3 flex aspect-[10/8] w-full flex-col overflow-hidden border border-foreground bg-card p-[5%] text-foreground"
        >
          <div className="flex min-h-[25%] shrink-0 items-center justify-center border-b border-foreground pb-[5%]">
            {previewLogo ? (
              <img
                src={previewLogo}
                alt={`Logo ${emissor?.name ?? ""}`}
                className="max-h-full max-w-[60%] object-contain"
              />
            ) : (
              <span className="text-center peso-titulo uppercase break-words">
                {emissor?.name ?? "Empresa"}
              </span>
            )}
          </div>
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden pt-[5%] text-center">
            <p ref={titleRef} className="uppercase leading-tight break-words">
              {title || "Nome do documento"}
            </p>
            {subtitle ? (
              <p ref={subRef} className="mt-[5%] leading-snug break-words">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>
        <p className="mt-3 texto-small text-muted-foreground">
          A logo cadastrada da empresa é impressa no centro superior da etiqueta.
        </p>
      </Card>
    </div>
  );
}
