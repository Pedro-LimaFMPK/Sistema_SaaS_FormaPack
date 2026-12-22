import * as React from "react";
import { Search } from "lucide-react";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type Coluna<T> = {
  chave: string;
  titulo: string;
  /** Números ficam à direita, com algarismos tabulares. */
  numero?: boolean;
  /** Códigos (O.S., SKU) em fonte mono. */
  codigo?: boolean;
  /** Coluna de ações: à direita, sem quebra. */
  acoes?: boolean;
  valor: (linha: T) => React.ReactNode;
  /** Texto usado na busca padrão. */
  busca?: (linha: T) => string | null | undefined;
};

const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");

/**
 * Tabela densa do design system: cabeçalho `muted` + `rotulo`, linhas de 44px,
 * números à direita, linhas entrando em cascata. Busca no próprio navegador.
 */
export function DataTable<T>({
  colunas,
  linhas,
  chaveLinha,
  carregando = false,
  erro,
  vazio = "Nenhum registro encontrado.",
  comBusca = true,
  placeholderBusca = "Buscar",
  filtro,
  barra,
  limite,
  unidade = "registro(s)",
  aoAbrirLinha,
  cabecalhoEscuro,
}: {
  colunas: Coluna<T>[];
  linhas: T[];
  chaveLinha: (linha: T) => string;
  carregando?: boolean;
  erro?: string | null;
  vazio?: string;
  comBusca?: boolean;
  placeholderBusca?: string;
  /** Busca própria da tela (ex.: CNPJ só por dígitos). Padrão: colunas com `busca`. */
  filtro?: (linha: T, termo: string) => boolean;
  /** Botões e filtros à direita da busca. */
  barra?: React.ReactNode;
  /** Mostra no máximo N linhas e pede para refinar a busca (S1: 300). */
  limite?: number;
  unidade?: string;
  /** Clicar (ou Enter) em qualquer parte da linha abre o registro. */
  aoAbrirLinha?: (linha: T) => void;
  /** Cabeçalho em cinza escuro (lista de solicitações). */
  cabecalhoEscuro?: boolean;
}) {
  const [termo, setTermo] = React.useState("");
  const filtradas = React.useMemo(() => {
    const t = termo.trim();
    if (!t) return linhas;
    if (filtro) return linhas.filter((l) => filtro(l, t));
    const n = semAcento(t);
    return linhas.filter((l) => colunas.some((c) => semAcento(c.busca?.(l) ?? "").includes(n)));
  }, [termo, linhas, colunas, filtro]);
  const visiveis = limite ? filtradas.slice(0, limite) : filtradas;

  return (
    <div className="flex flex-col gap-3">
      {comBusca || barra ? (
        <div className="flex flex-wrap items-center gap-3">
          {comBusca ? (
            <label className="relative w-full max-w-md">
              <span className="sr-only">{placeholderBusca}</span>
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                placeholder={placeholderBusca}
                className="pl-9"
              />
            </label>
          ) : null}
          <span className="texto-small text-muted-foreground num">
            {carregando
              ? "Carregando…"
              : `${filtradas.length.toLocaleString("pt-BR")} de ${linhas.length.toLocaleString("pt-BR")} ${unidade}`}
          </span>
          {barra ? <div className="ml-auto flex flex-wrap items-center gap-2">{barra}</div> : null}
        </div>
      ) : null}
      <div className="overflow-auto rounded-md border border-border bg-card">
        <table className="w-full border-collapse texto-body text-card-foreground">
          <thead>
            <tr>
              {colunas.map((c) => (
                <th
                  key={c.chave}
                  scope="col"
                  className={cn(
                    "sticky top-0 z-10 h-9 border-b border-border px-3 text-left font-normal whitespace-nowrap texto-rotulo",
                    cabecalhoEscuro
                      ? "bg-tabela-cabecalho text-tabela-cabecalho-foreground"
                      : "bg-muted text-muted-foreground",
                    (c.numero || c.acoes) && "text-right",
                  )}
                >
                  {c.acoes ? <span className="sr-only">{c.titulo}</span> : c.titulo}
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
              : visiveis.map((l, i) => (
                  <tr
                    key={chaveLinha(l)}
                    style={{ "--i": i } as React.CSSProperties}
                    className={cn(
                      "group/linha fluido hover:bg-muted",
                      aoAbrirLinha &&
                        "cursor-pointer focus-visible:bg-muted focus-visible:outline-none",
                    )}
                    {...(aoAbrirLinha
                      ? {
                          tabIndex: 0,
                          onClick: () => aoAbrirLinha(l),
                          onKeyDown: (e: React.KeyboardEvent) => {
                            if (e.key === "Enter") aoAbrirLinha(l);
                          },
                        }
                      : {})}
                  >
                    {colunas.map((c) => (
                      <td
                        key={c.chave}
                        className={cn(
                          "h-linha-tabela border-b border-border px-3 py-1.5",
                          c.numero && "text-right num whitespace-nowrap",
                          c.codigo && "texto-codigo whitespace-nowrap",
                          c.acoes && "w-px text-right whitespace-nowrap",
                        )}
                      >
                        {c.valor(l) ?? "—"}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
        {!carregando && erro ? (
          <p role="alert" className="px-4 py-8 text-center text-destructive">
            {erro}
          </p>
        ) : null}
        {!carregando && !erro && filtradas.length === 0 ? (
          <EstadoVazio titulo={vazio} texto={termo ? "Tente outra palavra na busca." : undefined} />
        ) : null}
      </div>
      {limite && filtradas.length > limite ? (
        <p className="text-center texto-small text-muted-foreground">
          Mostrando {limite} de {filtradas.length.toLocaleString("pt-BR")}. Refine a busca.
        </p>
      ) : null}
    </div>
  );
}
