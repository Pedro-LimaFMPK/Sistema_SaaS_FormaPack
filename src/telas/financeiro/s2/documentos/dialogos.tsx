/** Diálogos de documentos (porte do S2): cadastro/edição, atualização, histórico e alerta. */
import { useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  History,
  Paperclip,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { logAudit } from "@/lib/s2/auditoria";
import { db } from "@/lib/s2/db";
import { docPurpose } from "@/lib/s2/doc-purpose";
import {
  CATEGORIES,
  RENEWAL_FREQUENCIES,
  daysUntil,
  formatCnpj,
  formatDate,
  openPdf,
  resolverVersoes,
  uploadPdf,
  useEmissores,
  useRefreshAll,
  useVersoes,
  type Documento,
  type Subelemento,
  type VersaoDocumento,
} from "@/lib/s2/gestao";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogoConteudo,
  DialogoDescricao,
  DialogoTitulo,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui";
import { DateInput, IssuerDialog, PdfDropzone, ROTULO_FREQUENCIA, StatusDoc } from "./comum";

function Campo({ id, rotulo, children }: { id?: string; rotulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
    </div>
  );
}

const vazio = {
  name: "",
  category: "Bombeiros",
  purpose: "",
  notes: "",
  issuer_id: "",
  renewal_frequency: "Anual",
  renewal_custom_days: "",
};
const laudoVazio = { name: "", issue_date: "", expiry_date: "", notes: "" };
type Passo = "base" | "pdf" | "confirm" | "laudo" | "again";

/** Payload cadastral comum ao diálogo e à página de novo documento. */
export function payloadDocumento(form: typeof vazio) {
  return {
    name: form.name.trim(),
    category: form.category || "Outros",
    purpose: form.purpose.trim() || null,
    notes: form.notes.trim() || null,
    issuer_id: form.issuer_id || null,
    renewal_frequency: form.renewal_frequency || "Indeterminado",
    renewal_custom_days:
      form.renewal_frequency === "Personalizado" && form.renewal_custom_days
        ? Number(form.renewal_custom_days)
        : null,
  };
}

/** Campos cadastrais do documento (nome, empresa, categoria, renovação, finalidade, observações). */
export function CamposCadastrais({
  form,
  setForm,
  categorias = CATEGORIES,
  aoNovaCategoria,
}: {
  form: typeof vazio;
  setForm: (f: typeof vazio) => void;
  categorias?: readonly string[];
  aoNovaCategoria?: () => void;
}) {
  const { data: emissores = [] } = useEmissores();
  const [issuerOpen, setIssuerOpen] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <Campo id="doc-nome" rotulo="Nome do documento">
        <Input
          id="doc-nome"
          placeholder="Ex.: Controle de Pragas"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
      </Campo>
      <Campo rotulo="Empresa">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1">
            <Select
              value={form.issuer_id || "none"}
              onValueChange={(v) => setForm({ ...form, issuer_id: v === "none" ? "" : v })}
            >
              <SelectTrigger aria-label="Empresa">
                <SelectValue placeholder="Selecione a empresa" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem empresa vinculada</SelectItem>
                {emissores.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.name}
                    {e.cnpj ? ` • ${formatCnpj(e.cnpj)}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="button" variant="outline" onClick={() => setIssuerOpen(true)}>
            <Plus aria-hidden /> Nova empresa
          </Button>
        </div>
      </Campo>
      <Campo rotulo="Categoria">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1">
            <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
              <SelectTrigger aria-label="Categoria">
                <SelectValue placeholder="Selecione uma categoria" />
              </SelectTrigger>
              <SelectContent>
                {categorias.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {aoNovaCategoria ? (
            <Button type="button" variant="outline" onClick={aoNovaCategoria}>
              <Plus aria-hidden /> Nova categoria
            </Button>
          ) : null}
        </div>
      </Campo>
      <Campo rotulo="Frequência de renovação">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1">
            <Select
              value={form.renewal_frequency}
              onValueChange={(v) => setForm({ ...form, renewal_frequency: v })}
            >
              <SelectTrigger aria-label="Frequência de renovação">
                <SelectValue placeholder="Selecione o ciclo" />
              </SelectTrigger>
              <SelectContent>
                {RENEWAL_FREQUENCIES.map((f) => (
                  <SelectItem key={f} value={f}>
                    {ROTULO_FREQUENCIA[f] ?? f}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {form.renewal_frequency === "Personalizado" ? (
            <Input
              type="number"
              min={1}
              aria-label="Ciclo personalizado em dias"
              placeholder="Dias (ex.: 45)"
              className="w-40"
              value={form.renewal_custom_days}
              onChange={(e) => setForm({ ...form, renewal_custom_days: e.target.value })}
            />
          ) : null}
        </div>
      </Campo>
      <Campo id="doc-finalidade" rotulo="Finalidade / para que serve">
        <Textarea
          id="doc-finalidade"
          rows={3}
          placeholder="Explique por que a empresa precisa deste documento e sua obrigatoriedade legal."
          value={form.purpose}
          onChange={(e) => setForm({ ...form, purpose: e.target.value })}
        />
      </Campo>
      <Campo id="doc-obs" rotulo="Observações">
        <Textarea
          id="doc-obs"
          rows={3}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </Campo>
      <IssuerDialog
        open={issuerOpen}
        onOpenChange={setIssuerOpen}
        onCreated={(id) => setForm({ ...form, issuer_id: id })}
      />
    </div>
  );
}

export { vazio as DOCUMENTO_VAZIO };

function validarCiclo(form: typeof vazio) {
  if (!form.name.trim()) {
    toast.error("Informe o nome do documento.");
    return false;
  }
  if (
    form.renewal_frequency === "Personalizado" &&
    (!form.renewal_custom_days || Number(form.renewal_custom_days) < 1)
  ) {
    toast.error("Informe um ciclo personalizado válido (em dias).");
    return false;
  }
  return true;
}

/** Cadastro (em 2 passos, com laudos correlacionados) e edição dos dados cadastrais. */
export function DocumentDialog({
  open,
  onOpenChange,
  documento,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documento: Documento | null;
}) {
  const isEdit = !!documento;
  const [form, setForm] = useState(vazio);
  const [saving, setSaving] = useState(false);
  const [passo, setPasso] = useState<Passo>("base");
  const [docId, setDocId] = useState<string | null>(null);
  const [principal, setPrincipal] = useState({ issue_date: "", expiry_date: "" });
  const [principalFile, setPrincipalFile] = useState<File | null>(null);
  const [laudo, setLaudo] = useState(laudoVazio);
  const [laudoFile, setLaudoFile] = useState<File | null>(null);
  const [laudos, setLaudos] = useState(0);
  const refresh = useRefreshAll();

  useEffect(() => {
    if (!open) return;
    setPasso("base");
    setDocId(null);
    setPrincipal({ issue_date: "", expiry_date: "" });
    setPrincipalFile(null);
    setLaudo(laudoVazio);
    setLaudoFile(null);
    setLaudos(0);
    setForm(
      documento
        ? {
            name: documento.name,
            category: documento.category,
            purpose: documento.purpose ?? "",
            notes: documento.notes ?? "",
            issuer_id: documento.issuer_id ?? "",
            renewal_frequency: documento.renewal_frequency ?? "Indeterminado",
            renewal_custom_days: documento.renewal_custom_days
              ? String(documento.renewal_custom_days)
              : "",
          }
        : vazio,
    );
  }, [open, documento]);

  function fechar() {
    onOpenChange(false);
    refresh();
  }

  async function salvar() {
    if (!validarCiclo(form)) return;
    setSaving(true);
    try {
      const payload = payloadDocumento(form);
      if (isEdit && documento) {
        const { error } = await db().from("documents").update(payload).eq("id", documento.id);
        if (error) throw error;
        await logAudit("EDITOU", `Documento: ${payload.name}`, `Categoria: ${payload.category}`);
        toast.success("Dados cadastrais atualizados.");
        fechar();
        return;
      }
      if (!principalFile) {
        toast.error("Anexe o PDF principal do documento.");
        return;
      }
      if (
        principal.issue_date &&
        principal.expiry_date &&
        principal.expiry_date < principal.issue_date
      ) {
        toast.error("A data de vencimento deve ser posterior à data de emissão.");
        return;
      }
      const path = await uploadPdf(principalFile, "documentos");
      const { data, error } = await db()
        .from("documents")
        .insert({
          ...payload,
          status: "Vigente",
          issue_date: principal.issue_date || null,
          expiry_date: principal.expiry_date || null,
          file_url: path,
          file_name: principalFile.name,
        })
        .select("id")
        .single();
      if (error) throw error;
      await logAudit(
        "CRIOU",
        `Documento: ${payload.name}`,
        `Categoria: ${payload.category} • PDF principal anexado`,
      );
      setDocId((data as { id: string }).id);
      setPasso("confirm");
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function salvarLaudo() {
    if (!docId) return;
    if (!laudo.name.trim()) {
      toast.error("Informe o nome do laudo ou anexo.");
      return;
    }
    setSaving(true);
    try {
      let arquivo: { file_url?: string; file_name?: string } = {};
      if (laudoFile) {
        arquivo = {
          file_url: await uploadPdf(laudoFile, "subelementos"),
          file_name: laudoFile.name,
        };
      }
      const { error } = await db()
        .from("document_subitems")
        .insert({
          document_id: docId,
          name: laudo.name.trim(),
          issue_date: laudo.issue_date || null,
          expiry_date: laudo.expiry_date || null,
          status: "Vigente",
          notes: laudo.notes || null,
          ...arquivo,
        });
      if (error) throw error;
      await logAudit("CRIOU", `Laudo correlacionado: ${laudo.name}`, `Documento: ${form.name}`);
      setLaudos((n) => n + 1);
      setLaudo(laudoVazio);
      setLaudoFile(null);
      setPasso("again");
      refresh();
      toast.success("Laudo vinculado ao documento.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar o laudo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (!v ? fechar() : onOpenChange(v))}>
      <DialogoConteudo className="w-[min(94vw,36rem)]">
        {passo === "base" && (
          <>
            <DialogHeader>
              <DialogoTitulo>
                {isEdit ? "Editar dados cadastrais" : "Cadastrar novo documento"}
              </DialogoTitulo>
              <DialogoDescricao>
                {isEdit
                  ? "Altere o nome, a empresa, a categoria, a finalidade ou as observações."
                  : "Passo 1 de 2 — preencha os dados cadastrais do documento."}
              </DialogoDescricao>
            </DialogHeader>
            <CamposCadastrais form={form} setForm={setForm} />
            <DialogFooter>
              <Button variant="outline" onClick={fechar}>
                Cancelar
              </Button>
              {isEdit ? (
                <Button onClick={() => void salvar()} disabled={saving}>
                  {saving ? "Salvando…" : "Salvar"}
                </Button>
              ) : (
                <Button onClick={() => validarCiclo(form) && setPasso("pdf")}>
                  Avançar para anexar arquivo
                </Button>
              )}
            </DialogFooter>
          </>
        )}

        {passo === "pdf" && (
          <>
            <DialogHeader>
              <DialogoTitulo>Anexar PDF principal</DialogoTitulo>
              <DialogoDescricao>
                Passo 2 de 2 — informe as datas e anexe o PDF principal de “{form.name}”.
              </DialogoDescricao>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo id="doc-emissao" rotulo="Data de emissão">
                  <DateInput
                    id="doc-emissao"
                    value={principal.issue_date}
                    onChange={(v) => setPrincipal({ ...principal, issue_date: v })}
                  />
                </Campo>
                <Campo id="doc-venc" rotulo="Data de vencimento">
                  <DateInput
                    id="doc-venc"
                    value={principal.expiry_date}
                    onChange={(v) => setPrincipal({ ...principal, expiry_date: v })}
                  />
                </Campo>
              </div>
              <p className="texto-small text-muted-foreground">
                Deixe o vencimento em branco para documentos sem vencimento.
              </p>
              <Campo rotulo="PDF principal">
                <PdfDropzone file={principalFile} onFile={setPrincipalFile} />
              </Campo>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPasso("base")} disabled={saving}>
                <ArrowLeft aria-hidden /> Voltar
              </Button>
              <Button onClick={() => void salvar()} disabled={saving}>
                {saving ? "Salvando…" : "Salvar documento"}
              </Button>
            </DialogFooter>
          </>
        )}

        {(passo === "confirm" || passo === "again") && (
          <>
            <DialogHeader>
              <DialogoTitulo className="flex items-center gap-2">
                <CheckCircle2 aria-hidden className="size-icone-md text-status-concluida-fg" />
                {passo === "confirm" ? "Documento e PDF principal salvos" : "Laudo adicionado"}
              </DialogoTitulo>
              <DialogoDescricao>
                {passo === "confirm"
                  ? "Deseja adicionar algum laudo ou documento correlacionado a este registro?"
                  : `${laudos} laudo(s) vinculado(s). Deseja incluir mais um laudo a este documento?`}
              </DialogoDescricao>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={fechar}>
                Concluir
              </Button>
              <Button onClick={() => setPasso("laudo")}>
                <Plus aria-hidden />
                {passo === "confirm" ? "Adicionar laudo correlacionado" : "Adicionar outro"}
              </Button>
            </DialogFooter>
          </>
        )}

        {passo === "laudo" && (
          <>
            <DialogHeader>
              <DialogoTitulo>Laudo correlacionado</DialogoTitulo>
              <DialogoDescricao>
                Vincule um laudo ou anexo ao documento “{form.name}”.
              </DialogoDescricao>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              <Campo id="laudo-nome" rotulo="Nome do laudo / anexo">
                <Input
                  id="laudo-nome"
                  placeholder="Ex.: Laudo de Desratização, Guia TCFA"
                  value={laudo.name}
                  onChange={(e) => setLaudo({ ...laudo, name: e.target.value })}
                />
              </Campo>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo id="laudo-emissao" rotulo="Data de emissão">
                  <DateInput
                    id="laudo-emissao"
                    value={laudo.issue_date}
                    onChange={(v) => setLaudo({ ...laudo, issue_date: v })}
                  />
                </Campo>
                <Campo id="laudo-venc" rotulo="Data de vencimento">
                  <DateInput
                    id="laudo-venc"
                    value={laudo.expiry_date}
                    onChange={(v) => setLaudo({ ...laudo, expiry_date: v })}
                  />
                </Campo>
              </div>
              <Campo id="laudo-obs" rotulo="Observações">
                <Textarea
                  id="laudo-obs"
                  rows={3}
                  value={laudo.notes}
                  onChange={(e) => setLaudo({ ...laudo, notes: e.target.value })}
                />
              </Campo>
              <Campo rotulo="Arquivo PDF">
                <PdfDropzone file={laudoFile} onFile={setLaudoFile} />
              </Campo>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={fechar} disabled={saving}>
                Cancelar
              </Button>
              <Button onClick={() => void salvarLaudo()} disabled={saving}>
                {saving ? "Salvando…" : "Salvar laudo"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogoConteudo>
    </Dialog>
  );
}

/** Nova versão do documento; a atual vai para o histórico. */
export function DocumentUpdateDialog({
  documento,
  onOpenChange,
}: {
  documento: Documento | null;
  onOpenChange: (open: boolean) => void;
}) {
  const refresh = useRefreshAll();
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!documento) return;
    setIssueDate("");
    setExpiryDate("");
    setFile(null);
  }, [documento]);

  async function salvar() {
    if (!documento || !issueDate || !expiryDate || !file) return;
    if (expiryDate < issueDate) {
      toast.error("A data de vencimento deve ser posterior à data de emissão.");
      return;
    }
    setSaving(true);
    let versionId: string | null = null;
    try {
      const path = await uploadPdf(file, `documentos/${documento.id}`);
      const { data: arquivada, error: e1 } = await db()
        .from("document_versions")
        .insert({
          document_id: documento.id,
          issue_date: documento.issue_date,
          expiry_date: documento.expiry_date,
          year: documento.issue_date ? Number(documento.issue_date.slice(0, 4)) : null,
          file_url: documento.file_url,
          file_name: documento.file_name,
          notes: "Versão anterior",
        })
        .select("id")
        .single();
      if (e1) throw e1;
      versionId = (arquivada as { id: string }).id;
      const { error: e2 } = await db()
        .from("documents")
        .update({
          issue_date: issueDate,
          expiry_date: expiryDate,
          file_url: path,
          file_name: file.name,
        })
        .eq("id", documento.id);
      if (e2) throw e2;
      await logAudit(
        "EDITOU",
        `Documento: ${documento.name}`,
        `Nova emissão: ${issueDate} · Novo vencimento: ${expiryDate}`,
      );
      refresh();
      onOpenChange(false);
      toast.success("Atualização incluída e versão anterior arquivada.");
    } catch (error) {
      if (versionId) await db().from("document_versions").delete().eq("id", versionId);
      toast.error(
        error instanceof Error ? error.message : "Não foi possível incluir a atualização.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={!!documento} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogoConteudo className="w-[min(92vw,32rem)]">
        <DialogHeader>
          <DialogoTitulo>Incluir atualização</DialogoTitulo>
          <DialogoDescricao>
            Nova versão de “{documento?.name}”. A versão atual será guardada no histórico.
          </DialogoDescricao>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Campo id="upd-emissao" rotulo="Nova data de emissão">
            <DateInput id="upd-emissao" value={issueDate} onChange={setIssueDate} />
          </Campo>
          <Campo id="upd-venc" rotulo="Nova data de vencimento">
            <DateInput id="upd-venc" value={expiryDate} onChange={setExpiryDate} />
          </Campo>
          <Campo rotulo="Novo arquivo (PDF)">
            <PdfDropzone file={file} onFile={setFile} />
          </Campo>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!issueDate || !expiryDate || !file || saving}
            onClick={() => void salvar()}
          >
            <Upload aria-hidden />
            {saving ? "Salvando…" : "Salvar atualização"}
          </Button>
        </DialogFooter>
      </DialogoConteudo>
    </Dialog>
  );
}

/** Finalidade e histórico de versões (cotações/avaliações de fornecedor ficaram com Compras). */
export function DocumentDetailDialog({
  documento,
  onOpenChange,
}: {
  documento: Documento | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: versoes = [] } = useVersoes(documento?.id ?? null);
  return (
    <Dialog open={!!documento} onOpenChange={onOpenChange}>
      <DialogoConteudo className="w-[min(94vw,42rem)]">
        {documento ? (
          <>
            <DialogHeader>
              <DialogoTitulo className="flex flex-wrap items-center gap-2">
                {documento.name} <StatusDoc status={documento.status} />
              </DialogoTitulo>
              <DialogoDescricao>
                {documento.category} · {documento.notes ?? "Sem observações"}
              </DialogoDescricao>
            </DialogHeader>
            <div className="rounded-md border border-border bg-muted/50 p-3">
              <p className="texto-rotulo text-muted-foreground">Finalidade / para que serve</p>
              <p className="mt-1">{docPurpose(documento)}</p>
            </div>
            <h3 className="mt-5 mb-2 texto-rotulo text-muted-foreground">Histórico de versões</h3>
            <ul className="flex flex-col gap-2">
              {versoes.map((v) => (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
                >
                  <div>
                    <p className="peso-medio">{v.file_name ?? "Arquivo"}</p>
                    <p className="texto-small text-muted-foreground">
                      Emissão:{" "}
                      {v.issue_date ? formatDate(v.issue_date) : (v.year ?? "não informada")} ·
                      Vencimento:{" "}
                      {v.expiry_date
                        ? formatDate(v.expiry_date)
                        : v.issue_date
                          ? "indeterminado"
                          : "não informado"}
                    </p>
                    <p className="texto-small text-muted-foreground">
                      {v.notes ?? "Versão anterior"}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!v.file_url}
                    onClick={async () => {
                      if (!(await openPdf(v.file_url)))
                        toast.error("Esta versão não possui PDF anexado.");
                    }}
                  >
                    <Download aria-hidden /> Abrir
                  </Button>
                </li>
              ))}
              {versoes.length === 0 ? (
                <p className="text-muted-foreground">Nenhuma versão anterior arquivada.</p>
              ) : null}
            </ul>
          </>
        ) : null}
      </DialogoConteudo>
    </Dialog>
  );
}

const CHAVE_ALERTA = "alerta-vencimentos-visto";

/** Resumo dos vencidos e dos que vencem em 60 dias, uma vez por sessão. */
export function ExpiryAlertDialog({ documentos }: { documentos: Documento[] }) {
  const [open, setOpen] = useState(false);
  const ativos = documentos.filter((d) => d.status !== "Inativo");
  const vencidos = ativos.filter((d) => {
    const dias = daysUntil(d.expiry_date);
    return dias !== null && dias < 0;
  });
  const aVencer = ativos.filter((d) => {
    const dias = daysUntil(d.expiry_date);
    return dias !== null && dias >= 0 && dias <= 60;
  });
  const total = vencidos.length + aVencer.length;

  useEffect(() => {
    if (total === 0 || sessionStorage.getItem(CHAVE_ALERTA)) return;
    sessionStorage.setItem(CHAVE_ALERTA, "1");
    setOpen(true);
  }, [total]);

  if (total === 0) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogoConteudo className="w-[min(92vw,32rem)]">
        <DialogHeader>
          <DialogoTitulo className="flex items-center gap-2">
            <AlertTriangle aria-hidden className="size-icone-md text-destructive" />
            Atenção: documentos exigem ação
          </DialogoTitulo>
          <DialogoDescricao>
            Resumo automático dos vencimentos no momento do acesso.
          </DialogoDescricao>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          {vencidos.length > 0 ? (
            <section>
              <p className="mb-2 flex items-center gap-2 peso-titulo text-destructive">
                <AlertTriangle aria-hidden className="size-icone-sm" /> Documentos vencidos (
                {vencidos.length})
              </p>
              <ul className="flex flex-col gap-1">
                {vencidos.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded-md bg-status-parada-bg px-3 py-2 text-status-parada-fg"
                  >
                    <span className="peso-medio">{d.name}</span>
                    <span className="texto-small">venceu em {formatDate(d.expiry_date)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {aVencer.length > 0 ? (
            <section>
              <p className="mb-2 flex items-center gap-2 peso-titulo">
                <CalendarClock aria-hidden className="size-icone-sm" /> Vencendo nos próximos 60
                dias ({aVencer.length})
              </p>
              <ul className="flex flex-col gap-1">
                {aVencer.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/50 px-3 py-2"
                  >
                    <span className="peso-medio">{d.name}</span>
                    <span className="texto-small text-muted-foreground">
                      {formatDate(d.expiry_date)} · faltam {daysUntil(d.expiry_date)} dias
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
        <DialogFooter>
          <Button onClick={() => setOpen(false)}>Entendi</Button>
        </DialogFooter>
      </DialogoConteudo>
    </Dialog>
  );
}

type Origem = "atual" | "versao" | "laudo";
type Arquivo = {
  key: string;
  nome: string;
  emissao: string | null;
  vencimento: string | null;
  url: string | null;
  notas?: string | null;
  origem: Origem;
};

async function removerArquivo(path: string | null) {
  if (!path || /^https?:\/\//i.test(path)) return;
  await db().storage.from("documentos").remove([path]);
}

/** Arquivos do documento: PDF vigente, laudos correlacionados e versões anteriores. */
export function DocumentFilesPanel({
  documento,
  versoes,
  subelementos,
}: {
  documento: Documento;
  versoes: VersaoDocumento[];
  subelementos: Subelemento[];
}) {
  const qc = useQueryClient();
  const [alvo, setAlvo] = useState<Arquivo | null>(null);
  const { vigente: base, historico } = resolverVersoes(documento, versoes);
  const origemDe = (k: string): Origem => (k === "atual" ? "atual" : "versao");
  const vigente: Arquivo | null = base ? { ...base, origem: origemDe(base.key) } : null;
  const anteriores: Arquivo[] = historico.map((a) => ({ ...a, origem: origemDe(a.key) }));
  const laudos: Arquivo[] = subelementos.map((s) => ({
    key: s.id,
    nome: s.name,
    emissao: s.issue_date,
    vencimento: s.expiry_date,
    url: s.file_url,
    notas: s.notes,
    origem: "laudo",
  }));

  async function excluir(a: Arquivo) {
    try {
      if (a.origem === "laudo") {
        const { error } = await db().from("document_subitems").delete().eq("id", a.key);
        if (error) throw error;
      } else if (a.origem === "versao") {
        const { error } = await db().from("document_versions").delete().eq("id", a.key);
        if (error) throw error;
      } else {
        // PDF principal: promove a versão de maior vencimento, se houver.
        const proxima = [...versoes].sort((x, y) => {
          if (x.expiry_date === y.expiry_date) return 0;
          if (!x.expiry_date) return -1;
          if (!y.expiry_date) return 1;
          return x.expiry_date < y.expiry_date ? 1 : -1;
        })[0];
        if (proxima) {
          const { error } = await db()
            .from("documents")
            .update({
              file_url: proxima.file_url,
              file_name: proxima.file_name,
              issue_date: proxima.issue_date,
              expiry_date: proxima.expiry_date,
            })
            .eq("id", documento.id);
          if (error) throw error;
          const { error: e2 } = await db().from("document_versions").delete().eq("id", proxima.id);
          if (e2) throw e2;
        } else {
          const { error } = await db()
            .from("documents")
            .update({ file_url: null, file_name: null, status: "Pendente de PDF" })
            .eq("id", documento.id);
          if (error) throw error;
        }
      }
      await removerArquivo(a.url);
      await logAudit("EXCLUIU", `Arquivo do documento: ${documento.name}`, a.nome);
      void qc.invalidateQueries();
      toast.success("Arquivo excluído.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir este arquivo.");
    } finally {
      setAlvo(null);
    }
  }

  function Item({ a }: { a: Arquivo }) {
    return (
      <li className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5">
        <FileText aria-hidden className="size-icone-sm shrink-0 text-muted-foreground" />
        <span className="peso-medio break-words">{a.nome}</span>
        <span className="rounded-sm bg-muted px-2 py-0.5 texto-small text-muted-foreground">
          {formatDate(a.emissao)} a {a.vencimento ? formatDate(a.vencimento) : "Indeterminado"}
        </span>
        {a.notas ? <span className="texto-small text-muted-foreground">{a.notas}</span> : null}
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={async () => {
            if (!(await openPdf(a.url))) toast.info("Este item ainda não possui PDF anexado.");
          }}
        >
          <ExternalLink aria-hidden /> Abrir PDF
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Excluir ${a.nome}`}
          className="text-destructive"
          onClick={() => setAlvo(a)}
        >
          <Trash2 aria-hidden />
        </Button>
      </li>
    );
  }

  if (!vigente && anteriores.length === 0 && laudos.length === 0) {
    return (
      <p className="texto-small text-muted-foreground">Nenhum arquivo anexado a este documento.</p>
    );
  }

  const blocos: { titulo: string; icone: ReactNode; itens: Arquivo[] }[] = [
    {
      titulo: "PDF vigente atual",
      icone: <FileText aria-hidden className="size-icone-sm" />,
      itens: vigente ? [vigente] : [],
    },
    {
      titulo: "Laudos correlacionados",
      icone: <Paperclip aria-hidden className="size-icone-sm" />,
      itens: laudos,
    },
    {
      titulo: "Vigências anteriores / histórico",
      icone: <History aria-hidden className="size-icone-sm" />,
      itens: anteriores,
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      {blocos
        .filter((b) => b.itens.length > 0)
        .map((b) => (
          <div key={b.titulo} className="flex flex-col gap-1.5">
            <p className="flex items-center gap-1.5 texto-rotulo text-muted-foreground">
              {b.icone}
              {b.titulo}
            </p>
            <ul className="flex flex-col gap-1.5">
              {b.itens.map((a) => (
                <Item key={a.key} a={a} />
              ))}
            </ul>
          </div>
        ))}
      <DialogoConfirmar
        aberto={!!alvo}
        aoFechar={() => setAlvo(null)}
        titulo="Apagar este arquivo do histórico?"
        texto={`${alvo?.nome ?? ""} — esta ação não poderá ser desfeita.`}
        rotulo="Excluir arquivo"
        aoConfirmar={() => alvo && void excluir(alvo)}
      />
    </div>
  );
}
