/** Peças comuns às telas de documentos, vencimentos e romaneios (porte do S2). */
import { useEffect, useRef, useState } from "react";
import { FileText, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { logAudit } from "@/lib/s2/auditoria";
import { db } from "@/lib/s2/db";
import { formatCnpj, uploadPdf, useRefreshAll, type Emissor } from "@/lib/s2/gestao";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogoConteudo,
  DialogoDescricao,
  DialogoTitulo,
} from "../ui";

/** Campo de data que limita o ano a 4 dígitos (o navegador aceita 6 em type="date"). */
export function DateInput({
  id,
  value,
  onChange,
  className,
  disabled,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
}) {
  function handle(next: string) {
    if (!next) return onChange("");
    const [year, ...rest] = next.split("-");
    if (year && year.length > 4) return onChange([year.slice(0, 4), ...rest].join("-"));
    onChange(next);
  }
  return (
    <Input
      id={id}
      type="date"
      min="1900-01-01"
      max="9999-12-31"
      disabled={disabled}
      className={className}
      value={value}
      onChange={(e) => handle(e.target.value)}
    />
  );
}

function ehPdf(file: File) {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

/** Área para arrastar ou escolher um PDF. */
export function PdfDropzone({
  file,
  onFile,
  accept = "application/pdf",
  texto = "Arraste o PDF ou clique para selecionar",
  ajuda = "Somente arquivos .pdf",
  validar = ehPdf,
}: {
  file: File | null;
  onFile: (file: File | null) => void;
  accept?: string;
  texto?: string;
  ajuda?: string;
  validar?: (file: File) => boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [sobre, setSobre] = useState(false);

  function escolher(f: File | null) {
    if (f && !validar(f)) {
      toast.error("Selecione somente arquivos no formato .pdf.");
      return;
    }
    onFile(f);
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          ref.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setSobre(true);
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSobre(false);
        escolher(e.dataTransfer.files?.[0] ?? null);
      }}
      onClick={() => ref.current?.click()}
      className={cn(
        "flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed px-4 py-6 text-center fluido",
        sobre ? "border-primary bg-secondary" : "border-input bg-muted/50 hover:bg-muted",
      )}
    >
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => escolher(e.target.files?.[0] ?? null)}
      />
      {file ? (
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-md border border-border bg-card px-3 py-2">
          <FileText aria-hidden className="size-icone-sm text-muted-foreground" />
          <span className="peso-medio">{file.name}</span>
          <button
            type="button"
            aria-label="Remover arquivo selecionado"
            onClick={(e) => {
              e.stopPropagation();
              onFile(null);
              if (ref.current) ref.current.value = "";
            }}
            className="rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X aria-hidden className="size-icone-sm" />
          </button>
        </div>
      ) : (
        <>
          <UploadCloud aria-hidden className="size-icone-md text-muted-foreground" />
          <p className="peso-medio">{texto}</p>
          <p className="texto-small text-muted-foreground">{ajuda}</p>
        </>
      )}
    </div>
  );
}

const TOM_STATUS: Record<string, string> = {
  Vigente: "bg-status-concluida-bg text-status-concluida-fg",
  Concluído: "bg-status-concluida-bg text-status-concluida-fg",
  Vencido: "bg-status-parada-bg text-status-parada-fg",
  "Em Cotação": "bg-secondary text-secondary-foreground",
  "Em Análise": "bg-secondary text-secondary-foreground",
  "Aguardando Emissão": "bg-status-aguardando-bg text-status-aguardando-fg",
  "Pendente Assinatura": "bg-status-aguardando-bg text-status-aguardando-fg",
  "Pendente de PDF": "bg-status-aguardando-bg text-status-aguardando-fg",
  Inativo: "bg-muted text-muted-foreground",
};

/** Status de documento ou romaneio, sempre com a palavra. */
export function StatusDoc({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 texto-small peso-medio whitespace-nowrap",
        TOM_STATUS[status] ?? "bg-muted text-muted-foreground",
        className,
      )}
    >
      {status}
    </span>
  );
}

/** Cadastro/edição de razão social (emissor) com logotipo. */
export function IssuerDialog({
  open,
  onOpenChange,
  onCreated,
  issuer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (id: string) => void;
  issuer?: Emissor | null;
}) {
  const editing = !!issuer;
  const [name, setName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const refresh = useRefreshAll();

  useEffect(() => {
    if (!open) return;
    setName(issuer?.name ?? "");
    setCnpj(issuer?.cnpj ? formatCnpj(issuer.cnpj) : "");
    setLogo(null);
  }, [open, issuer]);

  async function save() {
    if (!name.trim()) {
      toast.error("Informe o nome da empresa.");
      return;
    }
    setSaving(true);
    try {
      let logoPatch: { logo_url?: string; logo_name?: string } = {};
      if (logo) {
        const path = await uploadPdf(logo, "logotipos");
        logoPatch = { logo_url: path, logo_name: logo.name };
      }
      const values = { name: name.trim(), cnpj: cnpj.trim() || null, ...logoPatch };
      if (editing && issuer) {
        const { error } = await db().from("issuers").update(values).eq("id", issuer.id);
        if (error) throw error;
        await logAudit("EDITOU", `Razão social: ${values.name}`);
        toast.success("Razão social atualizada.");
      } else {
        const { data, error } = await db().from("issuers").insert(values).select("id").single();
        if (error) throw error;
        await logAudit("CRIOU", `Razão social: ${values.name}`);
        toast.success("Razão social cadastrada.");
        onCreated?.((data as { id: string }).id);
      }
      refresh();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogoConteudo className="w-[min(92vw,28rem)]">
        <DialogHeader>
          <DialogoTitulo>
            {editing ? "Editar razão social" : "Cadastrar nova razão social"}
          </DialogoTitulo>
          <DialogoDescricao>
            A logo enviada é usada no cabeçalho do PDF do romaneio e nas etiquetas.
          </DialogoDescricao>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="emp-nome">Nome da empresa</Label>
            <Input id="emp-nome" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="emp-cnpj">CNPJ</Label>
            <Input
              id="emp-cnpj"
              inputMode="numeric"
              placeholder="00.000.000/0000-00"
              value={cnpj}
              onChange={(e) => setCnpj(formatCnpj(e.target.value))}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="emp-logo">
              {editing ? "Trocar logotipo (PNG, JPG ou SVG)" : "Logotipo (PNG, JPG ou SVG)"}
            </Label>
            <Input
              id="emp-logo"
              type="file"
              accept="image/png,image/svg+xml,image/jpeg"
              onChange={(e) => setLogo(e.target.files?.[0] ?? null)}
            />
            {logo ? <p className="texto-small text-muted-foreground">{logo.name}</p> : null}
            {editing && !logo && issuer?.logo_name ? (
              <p className="texto-small text-muted-foreground">Atual: {issuer.logo_name}</p>
            ) : null}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? "Salvando…" : editing ? "Salvar alterações" : "Cadastrar"}
          </Button>
        </DialogFooter>
      </DialogoConteudo>
    </Dialog>
  );
}

/** Rótulos das frequências de renovação usados nos formulários. */
export const ROTULO_FREQUENCIA: Record<string, string> = {
  Mensal: "Mensal (30 dias)",
  Trimestral: "Trimestral (90 dias)",
  Semestral: "Semestral (6 meses)",
  Anual: "Anual (1 ano)",
  Bienal: "Bienal (2 anos)",
  Trienal: "Trienal (3 anos)",
};
