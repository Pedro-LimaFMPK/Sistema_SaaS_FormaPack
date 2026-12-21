import type { ApprovalStatus } from "@/lib/s1/item-approval";
import type { RequestStatus } from "@/lib/s1/requests";
import { cn } from "@/lib/utils";

/**
 * Status da S.O.D. (S1 StatusBadge) com os tokens de status do design system:
 * sempre com a palavra; a cor e o marcador só reforçam.
 */
type Tom = "aguardando" | "setup" | "producao" | "concluida" | "parada" | "neutro";

const TOM_STATUS: Record<RequestStatus, Tom> = {
  "Aguardando Análise": "aguardando",
  "Em Desenvolvimento": "producao",
  "Em Orçamento": "setup",
  Finalizado: "concluida",
  "Pedido Confirmado": "concluida",
  "Sem Retorno": "neutro",
  Cancelado: "parada",
};

const COR: Record<Tom, string> = {
  aguardando: "bg-status-aguardando-bg text-status-aguardando-fg",
  setup: "bg-status-setup-bg text-status-setup-fg",
  producao: "bg-status-producao-bg text-status-producao-fg",
  concluida: "bg-status-concluida-bg text-status-concluida-fg",
  parada: "bg-status-parada-bg text-status-parada-fg",
  neutro: "bg-muted text-muted-foreground",
};

function Marcador({ tom }: { tom: Tom }) {
  if (tom === "aguardando" || tom === "neutro")
    return <span aria-hidden className="size-2 shrink-0 rounded-full border-2 border-current" />;
  if (tom === "parada")
    return <span aria-hidden className="size-1.75 shrink-0 rotate-45 bg-current" />;
  return <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />;
}

function Pilula({ tom, children, className }: { tom: Tom; children: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-sm px-2 texto-rotulo",
        COR[tom],
        className,
      )}
    >
      <Marcador tom={tom} />
      {children}
    </span>
  );
}

export function StatusSod({ status }: { status: RequestStatus }) {
  return <Pilula tom={TOM_STATUS[status] ?? "neutro"}>{status}</Pilula>;
}

/** Ficha técnica do item: concluída, em andamento ou não iniciada. */
export function StatusFicha({ concluida, iniciada }: { concluida: boolean; iniciada: boolean }) {
  if (concluida) return <Pilula tom="concluida">Ficha concluída</Pilula>;
  if (iniciada) return <Pilula tom="setup">Ficha em andamento</Pilula>;
  return <Pilula tom="neutro">Ficha não iniciada</Pilula>;
}

export const COR_APROVACAO: Record<ApprovalStatus, string> = {
  aprovado: COR.concluida,
  em_analise: COR.aguardando,
  reprovado: COR.parada,
};
