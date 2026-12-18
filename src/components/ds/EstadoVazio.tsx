import type { ReactNode } from "react";
import { Faixas } from "@/components/ds/Faixas";

/** Estado vazio: o desenho das faixas, o que aconteceu e o que fazer em seguida. */
export function EstadoVazio({
  titulo,
  texto,
  acao,
}: {
  titulo: string;
  texto?: string;
  acao?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-12 text-center">
      <Faixas animado={false} tamanho="lg" className="opacity-80" />
      <div className="flex max-w-md flex-col gap-1">
        <p className="texto-h3">{titulo}</p>
        {texto ? <p className="text-muted-foreground">{texto}</p> : null}
      </div>
      {acao}
    </div>
  );
}
