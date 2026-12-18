import type { ReactNode } from "react";
import { vtModulo, type Modulo } from "@/lib/modulos";
import { cn } from "@/lib/utils";

/** Cabeçalho padrão de página: rótulo do módulo, título (um h1 por tela) e ações. */
export function Pagina({
  sobretitulo,
  modulo,
  titulo,
  descricao,
  acoes,
  children,
}: {
  sobretitulo?: string;
  /** Mostra o ícone do módulo, ligado ao cartão do HUB pela transição. */
  modulo?: Modulo;
  titulo: string;
  descricao?: string;
  acoes?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-8 md:px-10 md:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-start gap-5">
          {modulo ? (
            <span
              style={vtModulo(modulo.slug)}
              className={cn(
                "mt-1 hidden size-14 shrink-0 place-items-center rounded-lg sm:grid",
                modulo.cor,
              )}
            >
              <modulo.icone aria-hidden className="size-7" />
            </span>
          ) : null}
          <div className="flex flex-col gap-2">
            {sobretitulo ? <p className="texto-rotulo text-destaque">{sobretitulo}</p> : null}
            <h1 className="titulo-entra texto-h1">{titulo}</h1>
            {descricao ? (
              <p className="max-w-3xl texto-body-lg text-muted-foreground">{descricao}</p>
            ) : null}
          </div>
        </div>
        {acoes ? <div className="flex flex-wrap gap-2">{acoes}</div> : null}
      </header>
      {children}
    </div>
  );
}
