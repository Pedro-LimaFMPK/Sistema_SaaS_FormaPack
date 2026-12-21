/**
 * Porte de S1 /tv-dashboard — Monitor de Produção para a TV do chão de fábrica.
 * Mesma lógica do legado (seções por data de entrega, 6 linhas por página,
 * atualiza a cada 2 min, troca de página a cada 15 s, alerta pulsante em
 * parado/urgente/atrasado). Visual no fundo branco do chão de fábrica (D-016),
 * cobrindo a tela inteira. Agora exige login e acesso à Produção (plano §4).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { TriangleAlert, X } from "lucide-react";
import { fetchTvDashboardItems, type TvDashboardItem } from "@/lib/s1/tv.functions";
import { cn } from "@/lib/utils";
import type { PropsTela } from "@/telas/registro";

const PAGE_SIZE = 6;
const REFRESH_MS = 2 * 60 * 1000;
const ROTATE_MS = 15 * 1000;
const COLUNAS = "grid-cols-[1.1fr_2fr_2.4fr_1fr_1.6fr]";

type Entry = { kind: "header"; label: string } | { kind: "row"; row: TvDashboardItem };

/** Seções e páginas da TV (porte direto do S1). */
export function paginasTv(items: TvDashboardItem[], hojeBase = new Date()): Entry[][] {
  const iso = (offset: number) => {
    const d = new Date(hojeBase);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const hoje = iso(0);
  const amanha = iso(1);
  const entries: Entry[] = [];
  const pushSection = (label: string, list: TvDashboardItem[]) => {
    if (list.length === 0) return;
    entries.push({ kind: "header", label });
    for (const row of list) entries.push({ kind: "row", row });
  };
  pushSection(
    items.some((i) => i.dataEntrega) ? "ENTREGA HOJE" : "EM PRODUÇÃO",
    items.filter((i) => !i.dataEntrega || i.dataEntrega <= hoje),
  );
  pushSection(
    "ENTREGA AMANHÃ",
    items.filter((i) => i.dataEntrega === amanha),
  );
  pushSection(
    "PRÓXIMAS ENTREGAS",
    items.filter((i) => i.dataEntrega && i.dataEntrega > amanha),
  );
  if (entries.length === 0) return [[]];
  const chunks: Entry[][] = [];
  for (let i = 0; i < entries.length; i += PAGE_SIZE) chunks.push(entries.slice(i, i + PAGE_SIZE));
  return chunks;
}

export default function TelaTvPcp(_props: PropsTela) {
  const fetchItems = useServerFn(fetchTvDashboardItems);
  const [items, setItems] = useState<TvDashboardItem[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    try {
      const data = await fetchItems();
      setItems(data.itens);
      setAviso(data.aviso);
    } catch (e) {
      // Falhas temporárias não interrompem o monitor: mantém os últimos dados.
      console.warn("[TV] falha ao atualizar dados de produção:", e);
      if (e instanceof Error && /acesso/i.test(e.message)) setAviso(e.message);
    }
  }, [fetchItems]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), REFRESH_MS);
    const c = setInterval(() => setNow(new Date()), 1000);
    return () => {
      clearInterval(t);
      clearInterval(c);
    };
  }, [load]);

  const pages = useMemo(() => paginasTv(items), [items]);

  useEffect(() => {
    if (pages.length <= 1) return;
    const r = setInterval(() => setPage((p) => (p + 1) % pages.length), ROTATE_MS);
    return () => clearInterval(r);
  }, [pages.length]);

  useEffect(() => {
    if (page >= pages.length) setPage(0);
  }, [pages.length, page]);

  const current = pages[page] ?? [];
  const timeStr = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const dateStr = now.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-6 px-10 pt-8 pb-6">
        <div className="flex items-center gap-5">
          <img src="/brand/formapack-simbolo.svg" alt="" className="h-[4vw] w-auto" />
          <div>
            <div className="text-[2.2vw] leading-none peso-titulo">MONITOR DE PRODUÇÃO</div>
            <div className="mt-2 text-[1vw] tracking-[0.3em] text-muted-foreground uppercase">
              Formapack · Chão de Fábrica
            </div>
          </div>
        </div>
        <div className="flex items-start gap-6">
          <div className="text-right">
            <div className="num text-[3vw] leading-none peso-titulo">{timeStr}</div>
            <div className="mt-2 text-[1vw] tracking-widest text-muted-foreground uppercase">
              {dateStr}
            </div>
          </div>
          <Link
            to="/$modulo/$secao"
            params={{ modulo: "producao", secao: "pcp" }}
            aria-label="Sair do monitor"
            className="grid size-alvo-toque place-items-center rounded-full border border-border text-muted-foreground hover:bg-muted"
          >
            <X aria-hidden className="size-icone-md" />
          </Link>
        </div>
      </header>

      <div
        className={cn(
          "mx-10 grid items-center gap-6 border-b-2 border-border pb-4 text-[0.9vw] tracking-[0.25em] text-muted-foreground uppercase peso-titulo",
          COLUNAS,
        )}
      >
        <div>Pedido</div>
        <div>Cliente</div>
        <div>Produto</div>
        <div className="text-right">Qtd.</div>
        <div className="text-right">Status</div>
      </div>

      <main className="flex-1 overflow-hidden px-10 pt-4">
        {aviso && (
          <div className="mt-6 flex items-center gap-3 rounded-lg border-2 border-status-setup bg-status-setup-bg px-6 py-4 text-[1.4vw] text-status-setup-fg">
            <TriangleAlert aria-hidden className="size-[2vw]" />
            {aviso}
          </div>
        )}
        {!aviso && current.length === 0 && (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <div className="text-[3vw] text-muted-foreground peso-titulo">
                Nenhum pedido em produção no momento
              </div>
              <div className="mt-3 text-[1.2vw] text-muted-foreground">
                Aguardando liberação da produção…
              </div>
            </div>
          </div>
        )}
        <div className="flex flex-col gap-3 pt-2">
          {current.map((entry, idx) => {
            if (entry.kind === "header") {
              return (
                <div
                  key={`h-${entry.label}-${idx}`}
                  className="mt-2 flex items-center gap-4 first:mt-0"
                >
                  <span className="text-[1.3vw] tracking-[0.3em] text-primary uppercase peso-titulo">
                    {entry.label}
                  </span>
                  <span className="h-0.5 flex-1 bg-primary/25" />
                </div>
              );
            }
            const row = entry.row;
            const alerta = row.urgente || /parado|urgente/i.test(row.status);
            return (
              <div
                key={row.id}
                className={cn(
                  "grid items-center gap-6 rounded-lg border-2 px-6 py-5",
                  COLUNAS,
                  alerta
                    ? "animate-pulse border-status-parada bg-status-parada-bg"
                    : "border-border bg-card",
                )}
              >
                <div className="num text-[1.8vw] peso-titulo">{row.pedido}</div>
                <div className="truncate text-[1.6vw] text-primary peso-titulo">{row.cliente}</div>
                <div className="text-[1.5vw] leading-tight break-words peso-medio">
                  {row.produto}
                </div>
                <div className="num text-right text-[1.8vw] peso-titulo">{row.quantidade}</div>
                <div className="text-right">
                  <span
                    className={cn(
                      "inline-flex items-center gap-2 rounded-lg px-5 py-2 text-[1.15vw] tracking-widest uppercase peso-titulo",
                      alerta
                        ? "bg-status-parada text-status-on"
                        : "bg-status-producao text-status-on",
                    )}
                  >
                    {alerta ? <TriangleAlert aria-hidden className="size-[1.2vw]" /> : null}
                    {row.status || "Em produção"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <footer className="flex items-center justify-between px-10 py-6 text-[0.9vw] tracking-[0.25em] text-muted-foreground uppercase">
        <div>
          {items.length} pedido{items.length === 1 ? "" : "s"} em produção
        </div>
        {pages.length > 1 && (
          <div className="flex items-center gap-2">
            {pages.map((_, i) => (
              <span
                key={i}
                className={cn("h-2 w-8 rounded-full", i === page ? "bg-primary" : "bg-border")}
              />
            ))}
          </div>
        )}
        <div>Atualiza a cada 2 min · Rotaciona a cada 15s</div>
      </footer>
    </div>
  );
}
