import type { ReactNode } from "react";
import {
  CalendarDays,
  Check,
  CircleDashed,
  Clock,
  Eye,
  FileText,
  MapPin,
  Pencil,
  Phone,
  Trash2,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Selo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { abrirArquivo } from "@/lib/s2/dados";
import {
  STATUS_EM_ROTA,
  STATUS_LIBERADO_LOGISTICA,
  STATUS_NF_EMITIDA,
  cidadeUf,
  estaFinalizada,
  formatDate,
  normalizarStatus,
  statusLabel,
  urgencyLabel,
  type SolicitacaoEntrega,
} from "@/lib/s2/logistica";
import { cn } from "@/lib/utils";

const ESTILO: Record<string, { cor: string; icone: LucideIcon }> = {
  [STATUS_LIBERADO_LOGISTICA]: {
    cor: "bg-status-setup-bg text-status-setup-fg",
    icone: CircleDashed,
  },
  [STATUS_NF_EMITIDA]: { cor: "bg-status-setup-bg text-status-setup-fg", icone: FileText },
  [STATUS_EM_ROTA]: { cor: "bg-status-producao-bg text-status-producao-fg", icone: Truck },
};

/** Selo de status da entrega: ícone + palavra, nunca só a cor. */
export function SeloStatusEntrega({ status }: { status: string }) {
  const s = normalizarStatus(status);
  const e = estaFinalizada(s)
    ? { cor: "bg-status-concluida-bg text-status-concluida-fg", icone: Check }
    : (ESTILO[s] ?? { cor: "bg-status-aguardando-bg text-status-aguardando-fg", icone: Clock });
  const Icone = e.icone;
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-sm px-2 whitespace-nowrap texto-rotulo",
        e.cor,
      )}
    >
      <Icone aria-hidden className="size-icone-sm" />
      {statusLabel(s)}
    </span>
  );
}

export function Info({ rotulo, valor }: { rotulo: string; valor?: string | null }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="texto-rotulo text-muted-foreground">{rotulo}</span>
      <span className="text-foreground">{valor || "—"}</span>
    </div>
  );
}

/** Bloco numerado do formulário (S2 FormCard). */
export function BlocoNumerado({
  passo,
  titulo,
  dica,
  children,
}: {
  passo: number;
  titulo: string;
  dica?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-5 rounded-md border border-border bg-card p-5 sm:p-6">
      <header className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary texto-small peso-titulo text-primary-foreground">
          {passo}
        </span>
        <div className="flex flex-col gap-0.5">
          <h2 className="texto-h3">{titulo}</h2>
          {dica ? <p className="texto-small text-muted-foreground">{dica}</p> : null}
        </div>
      </header>
      {children}
    </section>
  );
}

/** Pílula de escolha única (segmento, NF emitida, tipo de transporte). */
export function Pilula({
  ativo,
  onClick,
  children,
  tracejada,
}: {
  ativo?: boolean;
  onClick: () => void;
  children: ReactNode;
  tracejada?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={tracejada ? undefined : !!ativo}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-4 texto-small fluido active:scale-95",
        tracejada
          ? "border-dashed border-border text-muted-foreground hover:bg-muted"
          : ativo
            ? "border-primary bg-primary text-primary-foreground"
            : "border-border bg-card text-muted-foreground hover:border-input hover:text-foreground",
      )}
    >
      {ativo && !tracejada ? <Check aria-hidden className="size-icone-sm" /> : null}
      {children}
    </button>
  );
}

export async function abrirOuAvisar(caminho: string | null, erro: string) {
  const ok = await abrirArquivo(caminho);
  if (!ok) toast.error(erro);
}

