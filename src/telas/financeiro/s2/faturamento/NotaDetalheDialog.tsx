import { useState } from "react";
import {
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Loader2,
  Pencil,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/s2/db";
import { Button } from "@/components/ui/button";
import { Dialog, DialogoConteudo, DialogoDescricao, DialogHeader, DialogoTitulo } from "../ui";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  formatBRL,
  formatCnpj,
  formatDateBR,
  formatDateTimeBR,
  isNotaCancelada,
  isNotaFaturada,
  parseCartasCorrecao,
  resolveNomeImposto,
  type FaturamentoNota,
} from "@/lib/s2/faturamento";
import { logAudit } from "@/lib/s2/auditoria";

type Props = {
  nota: FaturamentoNota | null;
  clienteNomeResolvido: string;
  onClose: () => void;
  onDeleted: () => void;
  onEdit: (nota: FaturamentoNota) => void;
  /** Bank name to show; leave undefined to hide the field (non Financeiro/Admin users). */
  bancoNome?: string | null;
};

export function NotaDetalheDialog({
  nota,
  clienteNomeResolvido,
  onClose,
  onDeleted,
  onEdit,
  bancoNome,
}: Props) {
  const [loadingFile, setLoadingFile] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [motivoRemocao, setMotivoRemocao] = useState("");
  const [removing, setRemoving] = useState(false);

  if (!nota) return null;

  const cancelada = isNotaCancelada(nota);
  const faturada = isNotaFaturada(nota);
  const protocoloExibido = nota.protocolo_autorizacao || nota.protocolo || null;
  const hasPdf = Boolean(nota.pdf_path || nota.pdf_url);
  const hasXml = Boolean(nota.xml_path || nota.xml_url);
  const hasXmlCancelamento = Boolean(nota.xml_cancelamento_url);
  const cartasCorrecao = parseCartasCorrecao(nota.cartas_correcao);

  const extractStoragePath = (url: string): string | null => {
    const marker = "/storage/v1/object/public/faturamento-documentos/";
    const idx = url.indexOf(marker);
    if (idx === -1) return null;
    return decodeURIComponent(url.slice(idx + marker.length));
  };

  const openDocumentFile = async (
    path: string | null,
    fallbackUrl: string | null,
    filename: string,
    mode: "view" | "download",
    kind: string,
  ) => {
    setLoadingFile(kind);
    try {
      const storagePath = path || (fallbackUrl ? extractStoragePath(fallbackUrl) : null);
      if (storagePath) {
        const { data, error } = await db()
          .storage.from("faturamento-documentos")
          .createSignedUrl(
            storagePath,
            300,
            mode === "download" ? { download: filename } : undefined,
          );
        if (error || !data?.signedUrl) throw error ?? new Error("Link indisponível");
        window.open(data.signedUrl, "_blank", "noopener,noreferrer");
        return;
      }
      if (fallbackUrl) {
        window.open(fallbackUrl, "_blank", "noopener,noreferrer");
        return;
      }
      throw new Error("Arquivo indisponível");
    } catch {
      toast.error("Não foi possível abrir o arquivo da nota.");
    } finally {
      setLoadingFile(null);
    }
  };

  const copyHash = async () => {
    if (!nota.xml_hash) return;
    await navigator.clipboard.writeText(nota.xml_hash);
    toast.success("Hash SHA-256 copiado.");
  };

  const handleRemoveEspecial = async () => {
    if (!nota.dados_especiais) return;
    if (!motivoRemocao.trim()) {
      toast.error("Informe o motivo da remoção definitiva.");
      return;
    }
    setRemoving(true);
    try {
      const cancelStoragePath = nota.xml_cancelamento_url
        ? extractStoragePath(nota.xml_cancelamento_url)
        : null;
      const paths = [nota.pdf_path, nota.xml_path, cancelStoragePath].filter((p): p is string =>
        Boolean(p),
      );
      if (paths.length > 0) {
        await db().storage.from("faturamento-documentos").remove(paths);
      }
      const { error } = await db()
        .from("faturamento_notas")
        .delete()
        .eq("id", nota.id)
        .eq("dados_especiais", true);
      if (error) throw error;

      await logAudit(
        "EXCLUIU",
        `faturamento_notas:${nota.numero_nf}`,
        `Remoção definitiva de nota com dados especiais (NF ${nota.numero_nf}). Motivo: ${motivoRemocao.trim()}`,
      );
      toast.success("Nota com dados especiais removida definitivamente.");
      setConfirmingRemove(false);
      setMotivoRemocao("");
      onDeleted();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao remover a nota.");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(nota)}
      onOpenChange={(open) => {
        if (!open) {
          setConfirmingRemove(false);
          setMotivoRemocao("");
          onClose();
        }
      }}
    >
      <DialogoConteudo className="max-h-[90vh] w-[min(94vw,42rem)] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogoTitulo>
              NF {nota.numero_nf}
              {nota.serie ? ` / Série ${nota.serie}` : ""}
            </DialogoTitulo>
            {cancelada ? (
              <span className="inline-flex items-center rounded-full bg-status-parada-bg px-2.5 py-0.5 texto-small peso-titulo text-destructive">
                CANCELADA
              </span>
            ) : faturada ? (
              <span className="inline-flex items-center rounded-full bg-status-concluida-bg px-2.5 py-0.5 texto-small peso-titulo text-status-concluida-fg">
                ATIVA
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-status-aguardando-bg px-2.5 py-0.5 texto-small peso-titulo text-status-aguardando-fg">
                Fora da soma
              </span>
            )}
            {nota.dados_especiais && (
              <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 texto-small peso-medio text-secondary-foreground">
                Dados Especiais
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2 texto-small"
              onClick={() => onEdit(nota)}
            >
              <Pencil className="size-icone-sm" /> Editar
            </Button>
          </div>
          <DialogoDescricao>
            Dados comprobatórios, arquivos fiscais e detalhamento tributário da nota.
          </DialogoDescricao>
        </DialogHeader>

        <div className="space-y-4 texto-body">
          {cancelada && (
            <div className="rounded-lg border border-destructive bg-status-parada-bg/40 p-3.5">
              <p className="texto-small peso-titulo uppercase tracking-wide text-destructive">
                Justificativa do Cancelamento
              </p>
              <p className="mt-1 peso-medio text-foreground">
                {nota.justificativa_cancelamento || "Justificativa não informada no envio."}
              </p>
              <p className="mt-1 texto-small text-muted-foreground">
                Data de cancelamento: {formatDateTimeBR(nota.data_cancelamento)}
              </p>
            </div>
          )}

          {/* Documentos PDF e XML */}
          <div className="rounded-lg border border-border bg-muted/20 p-3.5">
            <p className="mb-2.5 texto-rotulo text-muted-foreground">Arquivos Comprobatórios</p>
            <div className="flex flex-wrap gap-2">
              {hasPdf ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loadingFile !== null}
                    onClick={() =>
                      void openDocumentFile(
                        nota.pdf_path,
                        nota.pdf_url,
                        nota.pdf_name || `NF-${nota.numero_nf}.pdf`,
                        "view",
                        "pdf-view",
                      )
                    }
                  >
                    {loadingFile === "pdf-view" ? (
                      <Loader2 className="size-icone-sm animate-spin" />
                    ) : (
                      <ExternalLink className="size-icone-sm" />
                    )}
                    Visualizar PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loadingFile !== null}
                    onClick={() =>
                      void openDocumentFile(
                        nota.pdf_path,
                        nota.pdf_url,
                        nota.pdf_name || `NF-${nota.numero_nf}.pdf`,
                        "download",
                        "pdf-dl",
                      )
                    }
                  >
                    <Download className="size-icone-sm" /> Baixar PDF
                  </Button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 texto-small text-muted-foreground">
                  <FileText className="size-icone-sm" /> PDF não anexado
                </span>
              )}

              {hasXml ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loadingFile !== null}
                  onClick={() =>
                    void openDocumentFile(
                      nota.xml_path,
                      nota.xml_url,
                      nota.xml_name || `NF-${nota.numero_nf}.xml`,
                      "download",
                      "xml-dl",
                    )
                  }
                >
                  {loadingFile === "xml-dl" ? (
                    <Loader2 className="size-icone-sm animate-spin" />
                  ) : (
                    <FileCode2 className="size-icone-sm" />
                  )}
                  Baixar XML
                </Button>
              ) : (
                <span className="inline-flex items-center gap-1.5 texto-small text-muted-foreground">
                  <FileCode2 className="size-icone-sm" /> XML não anexado
                </span>
              )}

              {hasXmlCancelamento && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loadingFile !== null}
                  onClick={() =>
                    void openDocumentFile(
                      null,
                      nota.xml_cancelamento_url,
                      `NF-${nota.numero_nf}-cancelamento.xml`,
                      "download",
                      "xml-cancel-dl",
                    )
                  }
                >
                  {loadingFile === "xml-cancel-dl" ? (
                    <Loader2 className="size-icone-sm animate-spin" />
                  ) : (
                    <FileCode2 className="size-icone-sm" />
                  )}
                  Baixar XML Cancelamento
                </Button>
              )}
            </div>

            {nota.xml_hash && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5">
                <div className="min-w-0">
                  <span className="block texto-small text-muted-foreground">
                    Hash SHA-256 do XML (integridade)
                  </span>
                  <code className="block truncate texto-small">{nota.xml_hash}</code>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => void copyHash()}
                  aria-label="Copiar hash SHA-256"
                >
                  <Copy className="size-icone-sm" />
                </Button>
              </div>
            )}
          </div>

          {/* Carta de Correção (CC-e) */}
          {cartasCorrecao.length > 0 && (
            <div className="rounded-lg border border-border bg-secondary/30 p-3.5">
              <p className="mb-2.5 texto-small peso-titulo uppercase tracking-wide text-secondary-foreground">
                CARTA DE CORREÇÃO
              </p>
              <div className="space-y-3">
                {cartasCorrecao.map((carta) => (
                  <div
                    key={carta.sequencia}
                    className="space-y-2 rounded-md border border-border bg-background p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="peso-titulo text-foreground">
                        Carta de Correção #{carta.sequencia}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 texto-small text-muted-foreground">
                        <span>Data: {formatDateTimeBR(carta.data_evento)}</span>
                        <span>Protocolo: {carta.protocolo || "—"}</span>
                      </div>
                    </div>
                    <p className="whitespace-pre-wrap break-words texto-body text-foreground">
                      {carta.texto_correcao || "Texto de correção não informado."}
                    </p>
                    {(carta.pdf_url || carta.xml_url) && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {carta.pdf_url && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={loadingFile !== null}
                              onClick={() =>
                                void openDocumentFile(
                                  null,
                                  carta.pdf_url,
                                  `NF-${nota.numero_nf}-CCe-${carta.sequencia}.pdf`,
                                  "view",
                                  `cce-${carta.sequencia}-pdf-view`,
                                )
                              }
                            >
                              {loadingFile === `cce-${carta.sequencia}-pdf-view` ? (
                                <Loader2 className="size-icone-sm animate-spin" />
                              ) : (
                                <ExternalLink className="size-icone-sm" />
                              )}
                              Visualizar PDF
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={loadingFile !== null}
                              onClick={() =>
                                void openDocumentFile(
                                  null,
                                  carta.pdf_url,
                                  `NF-${nota.numero_nf}-CCe-${carta.sequencia}.pdf`,
                                  "download",
                                  `cce-${carta.sequencia}-pdf-dl`,
                                )
                              }
                            >
                              {loadingFile === `cce-${carta.sequencia}-pdf-dl` ? (
                                <Loader2 className="size-icone-sm animate-spin" />
                              ) : (
                                <Download className="size-icone-sm" />
                              )}
                              Baixar PDF
                            </Button>
                          </>
                        )}
                        {carta.xml_url && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={loadingFile !== null}
                            onClick={() =>
                              void openDocumentFile(
                                null,
                                carta.xml_url,
                                `NF-${nota.numero_nf}-CCe-${carta.sequencia}.xml`,
                                "download",
                                `cce-${carta.sequencia}-xml-dl`,
                              )
                            }
                          >
                            {loadingFile === `cce-${carta.sequencia}-xml-dl` ? (
                              <Loader2 className="size-icone-sm animate-spin" />
                            ) : (
                              <FileCode2 className="size-icone-sm" />
                            )}
                            Baixar XML
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Metadados Fiscais */}
          <div className="grid gap-3 rounded-lg border border-border p-3.5 sm:grid-cols-2">
            <div>
              <p className="texto-small text-muted-foreground">Emitente</p>
              <p className="peso-medio">{nota.empresa_emissora || "—"}</p>
              <p className="texto-small text-muted-foreground">{formatCnpj(nota.cnpj_emissor)}</p>
            </div>
            <div>
              <p className="texto-small text-muted-foreground">Destinatário</p>
              <p className="peso-medio">{clienteNomeResolvido}</p>
              <p className="texto-small text-muted-foreground">{formatCnpj(nota.cliente_cnpj)}</p>
            </div>
            <div>
              <p className="texto-small text-muted-foreground">Emissão / Vencimento</p>
              <p className="peso-medio">
                {formatDateBR(nota.data_emissao)}
                {nota.data_vencimento ? ` · Venc. ${formatDateBR(nota.data_vencimento)}` : ""}
              </p>
            </div>
            <div>
              <p className="texto-small text-muted-foreground">Data de Lançamento</p>
              <p className="peso-medio">{formatDateTimeBR(nota.criado_em)}</p>
            </div>
            <div>
              <p className="texto-small text-muted-foreground">Categoria / CFOP</p>
              <p className="peso-medio">
                {nota.categoria_operacao || "—"}
                {nota.cfop ? ` · CFOP ${nota.cfop}` : ""}
              </p>
            </div>
            <div>
              <p className="texto-small text-muted-foreground">Protocolo de Autorização</p>
              <p className="peso-medio break-all">{protocoloExibido || "—"}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="texto-small text-muted-foreground">Chave de Acesso</p>
              <p className="font-mono texto-small break-all">{nota.chave_acesso || "—"}</p>
            </div>
            {bancoNome !== undefined && (
              <div className="sm:col-span-2">
                <p className="texto-small text-muted-foreground">Banco</p>
                <p className="peso-medio">{bancoNome || "Sem banco"}</p>
              </div>
            )}
            {nota.segmento_obs && (
              <div className="sm:col-span-2">
                <p className="texto-small text-muted-foreground">Segmento / OBS</p>
                <p className="peso-medio">{nota.segmento_obs}</p>
              </div>
            )}
            {nota.observacoes_adicionais && (
              <div className="sm:col-span-2">
                <p className="texto-small text-muted-foreground">Observações Adicionais</p>
                <p className="whitespace-pre-wrap break-words">{nota.observacoes_adicionais}</p>
              </div>
            )}
          </div>

          {/* Valores e Impostos */}
          <div className="rounded-lg border border-border p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
              <div>
                <p className="texto-small text-muted-foreground">Nome do Imposto</p>
                <p className="peso-medio">{resolveNomeImposto(nota)}</p>
              </div>
              <div className="flex gap-4 text-right">
                <div>
                  <p className="texto-small text-muted-foreground">Valor Total</p>
                  <p className="peso-titulo">{formatBRL(nota.valor_total_nf)}</p>
                </div>
                <div>
                  <p className="texto-small text-muted-foreground">Impostos</p>
                  <p className="peso-medio text-muted-foreground">
                    {formatBRL(nota.total_impostos)}
                  </p>
                </div>
                <div>
                  <p className="texto-small text-muted-foreground">Líquido</p>
                  <p className="peso-titulo text-status-concluida-fg">
                    {formatBRL(nota.valor_liquido)}
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 texto-small sm:grid-cols-5">
              <div>
                ICMS: <span className="peso-medio">{formatBRL(nota.valor_icms)}</span>
              </div>
              <div>
                ICMS ST: <span className="peso-medio">{formatBRL(nota.valor_icms_st)}</span>
              </div>
              <div>
                IPI: <span className="peso-medio">{formatBRL(nota.valor_ipi)}</span>
              </div>
              <div>
                PIS: <span className="peso-medio">{formatBRL(nota.valor_pis)}</span>
              </div>
              <div>
                COFINS: <span className="peso-medio">{formatBRL(nota.valor_cofins)}</span>
              </div>
              <div>
                ISS: <span className="peso-medio">{formatBRL(nota.valor_iss)}</span>
              </div>
              <div>
                IBS: <span className="peso-medio">{formatBRL(nota.valor_ibs)}</span>
              </div>
              <div>
                CBS: <span className="peso-medio">{formatBRL(nota.valor_cbs)}</span>
              </div>
              <div>
                IS: <span className="peso-medio">{formatBRL(nota.valor_is)}</span>
              </div>
            </div>
          </div>

          {/* Remoção exclusiva para Notas com Dados Especiais */}
          {nota.dados_especiais && (
            <div className="rounded-lg border border-destructive bg-status-parada-bg/20 p-3.5">
              {!confirmingRemove ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="texto-small peso-titulo text-destructive">
                      Nota com Dados Especiais
                    </p>
                    <p className="texto-small text-muted-foreground">
                      Esta nota possui permissão excepcional para remoção definitiva.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setConfirmingRemove(true)}
                  >
                    <Trash2 className="size-icone-sm" /> Remover Nota
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <Label
                    htmlFor="motivo-remocao"
                    className="texto-small peso-titulo text-destructive"
                  >
                    Confirme o motivo da remoção definitiva *
                  </Label>
                  <Textarea
                    id="motivo-remocao"
                    rows={2}
                    value={motivoRemocao}
                    onChange={(e) => setMotivoRemocao(e.target.value)}
                    placeholder="Descreva o motivo para remover esta nota especial..."
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmingRemove(false)}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={removing}
                      onClick={() => void handleRemoveEspecial()}
                    >
                      {removing ? (
                        <Loader2 className="size-icone-sm animate-spin" />
                      ) : (
                        <Trash2 className="size-icone-sm" />
                      )}
                      Confirmar Remoção
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogoConteudo>
    </Dialog>
  );
}
