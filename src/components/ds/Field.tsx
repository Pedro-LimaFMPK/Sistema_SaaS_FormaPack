import * as React from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Campo de formulário: rótulo sempre visível, controle e ajuda ou erro embaixo.
 * O erro diz como corrigir ("Informe o e-mail da empresa").
 */
export function Field({
  id,
  rotulo,
  ajuda,
  erro,
  className,
  children,
}: {
  id: string;
  rotulo: string;
  ajuda?: string;
  erro?: string | null;
  className?: string;
  children: React.ReactElement<{
    id?: string;
    "aria-invalid"?: boolean;
    "aria-describedby"?: string;
  }>;
}) {
  const textoId = `${id}-ajuda`;
  const texto = erro || ajuda;
  const controle = React.cloneElement(children, {
    id,
    "aria-invalid": erro ? true : undefined,
    "aria-describedby": texto ? textoId : undefined,
  });
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <Label htmlFor={id}>{rotulo}</Label>
      {controle}
      {texto ? (
        <p
          id={textoId}
          className={cn("texto-small", erro ? "text-destructive" : "text-muted-foreground")}
        >
          {texto}
        </p>
      ) : null}
    </div>
  );
}
