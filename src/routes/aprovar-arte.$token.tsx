/**
 * Porte de S1 /aprovar-arte/$token — portal público (sem login) de conferência e
 * aprovação digital de arte. Cada chamada ao servidor valida o token.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Download, Hand, MessageSquarePlus, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import {
  getAprovacaoPublicFn,
  addComentarioPublicFn,
  decidirAprovacaoPublicFn,
  type PaginaFace,
} from "@/lib/s1/aprovacoes.functions";
import { Button } from "@/components/ui/button";
import { Checkbox, DialogFooter, DialogHeader } from "@/telas/producao/s1/ui";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import logo from "@/assets/formapack-logo.png";

export const Route = createFileRoute("/aprovar-arte/$token")({
  ssr: false,
  component: PortalAprovacao,
  head: () => ({
    meta: [
      { title: "Aprovação Digital de Arte — Formapack" },
      {
        name: "description",
        content:
          "Confira a arte da sua embalagem, deixe comentários e aprove ou reprove para produção.",
      },
      { property: "og:title", content: "Aprovação Digital de Arte — Formapack" },
      {
        property: "og:description",
        content: "Portal de conferência e aprovação de arte da Formapack.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

type Data = Awaited<ReturnType<typeof getAprovacaoPublicFn>>;
type Comentario = Data["comentarios"][number];
type Validador = { nome: string; cargo: string; email: string };

const FACE_LABEL: Record<string, string> = {
  frente: "Frente",
  verso: "Verso",
  mascara_acabamento: "Máscara de Acabamentos",
};

function PortalAprovacao() {
  const { token } = Route.useParams();
  const load = useServerFn(getAprovacaoPublicFn);
  const [data, setData] = useState<Data | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [validador, setValidador] = useState<Validador | null>(null);
  const [imgs, setImgs] = useState<Record<string, string>>({});

  useEffect(() => {
    load({ data: { token } })
      .then(async (d) => {
        setData(d);
        const { artDisplayUrl } = await import("@/lib/s1/pdf-preview");
        const out: Record<string, string> = {};
        for (const p of d.paginas) out[p.face] = (await artDisplayUrl(p.url)) ?? p.url;
        setImgs(out);
      })
      .catch((e) => setErro(e instanceof Error ? e.message : "Link indisponível."));
    try {
      const v = sessionStorage.getItem(`aprov-${token}`);
      if (v) setValidador(JSON.parse(v));
    } catch {
      /* ignore */
    }
  }, [token, load]);

  if (erro) return <Centro titulo="Link indisponível" texto={erro} />;
  if (!data) return <Centro titulo="Carregando conferência…" texto="" />;

  const finalizado = data.status !== "pendente";
  if (!finalizado && !validador)
    return (
      <Identificacao
        data={data}
        onOk={(v) => {
          setValidador(v);
          sessionStorage.setItem(`aprov-${token}`, JSON.stringify(v));
        }}
      />
    );

  return (
    <Conferencia token={token} data={data} setData={setData} imgs={imgs} validador={validador} />
  );
}

function Centro({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted p-8 text-center">
      <div>
        <img src={logo} alt="Formapack" className="mx-auto mb-4 h-10" />
        <h1 className="texto-h2 peso-titulo">{titulo}</h1>
        <p className="mt-2 text-muted-foreground">{texto}</p>
      </div>
    </main>
  );
}

function Identificacao({ data, onOk }: { data: Data; onOk: (v: Validador) => void }) {
  const [v, setV] = useState<Validador>({ nome: "", cargo: "", email: "" });
  const ok = v.nome.trim() && v.cargo.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim());
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onOk({ nome: v.nome.trim(), cargo: v.cargo.trim(), email: v.email.trim() });
        }}
        className="w-full max-w-md space-y-4 rounded-lg border bg-card p-8 shadow-lg"
      >
        <img src={logo} alt="Formapack" className="mx-auto h-10" />
        <div className="text-center">
          <h1 className="texto-h3 peso-titulo">Conferência de Arte</h1>
          <p className="texto-body text-muted-foreground">
            {data.resumo.cliente} · {data.resumo.produto} {data.revisao && `· ${data.revisao}`}
          </p>
        </div>
        {(
          [
            ["nome", "Nome Completo do Validador", "text"],
            ["cargo", "Cargo / Departamento", "text"],
            ["email", "E-mail Corporativo", "email"],
          ] as const
        ).map(([k, l, t]) => (
          <label key={k} className="block texto-body peso-medio">
            {l} *
            <input
              required
              type={t}
              maxLength={160}
              value={v[k]}
              onChange={(e) => setV({ ...v, [k]: e.target.value })}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 texto-body"
            />
          </label>
        ))}
        <Button type="submit" disabled={!ok} className="w-full">
          Iniciar Conferência de Arte
        </Button>
      </form>
    </main>
  );
}

