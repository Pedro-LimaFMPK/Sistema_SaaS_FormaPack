import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tom = "verde" | "laranja" | "neutro" | "marinho";

const TOM: Record<Tom, string> = {
  verde: "bg-secondary text-secondary-foreground",
  laranja: "bg-accent text-accent-foreground",
  neutro: "bg-muted text-muted-foreground",
  marinho: "bg-foreground text-background",
};

/** Etiqueta pequena (setor, aplicação, código). Status de O.S. usa StatusBadge. */
export function Selo({
  tom = "neutro",
  children,
  className,
}: {
  tom?: Tom;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 texto-small whitespace-nowrap",
        TOM[tom],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Ativo/Inativo clicável (S1: "clique para alternar"). */
export function SeloAtivo({
  ativo,
  aoAlternar,
  ocupado,
}: {
  ativo: boolean;
  aoAlternar?: () => void;
  ocupado?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={!aoAlternar || ocupado}
      onClick={aoAlternar}
      title={aoAlternar ? "Clique para alternar" : undefined}
      className={cn(
        "inline-flex min-h-7 cursor-pointer items-center gap-1.5 rounded-full px-2.5 texto-small fluido active:scale-95 disabled:cursor-default disabled:opacity-60",
        ativo ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground",
      )}
    >
      <span
        aria-hidden
        className={cn("size-2 rounded-full", ativo ? "bg-primary" : "border-2 border-current")}
      />
      {ativo ? "Ativo" : "Inativo"}
    </button>
  );
}
