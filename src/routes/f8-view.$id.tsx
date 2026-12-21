/**
 * Porte de S1 /f8-view/$id — Visualizador de Chão de Fábrica (público, sem login).
 * Aceita o token longo do QR novo ou o ID do QR antigo; visual no fundo branco (D-016).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getF8PublicaFn } from "@/lib/s1/producao.functions";
import { normalizeF8Id } from "@/lib/s1/f8-identifiers";

export const Route = createFileRoute("/f8-view/$id")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    item: search.item != null ? Number(search.item) : undefined,
    component: search.component != null ? Number(search.component) : undefined,
  }),
  component: FabricaViewer,
  head: () => ({
    meta: [
      { title: "Visualizador de Produção — Ficha F8 Formapack" },
      {
        name: "description",
        content:
          "Conferência de arte no chão de fábrica: cliente, produto, código da faca e artes em alta resolução com zoom.",
      },
      { property: "og:title", content: "Visualizador de Produção — Ficha F8 Formapack" },
      {
        property: "og:description",
        content: "Artes de produção com zoom e download em alta resolução.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

type PublicF8 = Awaited<ReturnType<typeof getF8PublicaFn>>;

function FabricaViewer() {
  const { id } = Route.useParams();
  const { item, component } = Route.useSearch();
  const load = useServerFn(getF8PublicaFn);
  const [data, setData] = useState<PublicF8 | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const [zoomTitulo, setZoomTitulo] = useState("");

  useEffect(() => {
    setErro(null);
    setData(null);
    load({ data: { id, item, component } })
      .then((d) => setData(d))
      .catch((e) => setErro(e instanceof Error ? e.message : "Falha ao carregar a ficha."));
  }, [id, item, component, load]);

  if (erro) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-8 text-center text-foreground">
        <div>
          <h1 className="texto-h2 peso-titulo">Ficha indisponível</h1>
          <p className="mt-2 text-muted-foreground">{erro}</p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main
        className="min-h-screen animate-pulse bg-background pb-16"
        aria-label="Carregando ficha"
      >
        <header className="space-y-3 border-b border-border bg-card px-5 py-5">
          <div className="h-3 w-24 rounded-sm bg-muted" />
          <div className="h-9 w-2/3 rounded-sm bg-muted" />
          <div className="h-5 w-1/3 rounded-sm bg-muted" />
          <div className="h-10 w-56 rounded-lg bg-muted" />
        </header>
        <div className="space-y-8 px-5 py-8">
          {[0, 1].map((i) => (
            <div key={i} className="h-72 rounded-lg border border-border bg-card" />
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background pb-16 text-foreground">
      <header className="border-b border-border bg-card px-5 py-5">
        <p className="texto-codigo texto-small uppercase tracking-[0.2em] text-status-concluida-fg">
          {normalizeF8Id(data.id)}
        </p>
        <h1 className="mt-2 texto-h1 peso-titulo leading-tight sm:texto-h1">
          {data.cliente || "—"}
        </h1>
        <p className="mt-1 texto-h3 peso-medio text-foreground">{data.produto || "—"}</p>
        <div className="mt-3 inline-flex flex-wrap items-center gap-3 rounded-lg bg-muted px-4 py-2">
          <span className="texto-small uppercase tracking-wide text-muted-foreground">
            Código da Faca
          </span>
          <span className="texto-h3 peso-titulo text-foreground">{data.codigoFaca || "—"}</span>
        </div>
      </header>

      <div className="space-y-8 px-5 py-8">
        {data.componentes.map((c) => (
          <ComponenteSecao
            key={c.nome}
            c={c}
            onZoom={(url, titulo) => {
              setZoomUrl(url);
              setZoomTitulo(titulo);
            }}
          />
        ))}
      </div>

      {zoomUrl && (
        <ZoomOverlay url={zoomUrl} titulo={zoomTitulo} onClose={() => setZoomUrl(null)} />
      )}
    </main>
  );
}

type PublicComponente = PublicF8["componentes"][number];

/** Seção de um componente com abas Arte Final (PG 01) e Ferramentais (PG 02). */
function ComponenteSecao({
  c,
  onZoom,
}: {
  c: PublicComponente;
  onZoom: (url: string, titulo: string) => void;
}) {
  const temFerramental = !!(c.ferramentalUrl || c.desenhoUrl);
  const [aba, setAba] = useState<"arte" | "ferramental">("arte");

  const artes =
    aba === "arte"
      ? ([
          { selo: "ARTE — FRENTE", url: c.frenteUrl },
          { selo: "ARTE — VERSO", url: c.versoUrl },
          { selo: "ARTE — SUPORTE", url: c.suporteUrl },
        ] as const)
      : ([
          {
            selo: "ESQUEMA DE MONTAGEM / APROVEITAMENTO DA CHAPA",
            url: c.desenhoUrl,
          },
          { selo: "MÁSCARAS DE ACABAMENTO / VISÃO GERAL", url: c.ferramentalUrl },
        ] as const);

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <h2 className="texto-h3 peso-titulo text-foreground">{c.nome}</h2>
      <p className="mt-1 texto-body text-muted-foreground">
        {[c.substratoReal, c.tipoImpressao, c.ladosImpressao].filter(Boolean).join(" • ") ||
          "Sem dados técnicos informados"}
      </p>

      {temFerramental && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAba("arte")}
            className={`rounded-lg px-3 py-2 texto-small peso-titulo ${
              aba === "arte" ? "bg-status-concluida text-foreground" : "bg-card text-foreground"
            }`}
          >
            🎨 Arte Final (PG 01)
          </button>
          <button
            type="button"
            onClick={() => setAba("ferramental")}
            className={`rounded-lg px-3 py-2 texto-small peso-titulo ${
              aba === "ferramental"
                ? "bg-status-concluida text-foreground"
                : "bg-card text-foreground"
            }`}
          >
            📐 Ferramentais / Máscaras (PG 02)
          </button>
        </div>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {artes
          .filter((a) => a.url)
          .map((a) => (
            <article
              key={a.selo}
              className="overflow-hidden rounded-lg border border-border bg-card"
            >
              <div className="flex items-center justify-between bg-card px-3 py-2">
                <span className="texto-small peso-titulo tracking-wider text-status-concluida-fg">
                  {a.selo}
                </span>
                <a
                  href={a.url!}
                  download
                  className="rounded-lg bg-status-concluida px-3 py-1.5 texto-small peso-medio text-foreground"
                >
                  📥 Baixar Original (Alta Resolução)
                </a>
              </div>
              <ArtThumb
                url={a.url!}
                alt={`${a.selo} do componente ${c.nome}`}
                onZoom={(display) => onZoom(display, `${c.nome} — ${a.selo}`)}
              />
              <p className="px-3 py-2 text-center texto-small text-muted-foreground">
                Toque na imagem para zoom em tela cheia
              </p>
            </article>
          ))}
        {!artes.some((a) => a.url) && (
          <p className="texto-body text-muted-foreground">
            {aba === "arte"
              ? "Nenhuma arte anexada para este componente."
              : "Nenhum ferramental anexado para este componente."}
          </p>
        )}
      </div>
    </section>
  );
}

