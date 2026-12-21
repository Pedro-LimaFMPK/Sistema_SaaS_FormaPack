import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Download, FileSpreadsheet, FileText, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { downloadArtProCsv } from "@/lib/s1/csv-artpro";
import { enviarSodMondayFn } from "@/lib/s1/monday-sod.functions";
import { MODELS } from "@/lib/s1/pricing";
import {
  updateRequestMondayItemIdFn,
  updateRequestMondaySubitemIdsFn,
} from "@/lib/s1/requests.functions";
import type { PackagingRequest } from "@/lib/s1/requests";
import { baixarTodosAnexos, totalAnexos } from "./arquivos";

/** Porte de S1 RequestActions (painel da S.O.D.) e HistoryRowActions (linha da lista). */

export async function gerarPdfBriefing(
  req: PackagingRequest,
  itemIndexes?: number[],
  includeCover = true,
) {
  const { generateBriefingPDF } = await import("@/lib/s1/pdf");
  await generateBriefingPDF(req, { itemIndexes, includeCover });
}

export function exportarCsv(req: PackagingRequest, avisar = true) {
  if (!req.items.length)
    return void toast.error("Adicione ao menos uma embalagem para exportar o CSV.");
  try {
    downloadArtProCsv(req);
    if (avisar)
      toast.success(
        `CSV ArtPro+ gerado (${req.items.length} arquivo${req.items.length > 1 ? "s" : ""}).`,
      );
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Falha ao gerar CSV");
  }
}

type Fase = "idle" | "sending" | "sent" | "error";

export function AcoesSod({
  req,
  onSent,
}: {
  req: PackagingRequest;
  onSent?: (r: PackagingRequest) => void;
}) {
  const [pdfOcupado, setPdfOcupado] = useState(false);
  const [fase, setFase] = useState<Fase>("idle");
  const [escolhendo, setEscolhendo] = useState(false);
  const [escolhidos, setEscolhidos] = useState<number[]>([]);
  const [comCapa, setComCapa] = useState(true);
  const enviarMonday = useServerFn(enviarSodMondayFn);
  const salvarItemMonday = useServerFn(updateRequestMondayItemIdFn);
  const salvarSubitensMonday = useServerFn(updateRequestMondaySubitemIdsFn);
  const anexos = totalAnexos(req);

  async function rodarPdf(idx?: number[], capa = true) {
    setEscolhendo(false);
    setPdfOcupado(true);
    try {
      await gerarPdfBriefing(req, idx, capa);
      toast.success("Briefing gerado.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar PDF");
    } finally {
      setPdfOcupado(false);
    }
  }

  function clicarPdf() {
    if (req.items.length < 2) return void rodarPdf();
    setEscolhidos(
      req.items.map((it, i) => (it.statusAprovacao === "reprovado" ? -1 : i)).filter((i) => i >= 0),
    );
    setComCapa(true);
    setEscolhendo(true);
  }

  async function clicarMonday() {
    if (fase === "sending" || fase === "sent") return;
    setFase("sending");
    try {
      const r = await enviarMonday({
        data: {
          request: req,
          mondayItemId: req.mondayItemId,
          mondaySubitemIds: req.mondaySubitemIds ?? [],
        },
      });
      if (!r.configurado) {
        setFase("idle");
        return void toast.error(r.mensagem);
      }
      if (r.itemId && r.itemId !== req.mondayItemId)
        await salvarItemMonday({ data: { id: req.id, mondayItemId: r.itemId } });
      await salvarSubitensMonday({ data: { id: req.id, mondaySubitemIds: r.subitemRefs } });
      setFase("sent");
      toast.success(r.updated ? "Solicitação atualizada no Monday.com" : "Enviado ao Monday.com");
      r.warnings.slice(0, 2).forEach((w) => toast.warning(w));
      onSent?.({ ...req, mondayItemId: r.itemId, mondaySubitemIds: r.subitemRefs });
      setTimeout(() => setFase("idle"), 4000);
    } catch (e) {
      setFase("error");
      toast.error(e instanceof Error ? e.message : "Falha ao enviar para o Monday.com");
      setTimeout(() => setFase("idle"), 2500);
    }
  }

  const rotuloMonday =
    fase === "sending"
      ? "Enviando..."
      : fase === "sent"
        ? "Enviado com sucesso"
        : fase === "error"
          ? "Tentar novamente"
          : "Enviar para o Monday.com";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" onClick={() => exportarCsv(req)}>
        <FileSpreadsheet aria-hidden />
        Exportar CSV (ArtPro+)
      </Button>
      <Button variant="outline" onClick={clicarPdf} disabled={pdfOcupado}>
        <FileText aria-hidden />
        {pdfOcupado ? "Gerando..." : "Gerar PDF (briefing)"}
      </Button>
      {anexos > 0 ? (
        <Button variant="outline" onClick={() => void baixarTodosAnexos(req)}>
          <Download aria-hidden />
          Baixar arquivos ({anexos})
        </Button>
      ) : null}
      <Button
        variant="secondary"
        onClick={() => void clicarMonday()}
        disabled={fase === "sending" || fase === "sent"}
      >
        {fase === "sending" ? (
          <Loader2 aria-hidden className="animate-spin" />
        ) : fase === "sent" ? (
          <Check aria-hidden />
        ) : (
          <Send aria-hidden />
        )}
        {rotuloMonday}
      </Button>

      <Dialog open={escolhendo} onOpenChange={setEscolhendo}>
        <DialogContent className="flex w-[min(92vw,28rem)] flex-col gap-3 p-6">
          <DialogTitle className="texto-h3">Selecionar produtos para exportação</DialogTitle>
          <DialogDescription className="sr-only">
            Escolha as embalagens que entram no PDF de briefing.
          </DialogDescription>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-fit"
            onClick={() =>
              setEscolhidos(
                escolhidos.length === req.items.length ? [] : req.items.map((_, i) => i),
              )
            }
          >
            {escolhidos.length === req.items.length ? "Desmarcar todos" : "Selecionar todos"}
          </Button>
          <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {req.items.map((it, i) => {
              const reprovado = it.statusAprovacao === "reprovado";
              const nome =
                it.nomeProduto?.trim() ||
                MODELS.find((m) => m.id === it.modelId)?.name ||
                "Embalagem";
              return (
                <label
                  key={it.itemId ?? i}
                  className="flex items-start gap-2 rounded-sm px-2 py-1.5 fluido hover:bg-muted"
                >
                  <input
                    type="checkbox"
                    className="mt-1 size-4 accent-primary"
                    checked={escolhidos.includes(i)}
                    onChange={(e) =>
                      setEscolhidos((p) =>
                        e.target.checked ? [...p, i] : p.filter((x) => x !== i),
                      )
                    }
                  />
                  <span
                    className={reprovado ? "min-w-0 text-muted-foreground line-through" : "min-w-0"}
                  >
                    #{i + 1} {nome}
                    {reprovado ? <span className="sr-only"> (não aprovado)</span> : null}
                  </span>
                </label>
              );
            })}
          </div>
          <label className="flex items-center gap-2 border-t border-border pt-3 texto-small text-muted-foreground">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={comCapa}
              onChange={(e) => setComCapa(e.target.checked)}
            />
            Incluir capa / índice na página 1
          </label>
          <div className="flex justify-end">
            <Button
              type="button"
              disabled={!escolhidos.length}
              onClick={() => void rodarPdf(escolhidos, comCapa)}
            >
              Gerar PDF ({escolhidos.length}{" "}
              {escolhidos.length === 1 ? "item selecionado" : "itens selecionados"})
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
