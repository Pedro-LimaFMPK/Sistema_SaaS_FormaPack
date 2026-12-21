import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calculator,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCheck,
  Copy,
  Download,
  Eye,
  EyeOff,
  GripVertical,
  Link2,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  UserRound,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ds/Card";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { Selo } from "@/components/ds/Selo";
import { CarregandoConteudo } from "@/components/layout/CarregandoConteudo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { SelectNativo } from "@/components/ui/select-nativo";
import { clientDisplayName, clientFiscalLine } from "@/lib/s1/client-mapping";
import { linkRequestClientFn } from "@/lib/s1/clients.functions";
import {
  APPROVAL_LABELS,
  APPROVAL_STATUSES,
  approvalPatch,
  approvalStatusOf,
  isLiberadoF8,
  releasePatch,
  type ApprovalStatus,
} from "@/lib/s1/item-approval";
import { atualizarStatusMondayFn } from "@/lib/s1/monday-sod.functions";
import { PACKAGING_OWNERS, ownerPatch, ownerValue } from "@/lib/s1/packaging-owners";
import { CATEGORIES, MODELS, finishingLabel, type RuleNotice } from "@/lib/s1/pricing";
import {
  STATUSES,
  canConfirmarPedido,
  type ClientData,
  type PackagingRequest,
  type RequestItem,
  type RequestStatus,
} from "@/lib/s1/requests";
import {
  deleteRequestFn,
  getRequestFn,
  insertRequestItemAfterFn,
  patchRequestItemFn,
  removeRequestItemFn,
  reorderRequestItemsFn,
  saveRequestFn,
  updateRequestStatusFn,
} from "@/lib/s1/requests.functions";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { PropsDetalhe } from "@/telas/registro";
import { AcoesSod } from "./AcoesSod";
import { abrirArquivo, baixarArquivo } from "./arquivos";
import { ClientForm } from "./ClientForm";
import { ItemEngineering } from "./ItemEngineering";
import { ItemForm } from "./ItemForm";
import { ModelIcon } from "./ModelIcon";
import {
  duplicarItem,
  editavel,
  itemEmBranco,
  moverItem,
  patchDoItem,
  validarItem,
} from "./regras";
import { COR_APROVACAO, StatusFicha, StatusSod } from "./StatusSod";

