import { useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, FileText, MapPin } from "lucide-react";
import { toast } from "sonner";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { exigirBanco, mensagemErro, textoErro } from "@/lib/gravacao";
import { logAudit } from "@/lib/s2/auditoria";
import { BUCKET_NOTAS, useRecarregarS2, useSolicitacoesEntrega } from "@/lib/s2/dados";
import {
  STATUS_NF_ASSINADA,
  caminhoCanhoto,
  cidadeUf,
  enderecoCurto,
  entregasEmRota,
  formatDate,
  type SolicitacaoEntrega,
} from "@/lib/s2/logistica";
import type { PropsTela } from "@/telas/registro";
import { SeloStatusEntrega, abrirOuAvisar } from "./comum";

/**
 * Porte de S2 /motorista: entregas em rota, foto do canhoto assinado e
 * finalização como "NF Assinada". Feita para o celular (uma coluna).
 */
export default function TelaMotorista({ modulo }: PropsTela) {
  const { data: solicitacoes = [], isLoading } = useSolicitacoesEntrega();
  const recarregar = useRecarregarS2();
  const [enviando, setEnviando] = useState<string | null>(null);
  const emRota = useMemo(() => entregasEmRota(solicitacoes), [solicitacoes]);

  async function enviarCanhoto(s: SolicitacaoEntrega, file: File) {
    setEnviando(s.id);
    try {
      const db = exigirBanco();
      const path = caminhoCanhoto(file.name, s.invoice_number ?? "");
      const up = await db.storage.from(BUCKET_NOTAS).upload(path, file);
      if (up.error) return void toast.error("Não foi possível enviar a foto. Tente de novo.");
      const { error } = await db
        .from("delivery_requests")
        .update({
          signature_photo_url: path,
          signed_at: new Date().toISOString(),
          status: STATUS_NF_ASSINADA,
        })
        .eq("id", s.id);
      if (error) return void toast.error(mensagemErro(error));
      await logAudit(
        "EDITOU",
        `Entrega: ${s.client_name}`,
        `Canhoto assinado anexado · NF ${s.invoice_number ?? "—"}`,
      );
      await recarregar();
      toast.success("Entrega confirmada como NF Assinada.");
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setEnviando(null);
    }
  }

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo="Motorista"
      descricao="Entregas em rota e envio do canhoto assinado"
    >
      {isLoading ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : emRota.length === 0 ? (
        <div className="rounded-md border border-dashed border-border">
          <EstadoVazio titulo="Nenhuma entrega em rota no momento." />
        </div>
      ) : (
        <div className="mx-auto grid w-full max-w-xl gap-4">
          {emRota.map((s) => (
            <CartaoMotorista
              key={s.id}
              s={s}
              enviando={enviando === s.id}
              onFoto={(f) => void enviarCanhoto(s, f)}
            />
          ))}
        </div>
      )}
    </Pagina>
  );
}

function CartaoMotorista({
  s,
  enviando,
  onFoto,
}: {
  s: SolicitacaoEntrega;
  enviando: boolean;
  onFoto: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const local = cidadeUf(s, "/");
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="texto-h3">{s.client_name}</p>
        <SeloStatusEntrega status={s.status} />
      </div>
      <ul className="flex flex-col gap-1">
        <li>
          NF: <strong className="peso-titulo">{s.invoice_number ?? "—"}</strong> · Pedido:{" "}
          <strong className="peso-titulo">{s.order_code ?? "—"}</strong>
        </li>
        <li className="flex items-start gap-1.5">
          <MapPin aria-hidden className="mt-0.5 size-icone-sm shrink-0 text-muted-foreground" />
          <span>
            {enderecoCurto(s) || "—"}
            {local ? ` — ${local}` : ""}
          </span>
        </li>
        <li>Entrega: {formatDate(s.delivery_date)}</li>
        {s.volumes != null ? <li>{s.volumes} volume(s)</li> : null}
      </ul>
      <div className="flex flex-wrap gap-2">
        {s.pdf_url ? (
          <Button
            variant="outline"
            onClick={() => void abrirOuAvisar(s.pdf_url, "Não foi possível abrir a nota.")}
          >
            <FileText aria-hidden /> Ver PDF
          </Button>
        ) : null}
        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) onFoto(f);
          }}
        />
        <Button
          variant="destaque"
          className="flex-1"
          disabled={enviando}
          onClick={() => input.current?.click()}
        >
          {enviando ? (
            "Enviando…"
          ) : (
            <>
              <Camera aria-hidden /> Foto do canhoto e finalizar
            </>
          )}
        </Button>
      </div>
      {s.signature_photo_url ? (
        <p className="flex items-center gap-1 texto-small text-primary">
          <CheckCircle2 aria-hidden className="size-icone-sm" /> Canhoto já enviado
        </p>
      ) : null}
    </article>
  );
}
