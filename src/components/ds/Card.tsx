import * as React from "react";
import { cn } from "@/lib/utils";

/** Cartão: borda, sem sombra, sem faixa colorida lateral. */
export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-md border border-border bg-card p-4 text-card-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitulo({ className, ...props }: React.ComponentProps<"h3">) {
  return <h3 className={cn("texto-h3", className)} {...props} />;
}

export function CardDescricao({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("texto-small text-muted-foreground", className)} {...props} />;
}

/** Um indicador por cartão. */
export function CardKpi({
  rotulo,
  valor,
  apoio,
}: {
  rotulo: string;
  valor: string;
  apoio?: string;
}) {
  return (
    <Card>
      <span className="texto-rotulo text-muted-foreground">{rotulo}</span>
      <span className="texto-display">{valor}</span>
      {apoio ? <span className="texto-small text-muted-foreground">{apoio}</span> : null}
    </Card>
  );
}