/** Visualizador em tela cheia com pan & zoom (mouse, toque e pinch). */
function ZoomOverlay({
  url,
  titulo,
  onClose,
}: {
  url: string;
  titulo: string;
  onClose: () => void;
}) {
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const pinch = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function clamp(v: number) {
    return Math.min(8, Math.max(1, v));
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background/95">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <span className="truncate texto-body peso-titulo text-foreground">{titulo}</span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setScale((s) => clamp(s - 0.5))}
            className="rounded-lg bg-card px-3 py-1.5 texto-body peso-titulo text-foreground"
            aria-label="Reduzir zoom"
          >
            −
          </button>
          <span className="w-14 text-center texto-small text-foreground">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => setScale((s) => clamp(s + 0.5))}
            className="rounded-lg bg-card px-3 py-1.5 texto-body peso-titulo text-foreground"
            aria-label="Aumentar zoom"
          >
            +
          </button>
          <button
            onClick={() => {
              setScale(1);
              setPos({ x: 0, y: 0 });
            }}
            className="rounded-lg bg-card px-3 py-1.5 texto-small peso-medio text-foreground"
          >
            Reset
          </button>
          <button
            onClick={onClose}
            className="rounded-lg bg-status-concluida px-3 py-1.5 texto-small peso-medio text-foreground"
          >
            Fechar ✕
          </button>
        </div>
      </div>

      <div
        className="relative flex-1 touch-none overflow-hidden"
        onWheel={(e) => setScale((s) => clamp(s - e.deltaY * 0.002))}
        onDoubleClick={() => setScale((s) => (s > 1 ? 1 : 2.5))}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          setPos({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
        }}
        onPointerUp={() => (drag.current = null)}
        onTouchMove={(e) => {
          if (e.touches.length !== 2) return;
          const [a, b] = [e.touches[0]!, e.touches[1]!];
          const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          if (pinch.current) setScale((s) => clamp(s * (dist / pinch.current!)));
          pinch.current = dist;
        }}
        onTouchEnd={() => (pinch.current = null)}
      >
        <img
          src={url}
          alt={titulo}
          draggable={false}
          className="absolute left-1/2 top-1/2 max-h-none max-w-none select-none"
          style={{
            transform: `translate(-50%, -50%) translate(${pos.x}px, ${pos.y}px) scale(${scale})`,
            width: "90vw",
            objectFit: "contain",
          }}
        />
      </div>
      <p className="border-t border-border px-4 py-2 text-center texto-small text-muted-foreground">
        Arraste para mover • Rolagem ou pinça para zoom • Duplo clique para ampliar
      </p>
    </div>
  );
}

/** Miniatura da arte: converte PDFs na Página 1 renderizada em PNG. */
function ArtThumb({
  url,
  alt,
  onZoom,
}: {
  url: string;
  alt: string;
  onZoom: (displayUrl: string) => void;
}) {
  const [display, setDisplay] = useState<string>(url);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      const { artDisplayUrl } = await import("@/lib/s1/pdf-preview");
      const d = await artDisplayUrl(url);
      if (ativo && d) setDisplay(d);
    })();
    return () => {
      ativo = false;
    };
  }, [url]);

  return (
    <button
      type="button"
      onClick={() => onZoom(display)}
      className="block w-full"
      title="Toque para ampliar"
    >
      <img
        src={display}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="h-full max-h-[60vh] w-full bg-card object-contain p-2"
      />
    </button>
  );
}
