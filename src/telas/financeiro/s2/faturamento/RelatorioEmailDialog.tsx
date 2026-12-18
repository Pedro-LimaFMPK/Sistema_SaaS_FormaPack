import { useRef, useState } from "react";
import { Check, Copy, Mail, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogoConteudo, DialogoDescricao, DialogHeader, DialogoTitulo } from "../ui";
import { formatBRL } from "@/lib/s2/faturamento";
import {
  buildEmailReportHtml,
  buildEmailReportPlainText,
  type EmailReportData,
} from "@/lib/s2/faturamento-report";

type RelatorioEmailDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  report: EmailReportData;
};

export function RelatorioEmailDialog({ open, onOpenChange, report }: RelatorioEmailDialogProps) {
  const [copied, setCopied] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  const handleCopyRich = async () => {
    const html = buildEmailReportHtml(report);
    const plain = buildEmailReportPlainText(report);

    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        const item = new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" }),
        });
        await navigator.clipboard.write([item]);
      } else if (previewRef.current) {
        const range = document.createRange();
        range.selectNodeContents(previewRef.current);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        document.execCommand("copy");
        selection?.removeAllRanges();
      } else {
        await navigator.clipboard.writeText(plain);
      }
      setCopied(true);
      toast.success("Relatório copiado! Cole diretamente no Gmail ou Outlook.");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      try {
        await navigator.clipboard.writeText(plain);
        setCopied(true);
        toast.success("Relatório copiado em texto formatado.");
        setTimeout(() => setCopied(false), 2500);
      } catch {
        toast.error("Não foi possível copiar automaticamente. Selecione e copie o conteúdo.");
      }
    }
  };

  const handlePrint = () => {
    document.body.classList.add("printing-faturamento-email");
    const cleanup = () => {
      document.body.classList.remove("printing-faturamento-email");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  };

  const handleMailto = () => {
    const subject = `Relatório de Faturamento - ${report.periodStartLabel} a ${report.periodEndLabel}`;
    const body = buildEmailReportPlainText(report);
    const href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = href;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogoConteudo className="flex max-h-[90vh] w-[min(94vw,56rem)] flex-col overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogoTitulo>Relatório de Faturamento para E-mail</DialogoTitulo>
          <DialogoDescricao>
            Pré-visualização pronta para colar no Gmail/Outlook, imprimir em PDF ou abrir no cliente
            de e-mail.
          </DialogoDescricao>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-6 py-3">
          <Button type="button" size="sm" onClick={handleCopyRich}>
            {copied ? (
              <>
                <Check className="size-icone-sm" /> Copiado para E-mail
              </>
            ) : (
              <>
                <Copy className="size-icone-sm" /> Copiar Tabela para E-mail
              </>
            )}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={handlePrint}>
            <Printer className="size-icone-sm" /> Baixar PDF / Imprimir
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={handleMailto}>
            <Mail className="size-icone-sm" /> Abrir no E-mail (mailto)
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div
            ref={previewRef}
            className="faturamento-email-print-area rounded-lg border border-border bg-background p-6 texto-body text-foreground"
          >
            <p className="mb-4 leading-relaxed">{report.introText}</p>

            <div className="mb-6 overflow-x-auto">
              <table className="w-full border-collapse texto-small">
                <thead>
                  <tr className="bg-muted font-bold text-foreground">
                    <th className="border border-border px-2.5 py-2 text-center">NF</th>
                    <th className="border border-border px-2.5 py-2 text-left">TIPO</th>
                    <th className="border border-border px-2.5 py-2 text-left">OBS</th>
                    <th className="border border-border px-2.5 py-2 text-left">CLIENTE</th>
                    <th className="whitespace-nowrap border border-border px-2.5 py-2 text-right">
                      VALOR TOTAL FATURADO
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="border border-border px-3 py-4 text-center text-muted-foreground"
                      >
                        Nenhuma nota encontrada no período selecionado.
                      </td>
                    </tr>
                  ) : (
                    report.rows.map((row) => (
                      <tr
                        key={row.id}
                        className={
                          row.isRemessa
                            ? "peso-titulo text-status-aguardando-fg"
                            : "text-foreground"
                        }
                      >
                        <td className="border border-border px-2.5 py-1.5 text-center">{row.nf}</td>
                        <td className="whitespace-nowrap border border-border px-2.5 py-1.5">
                          {row.tipo}
                        </td>
                        <td className="border border-border px-2.5 py-1.5">{row.obs}</td>
                        <td className="border border-border px-2.5 py-1.5">{row.cliente}</td>
                        <td className="whitespace-nowrap border border-border px-2.5 py-1.5 text-right tabular-nums">
                          {row.isRemessa ? "R$ -" : formatBRL(row.valor)}
                        </td>
                      </tr>
                    ))
                  )}
                  <tr className="bg-muted font-bold text-foreground">
                    <td colSpan={4} className="border border-border px-2.5 py-2 text-right">
                      TOTAL:
                    </td>
                    <td className="whitespace-nowrap border border-border px-2.5 py-2 text-right tabular-nums">
                      {formatBRL(report.totalPeriodo)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mb-5 max-w-xs overflow-x-auto">
              <table className="w-full border-collapse texto-small">
                <thead>
                  <tr className="bg-muted font-bold text-foreground">
                    <th colSpan={2} className="border border-border px-3 py-2 text-center">
                      FATURAMENTO TOTAL
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.weeklySummary.weeks.map((week) => (
                    <tr key={week.index}>
                      <td className="border border-border px-3 py-1.5 peso-medio">
                        {week.emailLabel}
                      </td>
                      <td className="whitespace-nowrap border border-border px-3 py-1.5 text-right tabular-nums">
                        {formatBRL(week.total)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-muted font-bold text-foreground">
                    <td className="border border-border px-3 py-2">TOTAL</td>
                    <td className="whitespace-nowrap border border-border px-3 py-2 text-right tabular-nums">
                      {formatBRL(report.weeklySummary.total)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="leading-relaxed">Atenciosamente,</p>
          </div>
        </div>
      </DialogoConteudo>
    </Dialog>
  );
}
