import { cn } from "@/lib/utils";

export type StatusOS = "aguardando" | "setup" | "producao" | "parada" | "concluida";

const ROTULO: Record<StatusOS, string> = {
  aguardando: "Aguardando",
  setup: "Em setup",
  producao: "Em produção",
  parada: "Parada",
  concluida: "Concluída",
};

const COR: Record<StatusOS, string> = {
  aguardando: "bg-status-aguardando-bg text-status-aguardando-fg",
  setup: "bg-status-setup-bg text-status-setup-fg",
  producao: "bg-status-producao-bg text-status-producao-fg",
  parada: "bg-status-parada-bg text-status-parada-fg",
  concluida: "bg-status-concluida-bg text-status-concluida-fg",
};

/** Marcador de forma: vazado (aguardando), losango (parada), círculo (demais). */
function Marcador({ status }: { status: StatusOS }) {
  if (status === "aguardando")
    return <span aria-hidden className="size-2 shrink-0 rounded-full border-2 border-current" />;
  if (status === "parada")
    return <span aria-hidden className="size-1.75 shrink-0 rotate-45 bg-current" />;
  return <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />;
}

/** Selo de status da O.S.: sempre com a palavra, nunca só a cor. */
export function StatusBadge({
  status,
  grande = false,
  className,
}: {
  status: StatusOS;
  grande?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm texto-rotulo",
        grande ? "h-9 px-3" : "h-6 px-2",
        COR[status],
        className,
      )}
    >
      <Marcador status={status} />
      {ROTULO[status]}
    </span>
  );
}