function Linha({ l, v }: { l: string; v?: string }) {
  if (!v) return null;
  return (
    <div className="flex justify-between gap-3 py-0.5 texto-small">
      <span className="text-muted-foreground">{l}</span>
      <span className="text-right peso-medio break-words">{v}</span>
    </div>
  );
}
function Bloco({ t, children }: { t: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border bg-card p-3">
      <h3 className="mb-1.5 texto-small peso-titulo uppercase tracking-wider text-primary">{t}</h3>
      {children}
    </section>
  );
}

function resumoTexto(data: Data) {
  const linhas = [
    `COMPROVANTE DE CONFERÊNCIA DE ARTE — FORMAPACK`,
    `Produto: ${data.resumo.produto} ${data.revisao}`,
    `Cliente: ${data.resumo.cliente}`,
    `Status: ${data.status.toUpperCase()}`,
    data.validador
      ? `Validador: ${data.validador.nome} (${data.validador.cargo}) — ${data.validador.email}`
      : "",
    data.validadoEm ? `Data/hora: ${new Date(data.validadoEm).toLocaleString("pt-BR")}` : "",
    data.justificativa ? `Justificativa: ${data.justificativa}` : "",
    "",
    `Comentários (${data.comentarios.length}):`,
    ...data.comentarios.map(
      (c, i) =>
        `${i + 1}. [${FACE_LABEL[c.pagina_face]}] ${c.comentario}${c.autor_nome ? ` — ${c.autor_nome}` : ""}`,
    ),
  ];
  return linhas.filter((l, i) => l || i > 6).join("\n");
}

