import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pagina } from "@/components/layout/Pagina";
import type { PropsTela } from "@/telas/registro";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "./ui";
import { FacaFormModal } from "./FacaFormModal";
import { FormaFinderChat } from "./FormaFinderChat";
import { CATEGORIES } from "@/lib/s1/pricing";
import {
  buscarFacas,
  buscarFacasSoltas,
  linkPlantaTecnica,
  confirmarNoEstoque,
  grupoToPrefill,
  listarComponentes,
  marcarNaoEncontrada,
  storeMolde,
  vincularConjunto,
  TIPOS_COMPONENTE,
  type FacaGrupo,
  type FacaRow,
  type FiltroAuditoria,
} from "@/lib/s1/facas";

const TOLERANCIAS = [0, 2, 5, 10, 20];
const PAGE_SIZE = 12;

/**
 * Porte de S1 /catalogo-facas — Catálogo de Facas (FormaFinder).
 * O acervo começa vazio: os dados de facas aguardam a liberação da equipe (D-011).
 */
export default function TelaCatalogoFacas({ modulo }: PropsTela) {
  const navigate = useNavigate();
  const [largura, setLargura] = useState("");
  const [altura, setAltura] = useState("");
  const [profundidade, setProfundidade] = useState("");
  const [tolerancia, setTolerancia] = useState(5);
  const [categoria, setCategoria] = useState<string>("todas");
  const [texto, setTexto] = useState("");
  const [auditoria, setAuditoria] = useState<FiltroAuditoria>("todas");
  const [page, setPage] = useState(1);

  const [grupos, setGrupos] = useState<FacaGrupo[]>([]);
  const [total, setTotal] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [recarregar, setRecarregar] = useState(0);

  const [aberto, setAberto] = useState<string | null>(null);
  const [componentes, setComponentes] = useState<Record<string, FacaRow[]>>({});
  const [carregandoComp, setCarregandoComp] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<FacaRow | null>(null);
  const [vinculando, setVinculando] = useState<FacaGrupo | null>(null);
  const [editando, setEditando] = useState<FacaRow | null>(null);
  const [criando, setCriando] = useState(false);

  const copiarPlanta = async (row: FacaRow) => {
    if (!row.pdf) return;
    try {
      const url = await linkPlantaTecnica(row.pdf);
      await navigator.clipboard.writeText(url);
      toast.success("Link da planta copiado.");
    } catch {
      toast.error("Não foi possível gerar o link da planta.");
    }
  };

  const editarGrupo = async (grupo: FacaGrupo) => {
    try {
      const rows = componentes[grupo.mestraId] ?? (await listarComponentes(grupo.mestraId));
      setComponentes((prev) => ({ ...prev, [grupo.mestraId]: rows }));
      if (rows[0]) setEditando(rows[0]);
      else toast.error("Registro não encontrado para edição.");
    } catch {
      toast.error("Não foi possível abrir a edição deste ferramental.");
    }
  };

  const recarregarTudo = () => {
    setComponentes({});
    setRecarregar((n) => n + 1);
  };

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro(null);
    const timer = setTimeout(() => {
      buscarFacas({
        largura: largura ? Number(largura) : undefined,
        altura: altura ? Number(altura) : undefined,
        profundidade: profundidade ? Number(profundidade) : undefined,
        toleranciaMm: tolerancia,
        categoria,
        texto,
        auditoria,
        page,
        pageSize: PAGE_SIZE,
      })
        .then((res) => {
          if (!ativo) return;
          setGrupos(res.grupos);
          setTotal(res.total);
        })
        .catch((e: unknown) => {
          if (!ativo) return;
          setErro(e instanceof Error ? e.message : "Falha ao consultar o acervo de facas.");
        })
        .finally(() => ativo && setCarregando(false));
    }, 250);
    return () => {
      ativo = false;
      clearTimeout(timer);
    };
  }, [largura, altura, profundidade, tolerancia, categoria, texto, auditoria, page, recarregar]);

  useEffect(() => {
    setPage(1);
  }, [largura, altura, profundidade, tolerancia, categoria, texto, auditoria]);

  const totalPaginas = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const abrirComponentes = async (grupo: FacaGrupo) => {
    if (aberto === grupo.mestraId) {
      setAberto(null);
      return;
    }
    setAberto(grupo.mestraId);
    if (componentes[grupo.mestraId]) return;
    setCarregandoComp(true);
    try {
      const rows = await listarComponentes(grupo.mestraId);
      setComponentes((prev) => ({ ...prev, [grupo.mestraId]: rows }));
    } catch {
      toast.error("Não foi possível carregar os componentes deste conjunto.");
    } finally {
      setCarregandoComp(false);
    }
  };

  const usarMolde = async (grupo: FacaGrupo) => {
    try {
      const rows = componentes[grupo.mestraId] ?? (await listarComponentes(grupo.mestraId));
      storeMolde(grupoToPrefill(grupo, rows));
      void navigate({ href: "/comercial/sod-nova" });
    } catch {
      toast.error("Não foi possível carregar o molde.");
    }
  };

  const confirmarEstoque = async (row: FacaRow) => {
    try {
      await confirmarNoEstoque(row.id);
      setComponentes((prev) => ({
        ...prev,
        [aberto!]: (prev[aberto!] ?? []).map((c) =>
          c.id === row.id ? { ...c, verificacao_fisica: true } : c,
        ),
      }));
      setRecarregar((n) => n + 1);
      toast.success("Faca confirmada no estoque.");
    } catch {
      toast.error("Falha ao confirmar a faca no estoque.");
    }
  };

  const removerFaca = async (row: FacaRow) => {
    try {
      await marcarNaoEncontrada(row.id);
      setComponentes((prev) => ({
        ...prev,
        [aberto!]: (prev[aberto!] ?? []).filter((c) => c.id !== row.id),
      }));
      setRecarregar((n) => n + 1);
      toast.success("Faca removida do acervo.");
    } catch {
      toast.error("Falha ao remover a faca.");
    }
  };

  const limpar = () => {
    setLargura("");
    setAltura("");
    setProfundidade("");
    setTolerancia(5);
    setCategoria("todas");
    setTexto("");
    setAuditoria("todas");
  };

  return (
    <Pagina
      sobretitulo={modulo.nome}
      modulo={modulo}
      titulo="Catálogo de Facas — FormaFinder"
      descricao="Acervo real de ferramentais. Pesquise por medida, audite o estoque físico e reutilize moldes em novos projetos."
      acoes={
        <Button onClick={() => setCriando(true)}>
          <Plus aria-hidden />
          Cadastrar Novo Ferramental
        </Button>
      }
    >
      <div className="flex flex-col">
        {/* Motor de busca */}
        <section className="mb-6 rounded-lg border border-border bg-card p-5 shadow-sm">
          <h2 className="texto-body peso-medio text-foreground">Buscar por medida</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <NumField label="Largura (L)" value={largura} onChange={setLargura} />
            <NumField label="Altura (A)" value={altura} onChange={setAltura} />
            <NumField label="Profundidade (P)" value={profundidade} onChange={setProfundidade} />
            <label className="block">
              <span className="mb-1 block texto-small peso-titulo uppercase tracking-[0.1em] text-primary">
                Tolerância
              </span>
              <select
                value={tolerancia}
                onChange={(e) => setTolerancia(Number(e.target.value))}
                className="w-full rounded-md border border-border bg-card px-2.5 py-2 texto-body peso-medio text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                {TOLERANCIAS.map((t) => (
                  <option key={t} value={t}>
                    {t === 0 ? "Medida exata" : `± ${t} mm`}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block texto-small peso-titulo uppercase tracking-[0.1em] text-primary">
                Produto / Cliente / Nº
              </span>
              <input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Ex: panettone, 1019"
                className="w-full rounded-md border border-border bg-card px-2.5 py-2 texto-body text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </label>
          </div>

          {/* Categorias — espelham a criação de SOD */}
          <div className="mt-5">
            <span className="texto-small peso-titulo uppercase tracking-[0.1em] text-muted-foreground">
              Categoria
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              <Chip active={categoria === "todas"} onClick={() => setCategoria("todas")}>
                Todas
              </Chip>
              {CATEGORIES.map((c) => (
                <Chip
                  key={c.id}
                  active={categoria === c.label}
                  onClick={() => setCategoria(c.label)}
                >
                  {c.label}
                </Chip>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <span className="texto-small peso-titulo uppercase tracking-[0.1em] text-muted-foreground">
              Auditoria de estoque
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  ["todas", "Todas"],
                  ["auditadas", "Auditadas"],
                  ["pendentes", "Não auditadas"],
                ] as [FiltroAuditoria, string][]
              ).map(([id, label]) => (
                <Chip key={id} active={auditoria === id} onClick={() => setAuditoria(id)}>
                  {label}
                </Chip>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between">
            <p className="texto-small text-muted-foreground">
              {carregando ? "Consultando acervo…" : `${total} conjunto(s) encontrado(s)`}
            </p>
            <button
              type="button"
              onClick={limpar}
              className="rounded-lg border border-border px-3 py-1.5 texto-small peso-medio text-muted-foreground transition hover:bg-muted"
            >
              Limpar filtros
            </button>
          </div>
        </section>

        {erro && (
          <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-4 texto-body text-destructive">
            {erro}
          </div>
        )}

        {/* Resultados */}
        <section className="space-y-4">
          {!carregando && grupos.length === 0 && !erro && (
            <div className="rounded-lg border border-dashed border-border bg-muted/30 p-10 text-center">
              <p className="texto-body text-muted-foreground">
                Nenhuma faca encontrada com esses critérios. Amplie a tolerância ou limpe os
                filtros.
              </p>
            </div>
          )}

          {grupos.map((grupo) => {
            const expandido = aberto === grupo.mestraId;
            const pecas = componentes[grupo.mestraId] ?? [];
            const auditadoTotal = grupo.componentes > 0 && grupo.auditadas === grupo.componentes;
            return (
              <article
                key={grupo.mestraId}
                className="overflow-hidden rounded-lg border border-border bg-card shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 p-5">
                  <div className="min-w-[13.75rem] flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words texto-body peso-medio text-foreground">
                        {grupo.produto}
                      </h3>
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 texto-small peso-titulo uppercase tracking-wide text-primary">
                        {grupo.categoria ?? "Sem categoria"}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 texto-small peso-titulo ${
                          auditadoTotal
                            ? "bg-status-concluida-bg text-status-concluida-fg"
                            : "bg-status-setup-bg text-status-setup-fg"
                        }`}
                      >
                        {auditadoTotal ? "Auditada no Estoque" : "Não Auditada"}
                      </span>
                    </div>
                    <p className="mt-1 break-words texto-small text-muted-foreground">
                      Nº {grupo.numero ?? "—"} · Ref. {grupo.referencia || "—"} ·{" "}
                      {grupo.componentes} componente(s)
                      {grupo.componentes > 1 && ` · ${grupo.auditadas} auditado(s)`}
                    </p>
                    {grupo.cliente && (
                      <p className="mt-0.5 break-words texto-small text-muted-foreground">
                        {grupo.cliente}
                      </p>
                    )}
                    <p className="mt-2 texto-body peso-medio text-foreground">
                      {grupo.largura} × {grupo.altura} × {grupo.profundidade} mm
                      <span className="ml-1 texto-small font-normal text-muted-foreground">
                        (L × A × P — conjunto)
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-col items-stretch gap-2">
                    <button
                      type="button"
                      onClick={() => abrirComponentes(grupo)}
                      className="rounded-lg border border-border px-4 py-2 texto-small peso-medio text-foreground transition hover:bg-muted"
                    >
                      {expandido ? "Ocultar componentes" : "Ver componentes"}
                    </button>
                    <button
                      type="button"
                      onClick={() => usarMolde(grupo)}
                      className="rounded-lg bg-primary px-4 py-2 texto-small peso-medio text-primary-foreground shadow-sm transition hover:brightness-105"
                    >
                      Utilizar este molde em Nova SOD
                    </button>
                    <button
                      type="button"
                      onClick={() => editarGrupo(grupo)}
                      className="rounded-lg border border-border px-4 py-2 texto-small peso-medio text-foreground transition hover:bg-muted"
                    >
                      Editar
                    </button>
                    {grupo.componentes === 1 && (
                      <button
                        type="button"
                        onClick={() => setVinculando(grupo)}
                        className="rounded-lg border border-primary/40 px-4 py-2 texto-small peso-medio text-primary transition hover:bg-primary/5"
                      >
                        Vincular a um Conjunto
                      </button>
                    )}
                  </div>
                </div>

                {expandido && (
                  <div className="border-t border-border bg-muted/30 p-5">
                    <h4 className="mb-3 texto-small peso-titulo uppercase tracking-wider text-muted-foreground">
                      Componentes do conjunto
                    </h4>
                    {carregandoComp && pecas.length === 0 ? (
                      <p className="texto-small text-muted-foreground">Carregando componentes…</p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {pecas.map((c) => (
                          <div key={c.id} className="rounded-lg border border-border bg-card p-3">
                            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md border border-dashed border-border bg-muted/40">
                              {c.pdf && /\.(jpe?g|png|webp|gif)$/i.test(c.pdf) ? (
                                <img
                                  src={c.pdf}
                                  alt={`Faca do componente ${c.tipo_componente ?? c.produto}`}
                                  loading="lazy"
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <span className="px-2 text-center texto-small text-muted-foreground">
                                  Pré-visualização indisponível
                                </span>
                              )}
                            </div>
                            <p className="mt-2 break-words texto-body peso-medio text-foreground">
                              {c.tipo_componente ?? "Componente"}
                            </p>
                            <p className="break-words texto-small text-muted-foreground">
                              {c.numero ?? "—"} · {Number(c.l ?? 0)} × {Number(c.a ?? 0)} ×{" "}
                              {Number(c.p ?? 0)} mm
                            </p>
                            <span
                              className={`mt-2 inline-block rounded-full px-2 py-0.5 texto-small peso-titulo ${
                                c.verificacao_fisica
                                  ? "bg-status-concluida-bg text-status-concluida-fg"
                                  : "bg-status-setup-bg text-status-setup-fg"
                              }`}
                            >
                              {c.verificacao_fisica ? "Auditada" : "Não Auditada"}
                            </span>

                            {c.pdf ? (
                              <a
                                href={c.pdf}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-2 block break-all texto-small peso-medio text-primary hover:underline"
                              >
                                Abrir arquivo da faca
                              </a>
                            ) : (
                              <span className="mt-2 block texto-small text-muted-foreground">
                                Arquivo não cadastrado
                              </span>
                            )}

                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setEditando(c)}
                                className="rounded-md border border-border px-2.5 py-1.5 texto-small peso-medio text-foreground transition hover:bg-muted"
                              >
                                Editar
                              </button>
                              {c.pdf && (
                                <button
                                  type="button"
                                  onClick={() => copiarPlanta(c)}
                                  className="rounded-md border border-primary/40 px-2.5 py-1.5 texto-small peso-medio text-primary transition hover:bg-primary/5"
                                >
                                  Copiar Link da Planta Vetor
                                </button>
                              )}
                              {!c.verificacao_fisica && (
                                <button
                                  type="button"
                                  onClick={() => confirmarEstoque(c)}
                                  className="rounded-md bg-status-concluida px-2.5 py-1.5 texto-small peso-medio text-primary-foreground transition hover:brightness-110"
                                >
                                  Confirmar no Estoque
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPendingDelete(c)}
                                className="rounded-md border border-destructive/40 px-2.5 py-1.5 texto-small peso-medio text-destructive transition hover:bg-destructive/10"
                              >
                                Excluir
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </section>

        {/* Paginação */}
        {total > PAGE_SIZE && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-border px-3 py-1.5 texto-small peso-medio text-foreground transition hover:bg-muted disabled:opacity-40"
            >
              ← Anterior
            </button>
            <span className="texto-small text-muted-foreground">
              Página {page} de {totalPaginas}
            </span>
            <button
              type="button"
              disabled={page >= totalPaginas}
              onClick={() => setPage((p) => Math.min(totalPaginas, p + 1))}
              className="rounded-lg border border-border px-3 py-1.5 texto-small peso-medio text-foreground transition hover:bg-muted disabled:opacity-40"
            >
              Próxima →
            </button>
          </div>
        )}

        <ConfirmDelete
          open={!!pendingDelete}
          onOpenChange={(o) => !o && setPendingDelete(null)}
          title="Faca não encontrada no estoque"
          description={`Remover definitivamente "${pendingDelete?.produto ?? ""}" do acervo? Esta ação não poderá ser desfeita.`}
          confirmLabel="Sim, remover do acervo"
          onConfirm={async () => {
            if (pendingDelete) await removerFaca(pendingDelete);
            setPendingDelete(null);
          }}
        />

        {(criando || editando) && (
          <FacaFormModal
            faca={editando}
            onClose={() => {
              setCriando(false);
              setEditando(null);
            }}
            onSaved={() => {
              setCriando(false);
              setEditando(null);
              recarregarTudo();
            }}
          />
        )}

        {vinculando && (
          <VincularModal
            grupo={vinculando}
            onClose={() => setVinculando(null)}
            onDone={() => {
              setVinculando(null);
              setComponentes({});
              setRecarregar((n) => n + 1);
            }}
          />
        )}
        <FormaFinderChat />
      </div>
    </Pagina>
  );
}

function VincularModal({
  grupo,
  onClose,
  onDone,
}: {
  grupo: FacaGrupo;
  onClose: () => void;
  onDone: () => void;
}) {
  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState<FacaRow[]>([]);
  const [selecionadas, setSelecionadas] = useState<Record<string, string>>({});
  const [tipoBase, setTipoBase] = useState<string>("Base");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let ativo = true;
    const t = setTimeout(() => {
      buscarFacasSoltas(busca)
        .then((rows) => ativo && setResultados(rows.filter((r) => r.id !== grupo.mestraId)))
        .catch(() => ativo && setResultados([]));
    }, 300);
    return () => {
      ativo = false;
      clearTimeout(t);
    };
  }, [busca, grupo.mestraId]);

  const selecionadasCount = useMemo(() => Object.keys(selecionadas).length, [selecionadas]);

  const salvar = async () => {
    if (selecionadasCount === 0) {
      toast.error("Selecione ao menos uma faca para vincular.");
      return;
    }
    setSalvando(true);
    try {
      const mestraId = grupo.mestraId;
      await vincularConjunto(mestraId, [
        { id: grupo.mestraId, tipo: tipoBase },
        ...Object.entries(selecionadas).map(([id, tipo]) => ({ id, tipo })),
      ]);
      toast.success("Facas vinculadas ao conjunto.");
      onDone();
    } catch {
      toast.error("Falha ao vincular as facas.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4">
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-card p-5 shadow-lg">
        <h3 className="texto-body peso-medio text-foreground">Vincular a um Conjunto</h3>
        <p className="mt-1 break-words texto-small text-muted-foreground">
          Peça base: <strong>{grupo.produto}</strong>
        </p>

        <label className="mt-4 block">
          <span className="mb-1 block texto-small peso-titulo uppercase tracking-[0.1em] text-primary">
            Tipo desta peça
          </span>
          <select
            value={tipoBase}
            onChange={(e) => setTipoBase(e.target.value)}
            className="w-full rounded-md border border-border bg-card px-2.5 py-2 texto-body text-foreground"
          >
            {TIPOS_COMPONENTE.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>

        <label className="mt-4 block">
          <span className="mb-1 block texto-small peso-titulo uppercase tracking-[0.1em] text-primary">
            Buscar facas para vincular
          </span>
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Produto, cliente, nº ou referência"
            className="w-full rounded-md border border-border bg-card px-2.5 py-2 texto-body text-foreground"
          />
        </label>

        <div className="mt-3 space-y-2">
          {resultados.map((r) => {
            const sel = selecionadas[r.id];
            return (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-2.5"
              >
                <label className="flex flex-1 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!!sel}
                    onChange={(e) =>
                      setSelecionadas((prev) => {
                        const next = { ...prev };
                        if (e.target.checked) next[r.id] = "Tampa";
                        else delete next[r.id];
                        return next;
                      })
                    }
                  />
                  <span className="break-words texto-small text-foreground">
                    {r.produto}{" "}
                    <span className="text-muted-foreground">
                      · nº {r.numero ?? "—"} · {Number(r.l ?? 0)}×{Number(r.a ?? 0)}×
                      {Number(r.p ?? 0)}mm
                    </span>
                  </span>
                </label>
                {sel && (
                  <select
                    value={sel}
                    onChange={(e) =>
                      setSelecionadas((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    className="rounded-md border border-border bg-card px-2 py-1 texto-small"
                  >
                    {TIPOS_COMPONENTE.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            );
          })}
          {busca && resultados.length === 0 && (
            <p className="texto-small text-muted-foreground">Nenhuma faca encontrada.</p>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3 py-2 texto-small peso-medio text-muted-foreground hover:bg-muted"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={salvando}
            onClick={salvar}
            className="rounded-lg bg-primary px-4 py-2 texto-small peso-medio text-primary-foreground disabled:opacity-50"
          >
            {salvando ? "Vinculando…" : `Vincular ${selecionadasCount} faca(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}

function NumField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block texto-small peso-titulo uppercase tracking-[0.1em] text-primary">
        {label}
      </span>
      <div className="relative">
        <input
          type="number"
          min={0}
          value={value}
          placeholder="0"
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-md border border-border bg-card px-2.5 py-2 texto-body peso-medio text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 texto-small text-muted-foreground">
          mm
        </span>
      </div>
    </label>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 texto-small peso-medio transition ${
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-muted-foreground hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}
