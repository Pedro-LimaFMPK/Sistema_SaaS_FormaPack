import { toast } from "sonner";
import type { Attachment } from "@/lib/s1/pricing";
import type { PackagingRequest } from "@/lib/s1/requests";
import { fetchStorageFileBlob, getSignedFileUrl, resolveStorageFileUrl } from "@/lib/s1/uploads";

/** Abre o arquivo do bucket privado numa aba nova, por link assinado. */
export async function abrirArquivo(ref: string) {
  const win = window.open("about:blank", "_blank");
  const url = await resolveStorageFileUrl(ref);
  if (!url) {
    win?.close();
    toast.error("Arquivo não encontrado no armazenamento. Envie novamente.");
    return;
  }
  if (win) {
    win.opener = null;
    win.location.href = url;
  } else window.open(url, "_blank", "noopener,noreferrer");
}

/** Download rápido de um anexo (baixa o conteúdo e salva com o nome original). */
export async function baixarArquivo(att: Pick<Attachment, "name" | "path" | "url">) {
  try {
    const blob = await fetchStorageFileBlob(att.path || att.url);
    if (!blob) return void toast.error("Não foi possível baixar o arquivo.");
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = att.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
  } catch {
    toast.error("Falha ao baixar arquivo.");
  }
}

export function totalAnexos(req: PackagingRequest): number {
  return req.items.reduce((s, it) => s + (it.attachments?.length ?? 0), 0);
}

/** "Baixar arquivos" do S1: um link assinado por anexo, espaçados para o navegador aceitar. */
export async function baixarTodosAnexos(req: PackagingRequest) {
  const total = totalAnexos(req);
  if (total === 0) return void toast.error("Esta solicitação não possui arquivos anexados.");
  let i = 0;
  for (const item of req.items) {
    for (const att of item.attachments ?? []) {
      const url = await getSignedFileUrl(att.path || att.url);
      if (!url) {
        toast.error(`Falha ao gerar link para ${att.name}`);
        continue;
      }
      const a = document.createElement("a");
      a.href = url;
      a.download = att.name;
      a.target = "_blank";
      a.rel = "noopener";
      document.body.appendChild(a);
      setTimeout(() => {
        a.click();
        document.body.removeChild(a);
      }, i * 250);
      i++;
    }
  }
  toast.success(`Baixando ${total} arquivo(s)...`);
}