function Conferencia({
  token,
  data,
  setData,
  imgs,
  validador,
}: {
  token: string;
  data: Data;
  setData: (d: Data) => void;
  imgs: Record<string, string>;
  validador: Validador | null;
}) {
  const addComentario = useServerFn(addComentarioPublicFn);
  const decidir = useServerFn(decidirAprovacaoPublicFn);
  const finalizado = data.status !== "pendente";
  const [face, setFace] = useState<PaginaFace>((data.paginas[0]?.face as PaginaFace) ?? "frente");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [tool, setTool] = useState<"pan" | "pin">("pan");
  const [novoPino, setNovoPino] = useState<{ x: number; y: number } | null>(null);
  const [texto, setTexto] = useState("");
  const [modal, setModal] = useState<null | "aprovar" | "reprovar">(null);
  const [checks, setChecks] = useState([false, false, false]);
  const [justificativa, setJustificativa] = useState("");
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ sx: number; sy: number; px: number; py: number } | null>(null);
  const imgRef = useRef<HTMLDivElement>(null);
  const r = data.resumo;
  const pagina = data.paginas.find((p) => p.face === face);
  const pinos = data.comentarios.map((c, i) => ({ ...c, n: i + 1 }));

  function reset() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function clickImg(e: React.MouseEvent) {
    if (tool !== "pin" || finalizado || !imgRef.current) return;
    const b = imgRef.current.getBoundingClientRect();
    setNovoPino({
      x: ((e.clientX - b.left) / b.width) * 100,
      y: ((e.clientY - b.top) / b.height) * 100,
    });
    setTexto("");
  }

  async function salvarPino() {
    if (!novoPino || !texto.trim()) return;
    try {
      const c = await addComentario({
        data: {
          token,
          face,
          x: novoPino.x,
          y: novoPino.y,
          comentario: texto,
          autor: validador?.nome ?? "",
        },
      });
      setData({ ...data, comentarios: [...data.comentarios, c as Comentario] });
      setNovoPino(null);
      toast.success("Comentário adicionado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar.");
    }
  }

  async function confirmar(status: "aprovado" | "reprovado") {
    if (!validador) return;
    setBusy(true);
    try {
      const res = await decidir({ data: { token, status, ...validador, justificativa } });
      setData({ ...data, status, validador, validadoEm: res.validadoEm, justificativa });
      setModal(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao registrar.");
    } finally {
      setBusy(false);
    }
  }

  function baixarComprovante() {
    const blob = new Blob([resumoTexto(data)], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `comprovante-aprovacao-${r.produto.replace(/[^\w-]+/g, "_")}.txt`;
    a.click();
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted">
      <header className="flex items-center justify-between gap-4 border-b bg-card px-4 py-2">
        <div className="flex items-center gap-3">
          <img src={logo} alt="Formapack" className="h-8" />
          <div>
            <p className="texto-body peso-titulo">{r.produto}</p>
            <p className="texto-small text-muted-foreground">
              {r.cliente} {data.revisao && `· ${data.revisao}`}
            </p>
          </div>
        </div>
        {validador && !finalizado && (
          <p className="texto-small text-muted-foreground">
            Validador: <b>{validador.nome}</b>
          </p>
        )}
      </header>

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[18.75rem_1fr]">
        <aside className="space-y-3 overflow-auto border-r bg-background p-3 lg:max-h-[calc(100vh-3.0625rem)]">
          <Bloco t="1. Informações">
            <Linha l="Cliente" v={r.cliente} />
            <Linha l="Produto" v={r.produto} />
            <Linha l="Representante" v={r.representante} />
            <Linha l="Fechamento" v={r.fechamento} />
            <Linha l="Modelo" v={r.modelo} />
          </Bloco>
          <Bloco t="2. Substrato">
            <Linha l="Substrato / Papel" v={r.substrato} />
            <Linha l="Formato Aberto" v={r.formatoAberto && `${r.formatoAberto} mm`} />
            <Linha l="Formato Fechado" v={r.formatoFechado && `${r.formatoFechado} mm`} />
            <Linha l="Código da Faca" v={r.codigoFaca} />
          </Bloco>
          <Bloco t="3. Impressão">
            <Linha l="Tipo" v={r.tipoImpressao} />
            <Linha l="Lados" v={r.lados} />
            <Linha l="Ref. de Cor" v={r.refCor} />
            {[
              ["Frente", r.coresFrente],
              ["Verso", r.coresVerso],
            ].map(
              ([l, cs]) =>
                (cs as string[]).length > 0 && (
                  <div key={l as string} className="mt-1">
                    <p className="texto-small text-muted-foreground">Cores {l as string}</p>
                    <div className="flex flex-wrap gap-1">
                      {(cs as string[]).map((c) => (
                        <span
                          key={c}
                          className="inline-flex max-w-full whitespace-normal break-words rounded-full border px-2 py-0.5 texto-small peso-medio"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                ),
            )}
          </Bloco>
          <Bloco t="4. Acabamentos / Observações">
            {r.acabamentos.length ? (
              <ul className="list-disc pl-4 texto-small">
                {r.acabamentos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            ) : (
              <p className="texto-small text-muted-foreground">Sem acabamentos.</p>
            )}
            <Linha l="Formato do Clichê" v={r.formatoCliche} />
            {r.observacoes && (
              <p className="mt-1 whitespace-pre-wrap texto-small">{r.observacoes}</p>
            )}
          </Bloco>
          {data.comentarios.length > 0 && (
            <Bloco t={`Comentários (${data.comentarios.length})`}>
              <ol className="space-y-1 texto-small">
                {pinos.map((c) => (
                  <li key={c.id}>
                    <b>{c.n}.</b>{" "}
                    <span className="text-muted-foreground">[{FACE_LABEL[c.pagina_face]}]</span>{" "}
                    {c.comentario}
                  </li>
                ))}
              </ol>
            </Bloco>
          )}
        </aside>

        <section className="relative flex flex-col">
          <nav className="flex flex-wrap gap-1 border-b bg-card px-3 py-2">
            {data.paginas.map((p, i) => (
              <button
                key={p.face}
                onClick={() => {
                  setFace(p.face);
                  reset();
                  setNovoPino(null);
                }}
                className={`rounded-md px-3 py-1.5 texto-small peso-medio ${face === p.face ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
              >
                Página {i + 1}: {p.titulo}
              </button>
            ))}
            {!data.paginas.length && (
              <span className="texto-body text-muted-foreground">
                Nenhuma arte anexada a esta ficha.
              </span>
            )}
          </nav>

          <div className="absolute left-3 top-16 z-20 flex flex-col gap-1 rounded-lg border bg-card p-1 shadow-lg">
            <IconBtn t="Ampliar" onClick={() => setZoom((z) => Math.min(6, z * 1.25))}>
              <ZoomIn size={18} />
            </IconBtn>
            <IconBtn t="Reduzir" onClick={() => setZoom((z) => Math.max(0.4, z / 1.25))}>
              <ZoomOut size={18} />
            </IconBtn>
            <IconBtn
              t="Resetar zoom / Arrastar"
              active={tool === "pan"}
              onClick={() => {
                reset();
                setTool("pan");
              }}
            >
              <RotateCcw size={18} />
            </IconBtn>
            <IconBtn t="Arrastar" active={tool === "pan"} onClick={() => setTool("pan")}>
              <Hand size={18} />
            </IconBtn>
            {!finalizado && (
              <IconBtn
                t="Adicionar pino de comentário"
                active={tool === "pin"}
                onClick={() => setTool("pin")}
              >
                <MessageSquarePlus size={18} />
              </IconBtn>
            )}
            {pagina && (
              <a
                href={pagina.url}
                target="_blank"
                rel="noreferrer"
                title="Baixar arquivo de conferência"
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-muted"
              >
                <Download size={18} />
              </a>
            )}
          </div>

          <div
            className={`relative flex-1 overflow-hidden ${tool === "pin" && !finalizado ? "cursor-crosshair" : "cursor-grab"}`}
            style={{ minHeight: "60vh" }}
            onWheel={(e) =>
              setZoom((z) => Math.min(6, Math.max(0.4, z * (e.deltaY < 0 ? 1.1 : 0.9))))
            }
            onPointerDown={(e) => {
              if (tool === "pan")
                drag.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (d) setPan({ x: d.px + e.clientX - d.sx, y: d.py + e.clientY - d.sy });
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerLeave={() => (drag.current = null)}
          >
            <div className="absolute inset-0 flex items-center justify-center p-8">
              {pagina && imgs[face] ? (
                <div
                  ref={imgRef}
                  className="relative"
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transformOrigin: "center",
                  }}
                  onClick={clickImg}
                >
                  <img
                    src={imgs[face]}
                    alt={pagina.titulo}
                    draggable={false}
                    className="block max-h-[75vh] max-w-full select-none object-contain shadow-lg"
                  />
                  {pinos
                    .filter((c) => c.pagina_face === face && c.pos_x != null)
                    .map((c) => (
                      <span
                        key={c.id}
                        title={c.comentario}
                        className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-destructive texto-small peso-titulo text-destructive-foreground shadow-sm ring-2 ring-background"
                        style={{
                          left: `${c.pos_x}%`,
                          top: `${c.pos_y}%`,
                          transform: `translate(-50%,-50%) scale(${1 / zoom})`,
                        }}
                      >
                        {c.n}
                      </span>
                    ))}
                  {novoPino && (
                    <div
                      className="absolute z-10"
                      style={{
                        left: `${novoPino.x}%`,
                        top: `${novoPino.y}%`,
                        transform: `scale(${1 / zoom})`,
                        transformOrigin: "top left",
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <span className="absolute -left-3 -top-3 flex h-6 w-6 items-center justify-center rounded-full bg-destructive texto-small peso-titulo text-destructive-foreground">
                        {pinos.length + 1}
                      </span>
                      <div className="ml-4 mt-3 w-64 space-y-2 rounded-lg border bg-popover p-2 shadow-lg">
                        <textarea
                          autoFocus
                          maxLength={2000}
                          value={texto}
                          onChange={(e) => setTexto(e.target.value)}
                          placeholder={`Observação na ${FACE_LABEL[face]}…`}
                          className="h-20 w-full rounded-sm border border-input bg-background p-1.5 texto-small"
                        />
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setNovoPino(null)}>
                            Cancelar
                          </Button>
                          <Button
                            size="sm"
                            disabled={!texto.trim()}
                            onClick={() => void salvarPino()}
                          >
                            Salvar
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : pagina ? (
                <p className="texto-body text-muted-foreground">Carregando arte…</p>
              ) : null}
            </div>
          </div>

          {!finalizado ? (
            <div className="fixed bottom-4 right-4 z-30 flex gap-2 rounded-lg border bg-card p-2 shadow-lg">
              <Button variant="destructive" size="default" onClick={() => setModal("reprovar")}>
                ✕ REPROVADO
              </Button>
              <Button
                size="default"
                className="bg-status-concluida text-primary-foreground hover:bg-status-concluida"
                onClick={() => setModal("aprovar")}
              >
                ✓ APROVADO
              </Button>
            </div>
          ) : (
            <div className="fixed bottom-4 right-4 z-30 w-80 space-y-2 rounded-lg border bg-card p-4 shadow-lg">
              <p
                className={`rotate-[-3deg] rounded-sm border-4 px-3 py-1 text-center texto-h3 peso-titulo tracking-widest ${data.status === "aprovado" ? "border-status-concluida text-status-concluida-fg" : "border-destructive text-destructive"}`}
              >
                {data.status === "aprovado" ? "APROVADO" : "REPROVADO"}
              </p>
              <p className="texto-small">
                Por <b>{data.validador?.nome}</b>
                {data.validador?.cargo && ` (${data.validador.cargo})`}
              </p>
              {data.validadoEm && (
                <p className="texto-small text-muted-foreground">
                  {new Date(data.validadoEm).toLocaleString("pt-BR")}
                </p>
              )}
              {data.justificativa && (
                <p className="texto-small">Justificativa: {data.justificativa}</p>
              )}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={baixarComprovante}>
                  Baixar Comprovante
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(resumoTexto(data))
                      .then(() => toast.success("Resumo copiado"))
                  }
                >
                  Copiar Resumo
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>

      <Dialog open={modal === "aprovar"} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar aprovação da arte</DialogTitle>
            <DialogDescription>Marque todas as confirmações para liberar.</DialogDescription>
          </DialogHeader>
          {[
            "Conferi todos os textos e a ortografia.",
            "Conferi dimensões, cores e acabamentos.",
            "Estou ciente de que a aprovação libera a arte para produção.",
          ].map((t, i) => (
            <label key={t} className="flex items-start gap-2 texto-body">
              <Checkbox
                checked={checks[i]}
                onCheckedChange={(v) => setChecks(checks.map((c, j) => (j === i ? v === true : c)))}
              />
              {t}
            </label>
          ))}
          <DialogFooter>
            <Button
              disabled={busy || !checks.every(Boolean)}
              className="bg-status-concluida hover:bg-status-concluida"
              onClick={() => void confirmar("aprovado")}
            >
              {busy ? "Registrando…" : "Confirmar Aprovação"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={modal === "reprovar"} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reprovar arte</DialogTitle>
            <DialogDescription>
              Revise seus comentários e informe a justificativa geral.
            </DialogDescription>
          </DialogHeader>
          {pinos.length ? (
            <ol className="max-h-40 space-y-1 overflow-auto texto-small">
              {pinos.map((c) => (
                <li key={c.id}>
                  <b>{c.n}.</b> [{FACE_LABEL[c.pagina_face]}] {c.comentario}
                </li>
              ))}
            </ol>
          ) : (
            <p className="texto-small text-muted-foreground">Nenhum pino de comentário inserido.</p>
          )}
          <textarea
            maxLength={3000}
            value={justificativa}
            onChange={(e) => setJustificativa(e.target.value)}
            placeholder="Justificativa da reprovação (obrigatória)"
            className="h-24 w-full rounded-md border border-input bg-background p-2 texto-body"
          />
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={busy || !justificativa.trim()}
              onClick={() => void confirmar("reprovado")}
            >
              {busy ? "Registrando…" : "Confirmar Reprovação"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function IconBtn({
  t,
  onClick,
  active,
  children,
}: {
  t: string;
  onClick: () => void;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={t}
      aria-label={t}
      onClick={onClick}
      className={`flex h-9 w-9 items-center justify-center rounded-lg ${active ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
    >
      {children}
    </button>
  );
}