/** Cartão da solicitação (S2 SolicitacaoCard). */
export function CartaoEntrega({
  s,
  podeEditar,
  podeExcluir,
  onVer,
  onEditar,
  onExcluir,
}: {
  s: SolicitacaoEntrega;
  podeEditar: boolean;
  podeExcluir: boolean;
  onVer: (s: SolicitacaoEntrega) => void;
  onEditar: (s: SolicitacaoEntrega) => void;
  onExcluir: (s: SolicitacaoEntrega) => void;
}) {
  const finalizado = estaFinalizada(s.status);
  const urg = urgencyLabel(s.delivery_date);
  return (
    <article
      className={cn(
        "flex flex-col justify-between gap-3 rounded-md border p-4",
        finalizado ? "border-border bg-secondary" : "border-border bg-card",
      )}
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-start justify-end gap-1.5">
          <SeloStatusEntrega status={s.status} />
          {urg ? <Selo tom={urg === "Hoje" ? "laranja" : "neutro"}>{urg}</Selo> : null}
        </div>
        <div className="min-w-0">
          <p className="truncate peso-titulo text-foreground">{s.client_name}</p>
          {s.trade_name ? (
            <p className="truncate texto-small text-muted-foreground">{s.trade_name}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 texto-small">
          {s.cargo_segment ? (
            <Selo tom={s.cargo_segment === "Food" ? "verde" : "marinho"}>{s.cargo_segment}</Selo>
          ) : null}
          {s.order_code ? <span className="peso-medio">Pedido: {s.order_code}</span> : null}
          {s.invoice_number ? (
            <span className="text-muted-foreground">NF: {s.invoice_number}</span>
          ) : null}
        </div>
        <ul className="flex flex-col gap-1 texto-small">
          <Linha icone={CalendarDays}>
            Data de entrega: <strong className="peso-medio">{formatDate(s.delivery_date)}</strong>
          </Linha>
          {s.emission_date ? (
            <Linha icone={CalendarDays}>
              Emissão da NF: <strong className="peso-medio">{formatDate(s.emission_date)}</strong>
            </Linha>
          ) : null}
          {s.delivery_window ? (
            <Linha icone={Clock}>
              Horário: <span className="truncate peso-medio">{s.delivery_window}</span>
            </Linha>
          ) : null}
          <Linha icone={MapPin}>
            Cidade: <span className="truncate peso-medio">{cidadeUf(s) ?? (s.address || "—")}</span>
          </Linha>
          {s.phone ? (
            <Linha icone={Phone}>
              Número para contato: <span className="peso-medio">{s.phone}</span>
            </Linha>
          ) : null}
          {s.volumes != null ? <Linha icone={Truck}>{s.volumes} volume(s)</Linha> : null}
          {s.driver_name || s.vehicle_name ? (
            <Linha icone={Truck}>
              {[s.vehicle_name, s.driver_name].filter(Boolean).join(" · ")}
            </Linha>
          ) : null}
        </ul>
      </div>
      <div className="flex items-end justify-between gap-2 border-t border-border pt-2">
        <div className="min-w-0">
          <p className="texto-rotulo text-muted-foreground">Observações:</p>
          {s.notes ? <p className="truncate texto-small">{s.notes}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {s.pdf_url ? (
            <Button
              variant="outline"
              size="sm"
              title="Abrir PDF da nota fiscal"
              onClick={() => void abrirOuAvisar(s.pdf_url, "Não foi possível abrir a nota.")}
            >
              <FileText aria-hidden /> Ver PDF
            </Button>
          ) : null}
          {s.xml_url ? (
            <Button
              variant="outline"
              size="sm"
              title="Abrir XML da nota"
              onClick={() => void abrirOuAvisar(s.xml_url, "Não foi possível abrir o XML.")}
            >
              <FileText aria-hidden /> Ver XML
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Visualizar detalhes"
            onClick={() => onVer(s)}
          >
            <Eye aria-hidden />
          </Button>
          {podeEditar ? (
            <Button variant="ghost" size="icon" aria-label="Editar" onClick={() => onEditar(s)}>
              <Pencil aria-hidden />
            </Button>
          ) : null}
          {podeExcluir ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Excluir"
              className="text-destructive"
              onClick={() => onExcluir(s)}
            >
              <Trash2 aria-hidden />
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function Linha({ icone: Icone, children }: { icone: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-2">
      <Icone aria-hidden className="size-icone-sm shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 gap-1">{children}</span>
    </li>
  );
}