/** Porte de S1 /solicitacao/$id ("Edição de SOD"). */
export default function TelaDetalheSod({ modulo, id }: PropsDetalhe) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [req, setReq] = useState<PackagingRequest | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [editing, setEditing] = useState<RequestItem | null>(null);
  const [removendoItem, setRemovendoItem] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [salvandoDono, setSalvandoDono] = useState<string[]>([]);
  const [liberacaoAberta, setLiberacaoAberta] = useState(false);
  const [liberados, setLiberados] = useState<Record<string, boolean>>({});
  const [liberando, setLiberando] = useState(false);
  const [expandidos, setExpandidos] = useState<Record<string, boolean>>({});
  const [vinculando, setVinculando] = useState(false);

  const buscar = useServerFn(getRequestFn);
  const vincularCliente = useServerFn(linkRequestClientFn);
  const salvar = useServerFn(saveRequestFn);
  const excluir = useServerFn(deleteRequestFn);
  const mudarStatus = useServerFn(updateRequestStatusFn);
  const statusMonday = useServerFn(atualizarStatusMondayFn);
  const patchItemFn = useServerFn(patchRequestItemFn);
  const removerItemFn = useServerFn(removeRequestItemFn);
  const inserirItemFn = useServerFn(insertRequestItemAfterFn);
  const reordenarFn = useServerFn(reorderRequestItemsFn);

  const recarregar = useCallback(
    () => buscar({ data: { id } }).then((r) => setReq(r ?? null)),
    [buscar, id],
  );

  useEffect(() => {
    setCarregando(true);
    recarregar()
      .catch(() => setReq(null))
      .finally(() => setCarregando(false));
  }, [recarregar]);

  // Tempo real: quando outro usuário salva esta S.O.D., recarrega.
  useEffect(() => {
    const refresh = () => void recarregar().catch(() => undefined);
    let canal: ReturnType<ReturnType<typeof supabase>["channel"]> | null = null;
    try {
      canal = supabase()
        .channel(`sod-${id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "requests", filter: `id=eq.${id}` },
          refresh,
        )
        .subscribe();
    } catch {
      canal = null; // modo prévia, sem banco
    }
    const aoFocar = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", aoFocar);
    document.addEventListener("visibilitychange", aoFocar);
    return () => {
      if (canal) void supabase().removeChannel(canal);
      window.removeEventListener("focus", aoFocar);
      document.removeEventListener("visibilitychange", aoFocar);
    };
  }, [id, recarregar]);

  // Dados do cliente: grava 600 ms depois da última alteração (o S1 gravava a cada tecla).
  const timerCliente = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timerCliente.current) clearTimeout(timerCliente.current);
    },
    [],
  );

  const avisos = (n: RuleNotice[]) =>
    n.forEach((x) => (x.kind === "auto" ? toast.info(x.message) : toast.warning(x.message)));

  if (carregando) return <CarregandoConteudo />;

  if (!req) {
    return (
      <Pagina
        modulo={modulo}
        sobretitulo={modulo.nome}
        titulo="Solicitação não encontrada"
        descricao="Pode ter sido removida."
      >
        <Button asChild variant="outline" className="w-fit">
          <Link to="/$modulo/$secao" params={{ modulo: "comercial", secao: "sod" }}>
            <ArrowLeft aria-hidden />
            Voltar ao histórico
          </Link>
        </Button>
      </Pagina>
    );
  }

  const r = req;
  const podeEditar = editavel(r.status);

  async function gravar(next: PackagingRequest) {
    try {
      await salvar({ data: { request: next } });
      void qc.invalidateQueries({ queryKey: ["sod"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar");
    }
  }

  function mudarCliente(client: ClientData) {
    const next = { ...r, client };
    setReq(next);
    if (timerCliente.current) clearTimeout(timerCliente.current);
    timerCliente.current = setTimeout(() => void gravar(next), 600);
  }

  async function trocarStatus(status: RequestStatus, semLiberacao = false) {
    if (status === "Finalizado" && !semLiberacao && r.items.length > 0) {
      setLiberados(Object.fromEntries(r.items.map((it) => [it.itemId, isLiberadoF8(it)])));
      setLiberacaoAberta(true);
      return;
    }
    try {
      await mudarStatus({ data: { id: r.id, status } });
      setReq((c) => (c ? { ...c, status } : c));
      void qc.invalidateQueries({ queryKey: ["sod"] });
      toast.success(`Status atualizado: ${status}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao atualizar status");
    }
  }

  /** Envia só os campos alterados da embalagem (merge atômico no banco). */
  async function patchItem(next: RequestItem): Promise<RequestItem[]> {
    const anterior = r.items.find((x) => x.itemId === next.itemId);
    const patch = patchDoItem(anterior, next);
    if (!Object.keys(patch).length) return r.items;
    setReq((c) =>
      c
        ? {
            ...c,
            items: c.items.some((x) => x.itemId === next.itemId)
              ? c.items.map((x) => (x.itemId === next.itemId ? next : x))
              : [...c.items, next],
          }
        : c,
    );
    try {
      const items = await patchItemFn({ data: { requestId: r.id, itemId: next.itemId, patch } });
      setReq((c) => (c ? { ...c, items } : c));
      return items;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar");
      throw e;
    }
  }

  async function definirAprovacao(itemId: string, status: ApprovalStatus) {
    const patch = approvalPatch(status);
    setReq((c) =>
      c
        ? { ...c, items: c.items.map((it) => (it.itemId === itemId ? { ...it, ...patch } : it)) }
        : c,
    );
    try {
      await patchItemFn({ data: { requestId: r.id, itemId, patch } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar a aprovação.");
      void recarregar().catch(() => undefined);
    }
  }

  async function confirmarLiberacao() {
    setLiberando(true);
    try {
      for (const it of r.items) {
        await patchItemFn({
          data: { requestId: r.id, itemId: it.itemId, patch: releasePatch(!!liberados[it.itemId]) },
        });
      }
      await mudarStatus({ data: { id: r.id, status: "Finalizado" } });
      await recarregar();
      setLiberacaoAberta(false);
      void qc.invalidateQueries({ queryKey: ["sod"] });
      toast.success("S.O.D. finalizada. Itens aprovados liberados para a F8.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao liberar itens.");
    } finally {
      setLiberando(false);
    }
  }

  async function definirDono(itemId: string, valor: string) {
    const patch = ownerPatch(valor);
    const anterior = r.items.find((it) => it.itemId === itemId)?.responsavel ?? null;
    setSalvandoDono((c) => [...c, itemId]);
    setReq((c) =>
      c
        ? { ...c, items: c.items.map((it) => (it.itemId === itemId ? { ...it, ...patch } : it)) }
        : c,
    );
    try {
      await patchItemFn({ data: { requestId: r.id, itemId, patch } });
      await recarregar();
    } catch (e) {
      setReq((c) =>
        c
          ? {
              ...c,
              items: c.items.map((it) =>
                it.itemId === itemId ? { ...it, responsavel: anterior } : it,
              ),
            }
          : c,
      );
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar o responsável.");
    } finally {
      setSalvandoDono((c) => c.filter((x) => x !== itemId));
    }
  }

  async function removerItem(itemId: string) {
    try {
      const items = await removerItemFn({ data: { requestId: r.id, itemId } });
      setReq((c) => (c ? { ...c, items } : c));
      toast.success("Embalagem removida.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao remover");
    }
  }

  async function duplicar(itemId: string) {
    const original = r.items.find((x) => x.itemId === itemId);
    if (!original) return;
    try {
      const items = await inserirItemFn({
        data: {
          requestId: r.id,
          afterItemId: itemId,
          item: duplicarItem(original) as unknown as Record<string, unknown>,
        },
      });
      setReq((c) => (c ? { ...c, items } : c));
      toast.success("Embalagem duplicada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao duplicar");
    }
  }

  async function mover(de: string, para: string) {
    const items = moverItem(r.items, de, para);
    if (items === r.items) return;
    setReq((c) => (c ? { ...c, items } : c));
    try {
      const salvos = await reordenarFn({
        data: { requestId: r.id, order: items.map((x) => x.itemId) },
      });
      setReq((c) => (c ? { ...c, items: salvos } : c));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao reordenar");
    }
  }

  function salvarEdicao() {
    if (!editing) return;
    const erro = validarItem(editing);
    if (erro) return void toast.error(erro);
    void patchItem(editing).catch(() => undefined);
    setEditing(null);
    toast.success("Embalagem salva.");
  }

  async function concluirFicha(next: RequestItem) {
    const items = await patchItem(next);
    const todas = items.length > 0 && items.every((x) => x.engineering?.concluida);
    if (todas && r.status !== "Em Orçamento") {
      await mudarStatus({ data: { id: r.id, status: "Em Orçamento" } });
      setReq((c) => (c ? { ...c, status: "Em Orçamento" } : c));
      void qc.invalidateQueries({ queryKey: ["sod"] });
    }
    toast.success(
      todas
        ? "Ficha concluída — solicitação movida para Em Orçamento."
        : "Ficha técnica deste item concluída.",
    );
    if (todas && r.mondayItemId) {
      try {
        const m = await statusMonday({
          data: { itemId: r.mondayItemId, status: "Ficha Concluída" },
        });
        if (!m.configurado && m.mensagem) toast.warning(m.mensagem);
      } catch (e) {
        toast.warning(`Monday: ${e instanceof Error ? e.message : "erro ao atualizar"}`);
      }
    }
  }

  async function confirmarExclusao() {
    setExcluindo(false);
    try {
      await excluir({ data: { id: r.id } });
      void qc.invalidateQueries({ queryKey: ["sod"] });
      toast.success("Solicitação removida.");
      void navigate({ to: "/$modulo/$secao", params: { modulo: "comercial", secao: "sod" } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao remover");
    }
  }

  async function vincular() {
    setVinculando(true);
    try {
      const client = await vincularCliente({ data: { client: r.client } });
      const next = { ...r, client };
      await gravar(next);
      setReq(next);
      toast.success(`Cliente vinculado ao cadastro ${client.codigoCliente ?? ""}.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao vincular o cliente.");
    } finally {
      setVinculando(false);
    }
  }

  const todosAbertos = r.items.length > 0 && r.items.every((it) => expandidos[it.itemId]);
  const fiscal = clientFiscalLine(r.client);

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={`${modulo.nome} · ${r.id}`}
      titulo={clientDisplayName(r.client, "Solicitação")}
      descricao={[
        fiscal,
        `Criada em ${new Date(r.createdAt).toLocaleString("pt-BR")}${r.updatedAt !== r.createdAt ? ` · Atualizada em ${new Date(r.updatedAt).toLocaleString("pt-BR")}` : ""}`,
      ]
        .filter(Boolean)
        .join(" · ")}
      acoes={
        <Button asChild variant="ghost">
          <Link to="/$modulo/$secao" params={{ modulo: "comercial", secao: "sod" }}>
            <ArrowLeft aria-hidden />
            Histórico
          </Link>
        </Button>
      }
    >
      <Card className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="texto-rotulo text-muted-foreground">Status</span>
          <StatusSod status={r.status} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AcoesSod
            req={r}
            onSent={(n) =>
              setReq((c) =>
                c
                  ? { ...c, mondayItemId: n.mondayItemId, mondaySubitemIds: n.mondaySubitemIds }
                  : c,
              )
            }
          />
          {canConfirmarPedido(r.status) ? (
            <Button asChild variant="destaque">
              <a href={`/comercial/pedidos/${encodeURIComponent(r.id)}`}>
                <ClipboardCheck aria-hidden />
                Confirmar pedido
              </a>
            </Button>
          ) : null}
          <SelectNativo
            aria-label="Status da solicitação"
            className="w-48"
            value={r.status}
            onChange={(e) => void trocarStatus(e.target.value as RequestStatus)}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </SelectNativo>
          <Button variant="outline" className="text-destructive" onClick={() => setExcluindo(true)}>
            <Trash2 aria-hidden />
            Excluir
          </Button>
        </div>
      </Card>

      <Card className="gap-4">
        <h2 className="texto-h3">Dados gerais</h2>
        {r.client.name?.trim() && !r.client.clienteId ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-status-setup-bg px-4 py-3 text-status-setup-fg">
            <p className="flex items-center gap-2 peso-medio">
              <Zap aria-hidden className="size-icone-sm" />
              Cliente não cadastrado na base central. Clique para cadastrar e vincular.
            </p>
            <Button size="sm" disabled={vinculando} onClick={() => void vincular()}>
              {vinculando ? (
                <Loader2 aria-hidden className="animate-spin" />
              ) : (
                <Link2 aria-hidden />
              )}
              {vinculando ? "Vinculando..." : "Cadastrar e vincular cliente"}
            </Button>
          </div>
        ) : null}
        <ClientForm value={r.client} disabled={!podeEditar} onChange={mudarCliente} />
        {!podeEditar ? (
          <p className="texto-small text-muted-foreground">
            Edição bloqueada — a solicitação já saiu da fila de análise.
          </p>
        ) : null}
      </Card>

      <Card className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="texto-h3">Embalagens ({r.items.length})</h2>
          {r.items.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setExpandidos(Object.fromEntries(r.items.map((it) => [it.itemId, !todosAbertos])))
              }
            >
              {todosAbertos ? <ChevronsDownUp aria-hidden /> : <ChevronsUpDown aria-hidden />}
              {todosAbertos ? "Recolher todos" : "Expandir todos"}
            </Button>
          ) : null}
        </div>

        {!editing ? (
          <div className="flex flex-col gap-3">
            {r.items.map((it, idx) => (
              <CartaoItem
                key={it.itemId}
                requestId={r.id}
                item={it}
                indice={idx}
                aberto={!!expandidos[it.itemId]}
                alternar={() => setExpandidos((p) => ({ ...p, [it.itemId]: !p[it.itemId] }))}
                podeEditar={podeEditar}
                salvandoDono={salvandoDono.includes(it.itemId)}
                aoDefinirDono={(v) => void definirDono(it.itemId, v)}
                aoDefinirAprovacao={(s) => void definirAprovacao(it.itemId, s)}
                aoEditar={() => setEditing({ ...it })}
                aoRemover={() => setRemovendoItem(it.itemId)}
                aoDuplicar={() => void duplicar(it.itemId)}
                arrastando={arrastando === it.itemId}
                aoIniciarArraste={() => setArrastando(it.itemId)}
                aoTerminarArraste={() => setArrastando(null)}
                aoSoltar={() => {
                  if (arrastando) void mover(arrastando, it.itemId);
                  setArrastando(null);
                }}
                aoMudar={async (next) => {
                  await patchItem(next);
                }}
                aoConcluir={concluirFicha}
              />
            ))}
            {podeEditar ? (
              <Button
                variant="outline"
                className="w-full border-dashed"
                onClick={() => setEditing(itemEmBranco())}
              >
                <Plus aria-hidden />
                Adicionar embalagem
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-md border border-primary bg-muted p-5">
            <div className="flex items-center justify-between">
              <h3 className="texto-h3">
                {r.items.some((x) => x.itemId === editing.itemId)
                  ? "Editar embalagem"
                  : "Nova embalagem"}
              </h3>
              <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                <X aria-hidden />
                Fechar
              </Button>
            </div>
            <div className="rounded-md border border-border bg-card p-5">
              <ItemForm
                config={editing}
                itemId={editing.itemId}
                onChange={(c) => setEditing((e) => (e ? { ...e, ...c } : e))}
                onNotices={avisos}
                showInternalFields
                mode={r.items.some((x) => x.itemId === editing.itemId) ? "edit" : "new"}
                onCancel={() => setEditing(null)}
                onSave={salvarEdicao}
              />
            </div>
          </div>
        )}
      </Card>

      <DialogoConfirmar
        aberto={excluindo}
        aoFechar={() => setExcluindo(false)}
        titulo="Excluir solicitação"
        texto="Tem certeza que deseja remover esta solicitação? Esta ação não poderá ser desfeita."
        rotulo="Excluir"
        aoConfirmar={() => void confirmarExclusao()}
      />
      <DialogoConfirmar
        aberto={removendoItem !== null}
        aoFechar={() => setRemovendoItem(null)}
        titulo="Remover embalagem"
        texto="Tem certeza que deseja remover esta embalagem? Esta ação não poderá ser desfeita."
        rotulo="Remover"
        aoConfirmar={() => {
          const itemId = removendoItem;
          setRemovendoItem(null);
          if (itemId) void removerItem(itemId);
        }}
      />
      <Dialog open={liberacaoAberta} onOpenChange={(o) => !liberando && setLiberacaoAberta(o)}>
        <DialogContent className="flex w-[min(92vw,30rem)] flex-col gap-4 p-6">
          <DialogTitle className="texto-h3">Itens aprovados para produção (F8)</DialogTitle>
          <DialogDescription className="texto-small text-muted-foreground">
            Desmarque os itens que foram apenas testes ou não aprovados pelo cliente. Eles ficam no
            histórico e não geram F8.
          </DialogDescription>
          <div className="flex max-h-80 flex-col gap-2 overflow-y-auto">
            {r.items.map((it, i) => (
              <label
                key={it.itemId}
                className="flex cursor-pointer items-center gap-3 rounded-md border border-border p-2"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={!!liberados[it.itemId]}
                  onChange={(e) => setLiberados((c) => ({ ...c, [it.itemId]: e.target.checked }))}
                />
                <span>
                  #{i + 1} {it.nomeProduto || "Embalagem"}
                </span>
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setLiberacaoAberta(false)}
              disabled={liberando}
            >
              Cancelar
            </Button>
            <Button onClick={() => void confirmarLiberacao()} disabled={liberando}>
              {liberando ? "Salvando..." : "Confirmar e finalizar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Pagina>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="texto-small text-muted-foreground">{rotulo}</dt>
      <dd className="break-words peso-medio">{children}</dd>
    </div>
  );
}

function CartaoItem({
  requestId,
  item,
  indice,
  aberto,
  alternar,
  podeEditar,
  salvandoDono,
  aoDefinirDono,
  aoDefinirAprovacao,
  aoEditar,
  aoRemover,
  aoDuplicar,
  arrastando,
  aoIniciarArraste,
  aoTerminarArraste,
  aoSoltar,
  aoMudar,
  aoConcluir,
}: {
  requestId: string;
  item: RequestItem;
  indice: number;
  aberto: boolean;
  alternar: () => void;
  podeEditar: boolean;
  salvandoDono: boolean;
  aoDefinirDono: (v: string) => void;
  aoDefinirAprovacao: (s: ApprovalStatus) => void;
  aoEditar: () => void;
  aoRemover: () => void;
  aoDuplicar: () => void;
  arrastando: boolean;
  aoIniciarArraste: () => void;
  aoTerminarArraste: () => void;
  aoSoltar: () => void;
  aoMudar: (next: RequestItem) => Promise<void>;
  aoConcluir: (next: RequestItem) => Promise<void>;
}) {
  const model = MODELS.find((m) => m.id === item.modelId);
  const cat = CATEGORIES.find((c) => c.id === model?.category);
  const acabamentos = item.finishings.map((id) => finishingLabel(id)).filter(Boolean);
  const nome = item.nomeProduto?.trim();
  const aprovacao = approvalStatusOf(item);
  const n = indice + 1;

  return (
    <div
      onDragOver={(e) => podeEditar && e.preventDefault()}
      onDrop={(e) => {
        if (!podeEditar) return;
        e.preventDefault();
        aoSoltar();
      }}
      className={cn(
        "flex flex-col gap-3 rounded-md border bg-card p-3 fluido",
        arrastando ? "border-primary opacity-60" : "border-border",
        aprovacao === "reprovado" && "opacity-75",
      )}
    >
      <div className="flex flex-wrap items-center gap-4">
        {podeEditar ? (
          <span
            draggable
            onDragStart={aoIniciarArraste}
            onDragEnd={aoTerminarArraste}
            title="Arraste para reordenar"
            className="shrink-0 cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing"
          >
            <GripVertical aria-hidden className="size-icone-md" />
            <span className="sr-only">Arraste para reordenar</span>
          </span>
        ) : null}
        <span className="grid size-14 shrink-0 place-items-center rounded-md bg-muted">
          {model ? <ModelIcon id={model.id} className="size-9 text-muted-foreground" /> : null}
        </span>
        <button
          type="button"
          className="min-w-0 flex-1 basis-48 text-left"
          onClick={alternar}
          aria-expanded={aberto}
        >
          <span className="flex flex-wrap items-center gap-2">
            <span className="texto-small text-muted-foreground num">#{n}</span>
            {cat ? <span className="texto-rotulo text-primary">{cat.label}</span> : null}
            <span className="truncate peso-titulo">{nome || model?.name || "Embalagem"}</span>
            <StatusFicha concluida={!!item.engineering?.concluida} iniciada={!!item.engineering} />
            {item.necessitaMockup ? <Selo tom="laranja">Requer mockup em branco</Selo> : null}
          </span>
          <span className="block truncate texto-small text-muted-foreground">
            {model?.name ?? "—"} · {item.length}×{item.width}×{item.height} mm ·{" "}
            {item.material || "—"} · {item.quantity || "—"} un · {item.cores || "cores n/d"}
          </span>
          {acabamentos.length > 0 ? (
            <span className="block truncate texto-small text-muted-foreground">
              {acabamentos.length} acabamento(s): {acabamentos.slice(0, 3).join(", ")}
              {acabamentos.length > 3 ? ` +${acabamentos.length - 3}` : ""}
            </span>
          ) : null}
          {item.attachments?.length ? (
            <span className="flex items-center gap-1 truncate texto-small text-primary">
              <Paperclip aria-hidden className="size-icone-sm shrink-0" />
              {item.attachments.length} arquivo(s):{" "}
              {item.attachments
                .slice(0, 2)
                .map((a) => a.name)
                .join(", ")}
              {item.attachments.length > 2 ? ` +${item.attachments.length - 2}` : ""}
            </span>
          ) : null}
        </button>
        <div className="flex flex-wrap items-center gap-1">
          <SelectNativo
            aria-label={`Aprovação da embalagem ${n}`}
            className={cn("w-48 peso-medio", COR_APROVACAO[aprovacao])}
            value={aprovacao}
            onChange={(e) => aoDefinirAprovacao(e.target.value as ApprovalStatus)}
          >
            {APPROVAL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {APPROVAL_LABELS[s]}
              </option>
            ))}
          </SelectNativo>
          <span className="flex items-center gap-1">
            {salvandoDono ? (
              <Loader2 aria-hidden className="size-icone-sm animate-spin" />
            ) : (
              <UserRound aria-hidden className="size-icone-sm text-muted-foreground" />
            )}
            <SelectNativo
              aria-label={`Responsável da embalagem ${n}`}
              aria-busy={salvandoDono}
              disabled={salvandoDono}
              className="w-36"
              value={ownerValue(item.responsavel)}
              onChange={(e) => aoDefinirDono(e.target.value)}
            >
              {PACKAGING_OWNERS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </SelectNativo>
          </span>
          <Button variant="outline" size="sm" onClick={alternar} title="Ver detalhes do comercial">
            {aberto ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            {aberto ? "Ocultar" : "Ver detalhes"}
          </Button>
          {item.engineering?.concluida ? (
            <Button asChild variant="secondary" size="sm">
              <a
                href={`/comercial/orcamentos/${encodeURIComponent(requestId)}?item=${encodeURIComponent(item.itemId)}`}
              >
                <Calculator aria-hidden />
                Gerar orçamento
              </a>
            </Button>
          ) : null}
          {podeEditar ? (
            <>
              <Button variant="outline" size="sm" onClick={aoEditar}>
                <Pencil aria-hidden />
                Editar
              </Button>
              <Button variant="outline" size="sm" onClick={aoDuplicar} title="Duplicar embalagem">
                <Copy aria-hidden />
                Duplicar
              </Button>
              <Button variant="ghost" size="sm" className="text-destructive" onClick={aoRemover}>
                <Trash2 aria-hidden />
                Remover
              </Button>
            </>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            onClick={alternar}
            aria-expanded={aberto}
            aria-label={aberto ? `Recolher embalagem ${n}` : `Expandir embalagem ${n}`}
          >
            <ChevronDown aria-hidden className={cn("fluido", aberto && "rotate-180")} />
          </Button>
        </div>
      </div>

      {aberto ? (
        <>
          <div className="flex flex-col gap-3 rounded-md border border-border bg-muted p-4">
            <h5 className="texto-rotulo text-primary">Detalhes do comercial</h5>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
              {nome ? <Dado rotulo="Nome do produto">{nome}</Dado> : null}
              <Dado rotulo="Modelo">{model?.name ?? "—"}</Dado>
              <Dado rotulo="Categoria">{cat?.label ?? "—"}</Dado>
              <Dado rotulo="Dimensões (C×L×A)">
                {item.length}×{item.width}×{item.height} mm
              </Dado>
              <Dado rotulo="Quantidade">{item.quantity || "—"}</Dado>
              <Dado rotulo="Substrato">
                {item.material || "—"}
                {item.papelEspecialDetalhe ? ` — ${item.papelEspecialDetalhe}` : ""}
              </Dado>
              <Dado rotulo="Mockup">
                {item.necessitaMockup ? "Requer mockup em branco" : "Não necessário"}
              </Dado>
              <Dado rotulo="Cores">{item.cores || "—"}</Dado>
              {item.acoplamento ? (
                <Dado rotulo="Acoplamento">Paraná {item.acoplamento}</Dado>
              ) : null}
              {item.hotstampingCor ? (
                <Dado rotulo="Cor hotstamping">{item.hotstampingCor}</Dado>
              ) : null}
              {item.hotRelevoFormato ? (
                <Dado rotulo="Formato do clichê">{item.hotRelevoFormato}</Dado>
              ) : null}
              {item.cordaoOutrosDetalhe ? (
                <Dado rotulo="Cordão (outros)">{item.cordaoOutrosDetalhe}</Dado>
              ) : null}
            </dl>
            {acabamentos.length > 0 ? (
              <div>
                <p className="texto-small text-muted-foreground">Acabamentos</p>
                <p className="break-words peso-medio">{acabamentos.join(" • ")}</p>
              </div>
            ) : null}
            {item.observations ? (
              <div>
                <p className="texto-small text-muted-foreground">Observações do comercial</p>
                <p className="whitespace-pre-wrap italic">{item.observations}</p>
              </div>
            ) : null}
            {item.attachments?.length ? (
              <div className="flex flex-col gap-1">
                <p className="texto-small text-muted-foreground">Arquivos anexados</p>
                <ul className="flex flex-col gap-1">
                  {item.attachments.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-2 rounded-sm border border-border bg-card px-2 py-1"
                    >
                      <button
                        type="button"
                        onClick={() => void abrirArquivo(a.path || a.url)}
                        className="flex min-w-0 items-center gap-1 truncate text-left hover:text-primary"
                      >
                        <Paperclip aria-hidden className="size-icone-sm shrink-0" />
                        {a.name}
                      </button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Download rápido"
                        aria-label={`Baixar ${a.name}`}
                        onClick={() => void baixarArquivo(a)}
                      >
                        <Download aria-hidden />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <ItemEngineering
            requestId={requestId}
            item={item}
            onChange={aoMudar}
            onConclude={aoConcluir}
          />
        </>
      ) : null}
    </div>
  );
}
