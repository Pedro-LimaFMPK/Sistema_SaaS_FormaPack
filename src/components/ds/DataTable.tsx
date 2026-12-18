import * as React from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type Coluna<T> = {
  chave: string;
  titulo: string;
  /** Números ficam à direita, com algarismos tabulares. */
  numero?: boolean;
  /** Códigos (O.S., SKU) em fonte mono. */
  codigo?: boolean;
  valor: (linha: T) => React.ReactNode;
  /** Texto usado na busca. */
  busca?: (linha: T) => string | null | undefined;
};

/**
 * Tabela densa do design system: cabeçalho `muted` + `rotulo`, linhas de 44px,
 * números à direita. Busca simples no próprio navegador.
 */
export function DataTable<T>({
  colunas,
  linhas,
  chaveLinha,
  carregando = false,
  vazio = "Nenhum registro encontrado.",
  comBusca = true,
}: {
  colunas: Coluna<T>[];
  linhas: T[];
  chaveLinha: (linha: T) => string;
  carregando?: boolean;
  vazio?: string;
  comBusca?: boolean;
}) {
  const [termo, setTermo] = React.useState("");
  const filtradas = React.useMemo(() => {
    const t = termo.trim().toLocaleLowerCase("pt-BR");
    if (!t) return linhas;
    return linhas.filter((l) =>
      colunas.some((c) => (c.busca?.(l) ?? "").toLocaleLowerCase("pt-BR").includes(t)),
    );
  }, [termo, linhas, colunas]);

  return (
    <div className="flex flex-col gap-3">
      {comBusca ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="relative w-full max-w-sm">
            <span className="sr-only">Buscar</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Buscar"
              className="pl-9"
            />
          </label>
          <span className="texto-small text-muted-foreground num">
            {carregando
              ? "Carregando…"
              : `${filtradas.length.toLocaleString("pt-BR")} de ${linhas.length.toLocaleString("pt-BR")} registros`}
          </span>
        </div>
      ) : null}
      <div className="overflow-auto rounded-md border border-border">
        <table className="w-full border-collapse bg-card texto-body text-card-foreground">
          <thead>
            <tr>
              {colunas.map((c) => (
                <th
                  key={c.chave}
                  scope="col"
                  className={cn(
                    "sticky top-0 h-9 border-b border-border bg-muted px-3 text-left font-normal whitespace-nowrap texto-rotulo text-muted-foreground",
                    c.numero && "text-right",
                  )}
                >
                  {c.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="cascata">
            {carregando
              ? Array.from({ length: 6 }, (_, i) => (
                  <tr key={i}>
                    {colunas.map((c) => (
                      <td key={c.chave} className="h-linha-tabela border-b border-border px-3">
                        <span className="block h-3 w-3/4 animate-pulse rounded-sm bg-muted" />
                      </td>
                    ))}
                  </tr>
                ))
              : filtradas.map((l, i) => (
                  <tr
                    key={chaveLinha(l)}
                    style={{ "--i": i } as React.CSSProperties}
                    className="fluido hover:bg-muted"
                  >
                    {colunas.map((c) => (
                      <td
                        key={c.chave}
                        className={cn(
                          "h-linha-tabela border-b border-border px-3",
                          c.numero && "text-right num",
                          c.codigo && "texto-codigo whitespace-nowrap",
                        )}
                      >
                        {c.valor(l) ?? "—"}
                      </td>
                    ))}
                  </tr>
                ))}
            {!carregando && filtradas.length === 0 ? (
              <tr>
                <td
                  colSpan={colunas.length}
                  className="px-3 py-8 text-center text-muted-foreground"
                >
                  {vazio}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
