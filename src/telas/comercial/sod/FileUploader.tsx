import { useRef, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { Selo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { SelectNativo } from "@/components/ui/select-nativo";
import type { Attachment, AttachmentClassification } from "@/lib/s1/pricing";
import {
  ACCEPTED_EXT,
  attachmentExt,
  deleteAttachment,
  formatBytes,
  isAcceptedFile,
  uploadAttachment,
} from "@/lib/s1/uploads";
import { abrirArquivo, baixarArquivo } from "./arquivos";

/** Porte de S1 FileUploader: anexos de apoio do item (até 10 MB cada, bucket privado). */
const CLASSIFICACOES: AttachmentClassification[] = [
  "Arte / Referência Visual",
  "Faca Técnica / Desenho Estrutural",
];
const LIMITE = 10 * 1024 * 1024;

export function FileUploader({
  itemId,
  attachments,
  onChange,
}: {
  itemId: string;
  attachments: Attachment[];
  onChange: (next: Attachment[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [removendo, setRemovendo] = useState<Attachment | null>(null);

  async function receber(files: FileList | null) {
    if (!files?.length) return;
    const lista = Array.from(files);
    const invalidos = lista.filter((f) => !isAcceptedFile(f));
    if (invalidos.length)
      toast.error(`Formato não aceito: ${invalidos.map((f) => f.name).join(", ")}`);
    const grandes = lista.filter((f) => f.size > LIMITE);
    if (grandes.length) {
      toast.error(
        `Arquivo muito grande. O limite máximo permitido é de 10MB por arquivo. (${grandes.map((f) => f.name).join(", ")})`,
      );
    }
    const validos = lista.filter((f) => isAcceptedFile(f) && f.size <= LIMITE);
    if (!validos.length) return;
    setEnviando(true);
    try {
      const next = [...attachments];
      let enviados = 0;
      for (const f of validos) {
        try {
          next.push(await uploadAttachment(f, itemId, "Arte / Referência Visual"));
          enviados++;
        } catch (e) {
          toast.error(`${f.name}: ${e instanceof Error ? e.message : "Falha no upload"}`);
        }
      }
      onChange(next);
      if (enviados) toast.success(`${enviados} arquivo(s) enviado(s).`);
    } finally {
      setEnviando(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remover(att: Attachment) {
    onChange(attachments.filter((a) => a.id !== att.id));
    try {
      await deleteAttachment(att);
      toast.success("Arquivo removido.");
    } catch {
      /* o arquivo já pode ter sido removido */
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label
        className={
          "flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed px-4 py-6 text-center fluido " +
          (enviando ? "border-primary bg-secondary" : "border-border bg-muted hover:border-primary")
        }
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED_EXT.map((e) => "." + e).join(",")}
          onChange={(e) => void receber(e.target.files)}
          className="sr-only"
          disabled={enviando}
        />
        <Upload aria-hidden className="size-icone-md text-primary" />
        <span className="peso-titulo">
          {enviando ? "Enviando..." : "Clique para enviar arquivos de apoio"}
        </span>
        <span className="texto-small text-muted-foreground">
          PDF, JPG, PNG, AI, DXF, CDR — múltiplos arquivos
        </span>
      </label>

      {attachments.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {attachments.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card p-2.5"
            >
              <Selo className="texto-codigo uppercase">{attachmentExt(a.name) || "?"}</Selo>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => void abrirArquivo(a.path || a.url)}
                  className="block w-full truncate text-left peso-medio fluido hover:text-primary"
                >
                  {a.name}
                </button>
                <p className="texto-small text-muted-foreground">{formatBytes(a.size)}</p>
              </div>
              <SelectNativo
                aria-label={`Classificação de ${a.name}`}
                className="w-64"
                value={a.classification}
                onChange={(e) =>
                  onChange(
                    attachments.map((x) =>
                      x.id === a.id
                        ? { ...x, classification: e.target.value as AttachmentClassification }
                        : x,
                    ),
                  )
                }
              >
                {CLASSIFICACOES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectNativo>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void baixarArquivo(a)}
                title="Download rápido"
              >
                <Download aria-hidden />
                Baixar
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => setRemovendo(a)}
              >
                <Trash2 aria-hidden />
                Remover
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <DialogoConfirmar
        aberto={removendo !== null}
        aoFechar={() => setRemovendo(null)}
        titulo="Remover arquivo"
        texto="Tem certeza que deseja remover este arquivo? Esta ação não poderá ser desfeita."
        rotulo="Remover"
        aoConfirmar={() => {
          const alvo = removendo;
          setRemovendo(null);
          if (alvo) void remover(alvo);
        }}
      />
    </div>
  );
}
