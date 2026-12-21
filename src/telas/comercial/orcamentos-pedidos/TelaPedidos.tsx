import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { CloudUpload, Eye, LoaderCircle, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { brl } from "@/lib/s1/orcamento-calc";
import { generatePedidoPDF } from "@/lib/s1/pedido-pdf";
import { deletePedidoFn, saveRequestFn } from "@/lib/s1/requests.functions";
import { PEDIDO_STATUSES, type PackagingRequest, type PedidoStatus } from "@/lib/s1/requests";
import { cn } from "@/lib/utils";
import type { PropsTela } from "@/telas/registro";
import {
  corStatusPedido,
  formatarData,
  mensagemDe,
  statusDoPedido,
  temPedido,
  totalDoPedido,
  useSolicitacoes,
} from "./comum";
import { GeradorPedido } from "./GeradorPedido";
import { enviarPedidoMondayFn } from "./monday-pedidos.functions";

/**
 * Porte de S1 `/pedidos`: filtros por status com contagem, busca, status
 * alterável na linha, PDF, sincronização com o Monday, editar (gerador
 * unificado), excluir (com as O.P. do PCP) e "Novo pedido".
 */
type Filtro = PedidoStatus | "Todos";

export default function TelaPedidos({ modulo, secao }: PropsTela) {
  const qc = useQueryClient();
  const q = useSolicitacoes();
  const [filtro, setFiltro] = useState<Filtro>("Todos");
  const [ocupado, setOcupado] = useState<Record<string, string>>({});
  const [gerador, setGerador] = useState<{ inicial?: PackagingRequest } | null>(null);
  const [excluindo, setExcluindo] = useState<PackagingRequest | null>(null);

  const requests = useMemo(() => q.data ?? [], [q.data]);
  const pedidos = useMemo(() => requests.filter(temPedido), [requests]);
  const contagem = useMemo(() => {
    const c: Record<string, number> = { Todos: pedidos.length };
    for (const r of pedidos) {
      const s = statusDoPedido(r);
      c[s] = (c[s] ?? 0) + 1;
    }
    return c;
  }, [pedidos]);
  const visiveis = useMemo(
    () => (filtro === "Todos" ? pedidos : pedidos.filter((r) => statusDoPedido(r) === filtro)),
    [pedidos, filtro],
  );

  const marcar = (id: string, v?: string) =>
    setOcupado((b) => {
      const n = { ...b };
      if (v) n[id] = v;
      else delete n[id];
      return n;
    });
  const substituir = (next: PackagingRequest) =>
    qc.setQueryData<PackagingRequest[]>(["requests", "lista"], (l) =>
      (l ?? []).map((r) => (r.id === next.id ? next : r)),
    );

  async function mudarStatus(req: PackagingRequest, statusPedido: PedidoStatus) {
    const next = {
      ...req,
      pedido: { ...req.pedido!, statusPedido },
      updatedAt: new Date().toISOString(),
    };
    substituir(next);
    try {
      await saveRequestFn({ data: { request: next } });
      toast.success(`Status alterado para ${statusPedido}.`);
    } catch (e) {
      substituir(req);
      toast.error(mensagemDe(e, "Falha ao alterar o status."));
    }
  }

  async function imprimir(req: PackagingRequest) {
    marcar(req.id, "pdf");
    try {
      await generatePedidoPDF({ client: req.client, pedido: req.pedido!, items: req.items });
    } catch (e) {
      toast.error(mensagemDe(e, "Falha ao gerar o PDF."));
    } finally {
      marcar(req.id);
    }
  }

  async function sincronizar(req: PackagingRequest) {
    marcar(req.id, "monday");
    const tid = toast.loading("Sincronizando com o Monday…");
    try {
      const res = await enviarPedidoMondayFn({
        data: { request: req, mondayPedidoItemIds: req.mondayPedidoItemIds },
      });
      const next: PackagingRequest = {
        ...req,
        mondayPedidoItemIds: res.itemRefs,
        pedido: {
          ...req.pedido!,
          mondayBoardId: res.boardId,
          mondaySyncedAt: new Date().toISOString(),
        },
      };
      await saveRequestFn({ data: { request: next } });
      substituir(next);
      res.warnings.forEach((w) => toast.warning(w));
      toast.success("Sincronizado com o Monday.", { id: tid });
    } catch (e) {
      toast.dismiss(tid);
      toast.error(mensagemDe(e, "Falha ao sincronizar com o Monday."));
    } finally {
      marcar(req.id);
    }
  }

  async function excluir() {
    const req = excluindo;
    setExcluindo(null);
    if (!req) return;
    marcar(req.id, "excluir");
    try {
      await deletePedidoFn({ data: { id: req.id } });
      await qc.invalidateQueries({ queryKey: ["requests"] });
      toast.success(`Pedido ${req.pedido?.numeroPedido ?? ""} excluído.`);
    } catch (e) {
      toast.error(mensagemDe(e, "Falha ao excluir o pedido."));
    } finally {
      marcar(req.id);
    }
  }

  const colunas: Coluna<PackagingRequest>[] = [
    {
      chave: "numero",
      titulo: "Nº do pedido",
      busca: (r) => `${r.pedido?.numeroPedido} ${r.pedido?.poCliente ?? ""}`,
      valor: (r) => (
        <div className="flex flex-col">
          <Link
            to="/$modulo/$secao/$id"
            params={{ modulo: "comercial", secao: "pedidos", id: r.id }}
            className="texto-codigo peso-titulo text-foreground hover:underline"
          >
            {r.pedido?.numeroPedido}
          </Link>
          {r.pedido?.poCliente ? (
            <span className="texto-small text-muted-foreground">PO: {r.pedido.poCliente}</span>
          ) : null}
        </div>
      ),
    },
    {
      chave: "cliente",
      titulo: "Cliente",
      busca: (r) =>
        [
          r.client.name,
          r.client.nomeFantasia,
          r.client.codigoCliente,
          ...r.items.map((i) => i.codigoItem),
        ]
          .filter(Boolean)
          .join(" "),
      valor: (r) => (
        <div className="flex flex-col">
          <span>
            {r.client.codigoCliente ? (
              <span className="mr-1.5 texto-codigo text-primary">[{r.client.codigoCliente}]</span>
            ) : null}
            {r.client.nomeFantasia || r.client.name || "—"}
          </span>
          <span className="texto-small text-muted-foreground">{r.client.name}</span>
        </div>
      ),
    },
    {
      chave: "entrada",
      titulo: "Data de entrada",
      valor: (r) => formatarData(r.pedido?.dataEntrada || r.createdAt),
    },
    {
      chave: "entrega",
      titulo: "Previsão de entrega",
      valor: (r) => formatarData(r.pedido?.previsaoEntrega),
    },
    { chave: "total", titulo: "Total com IPI", numero: true, valor: (r) => brl(totalDoPedido(r)) },
    {
      chave: "status",
      titulo: "Status",
      valor: (r) => {
        const st = statusDoPedido(r);
        return (
          <select
            aria-label={`Status do pedido ${r.pedido?.numeroPedido}`}
            value={st}
            onChange={(e) => mudarStatus(r, e.target.value as PedidoStatus)}
            className={cn(
              "h-7 cursor-pointer rounded-sm border-0 px-2 texto-rotulo",
              corStatusPedido(st),
            )}
          >
            {PEDIDO_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        );
      },
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (r) => {
        const b = ocupado[r.id];
        const sincronizadoEm = r.pedido?.mondaySyncedAt;
        return (
          <div className="flex justify-end gap-1">
            <Button asChild variant="ghost" size="icon" title="Visualizar">
              <Link
                to="/$modulo/$secao/$id"
                params={{ modulo: "comercial", secao: "pedidos", id: r.id }}
                aria-label="Visualizar"
              >
                <Eye aria-hidden />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="PDF do pedido"
              aria-label="PDF do pedido"
              disabled={!!b}
              onClick={() => imprimir(r)}
            >
              {b === "pdf" ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <Printer aria-hidden />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title={
                sincronizadoEm
                  ? `Sincronizar com o Monday (último: ${new Date(sincronizadoEm).toLocaleString("pt-BR")})`
                  : "Sincronizar com o Monday"
              }
              aria-label="Sincronizar com o Monday"
              disabled={!!b}
              onClick={() => sincronizar(r)}
            >
              {b === "monday" ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <CloudUpload aria-hidden className={sincronizadoEm ? "text-primary" : undefined} />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Editar"
              aria-label="Editar"
              disabled={!!b}
              onClick={() => setGerador({ inicial: r })}
            >
              <Pencil aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Excluir"
              aria-label="Excluir"
              disabled={!!b}
              onClick={() => setExcluindo(r)}
              className="text-destructive"
            >
              {b === "excluir" ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <Trash2 aria-hidden />
              )}
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao="Gestão dos pedidos de produção, PDF oficial e sincronização com o Monday."
      acoes={
        <Button variant="destaque" onClick={() => setGerador({})}>
          <Plus aria-hidden />
          Novo pedido
        </Button>
      }
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por status">
        {(["Todos", ...PEDIDO_STATUSES] as const).map((s) => {
          const ativo = filtro === s;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={ativo}
              onClick={() => setFiltro(s)}
              className={cn(
                "inline-flex min-h-8 items-center gap-2 rounded-full border px-3 texto-small fluido",
                ativo
                  ? "border-primary bg-secondary text-secondary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {s}
              <span className="rounded-full bg-muted px-1.5 num text-foreground">
                {contagem[s] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      <DataTable
        colunas={colunas}
        linhas={visiveis}
        chaveLinha={(r) => r.id}
        carregando={q.isLoading}
        erro={q.isError ? mensagemDe(q.error, "Falha ao carregar os pedidos.") : null}
        vazio="Nenhum pedido encontrado"
        placeholderBusca="Buscar por nº do pedido, cliente ou código do item"
        unidade="pedido(s)"
      />

      <DialogoConfirmar
        aberto={!!excluindo}
        aoFechar={() => setExcluindo(null)}
        titulo="Excluir pedido"
        texto={`Excluir o pedido ${excluindo?.pedido?.numeroPedido ?? ""}? As Ordens de Produção, subelementos e anexos do PCP ligados a ele também serão removidos. Pedidos vindos de uma S.O.D. só perdem os dados do pedido. Esta ação não pode ser desfeita.`}
        rotulo="Sim, excluir"
        aoConfirmar={excluir}
      />

      {gerador ? (
        <GeradorPedido
          inicial={gerador.inicial}
          requests={requests}
          aoFechar={() => setGerador(null)}
          aoSalvar={async () => {
            setGerador(null);
            await qc.invalidateQueries({ queryKey: ["requests"] });
          }}
        />
      ) : null}
    </Pagina>
  );
}
