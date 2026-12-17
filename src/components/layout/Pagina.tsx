import type { ReactNode } from "react";

/** Cabeçalho padrão de página: rótulo do módulo, título (um h1 por tela) e ações. */
export function Pagina({
  sobretitulo,
  titulo,
  descricao,
  acoes,
  children,
}: {
  sobretitulo?: string;
  titulo: string;
  descricao?: string;
  acoes?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-6 md:p-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          {sobretitulo ? <p className="texto-rotulo text-muted-foreground">{sobretitulo}</p> : null}
          <h1 className="texto-h1">{titulo}</h1>
          {descricao ? (
            <p className="max-w-3xl texto-body-lg text-muted-foreground">{descricao}</p>
          ) : null}
        </div>
        {acoes ? <div className="flex flex-wrap gap-2">{acoes}</div> : null}
      </header>
      {children}
    </div>
  );
}
