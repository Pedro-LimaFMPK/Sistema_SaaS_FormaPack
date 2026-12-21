import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { listRequestsFn } from "@/lib/s1/requests.functions";
import type { PackagingRequest, PedidoStatus } from "@/lib/s1/requests";
import { pedidoTotals } from "@/lib/s1/pedido-pdf";
import { cn } from "@/lib/utils";
import { listarOrcamentosFn } from "./orcamentos.functions";

/** Lista completa das S.O.D./pedidos (mesma leitura do S1: listRequestsFn). */
export function useSolicitacoes() {
  return useQuery({
    queryKey: ["requests", "lista"],
    queryFn: () => listRequestsFn(),
    staleTime: 30_000,
  });
}

export function useOrcamentosSalvos() {
  return useQuery({
    queryKey: ["orcamentos", "lista"],
    queryFn: () => listarOrcamentosFn(),
    staleTime: 30_000,
  });
}

export function mensagemDe(e: unknown, padrao: string) {
  return e instanceof Error && e.message ? e.message : padrao;
}

export function formatarData(valor?: string | null) {
  if (!valor) return "—";
  const [ano, mes, dia] = valor.slice(0, 10).split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : "—";
}

export const nomeCliente = (r: Pick<PackagingRequest, "client">) =>
  r.client?.nomeFantasia || r.client?.name || "—";

/** Status do pedido (S1: pedidoStatus). */
export function statusDoPedido(req: PackagingRequest): PedidoStatus {
  return req.pedido?.statusPedido ?? (req.status === "Cancelado" ? "Cancelado" : "Aguardando PCP");
}

/** Total com IPI do pedido (S1: pedidoTotal). */
export function totalDoPedido(req: PackagingRequest) {
  return req.pedido?.valorTotalPedido ?? pedidoTotals(req.items).total;
}

export const temPedido = (r: PackagingRequest) => Boolean(r.pedido?.numeroPedido?.trim());

const COR_PEDIDO: Record<PedidoStatus, string> = {
  "Aguardando PCP": "bg-status-aguardando-bg text-status-aguardando-fg",
  "Em Produção": "bg-status-producao-bg text-status-producao-fg",
  "Faturado / Entregue": "bg-status-concluida-bg text-status-concluida-fg",
  Cancelado: "bg-status-parada-bg text-status-parada-fg",
};

/** Classe de cor do status do pedido (sempre usada junto da palavra). */
export const corStatusPedido = (s: PedidoStatus) => COR_PEDIDO[s];

export function SeloStatusPedido({ status }: { status: PedidoStatus }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-sm px-2 texto-rotulo",
        COR_PEDIDO[status],
      )}
    >
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />
      {status}
    </span>
  );
}

/** Seção numerada de formulário (S1: SectionTitle + cartão). */
export function Bloco({
  numero,
  titulo,
  descricao,
  acoes,
  children,
  className,
}: {
  numero?: string;
  titulo: string;
  descricao?: string;
  acoes?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-md border border-border bg-card p-5", className)}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {numero ? (
            <span className="grid size-7 shrink-0 place-items-center rounded-sm bg-primary texto-small peso-titulo text-primary-foreground">
              {numero}
            </span>
          ) : null}
          <div className="flex flex-col">
            <h2 className="texto-h3">{titulo}</h2>
            {descricao ? <p className="texto-small text-muted-foreground">{descricao}</p> : null}
          </div>
        </div>
        {acoes ? <div className="flex flex-wrap gap-2">{acoes}</div> : null}
      </header>
      {children}
    </section>
  );
}

/** Rótulo + controle, sem precisar de id (o rótulo envolve o controle). */
export function Rotulado({
  rotulo,
  ajuda,
  className,
  children,
}: {
  rotulo: string;
  ajuda?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="texto-rotulo text-foreground">{rotulo}</span>
      {children}
      {ajuda ? <span className="texto-small text-muted-foreground">{ajuda}</span> : null}
    </label>
  );
}

/** Caixa de marcação nativa com o token de destaque. */
export function Marcar({
  marcado,
  aoMudar,
  children,
  desabilitado,
  className,
}: {
  marcado: boolean;
  aoMudar: (v: boolean) => void;
  children: ReactNode;
  desabilitado?: boolean;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "inline-flex cursor-pointer items-center gap-2 texto-body",
        desabilitado && "cursor-not-allowed opacity-45",
        className,
      )}
    >
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-primary"
        checked={marcado}
        disabled={desabilitado}
        onChange={(e) => aoMudar(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}

/** Aviso em faixa (alerta, atenção ou informação), sempre com texto. */
export function Aviso({
  tom = "atencao",
  children,
}: {
  tom?: "erro" | "atencao" | "info";
  children: ReactNode;
}) {
  return (
    <div
      role={tom === "info" ? undefined : "alert"}
      className={cn(
        "rounded-md border px-4 py-3 texto-small",
        tom === "erro" && "border-destructive bg-status-parada-bg text-destructive",
        tom === "atencao" && "border-status-setup bg-status-setup-bg text-status-setup-fg",
        tom === "info" && "border-border bg-muted text-muted-foreground",
      )}
    >
      {children}
    </div>
  );
}

/** Totais do financeiro (S1: Total). */
export function Total({
  rotulo,
  valor,
  apoio,
  destaque = false,
}: {
  rotulo: string;
  valor: string;
  apoio?: string;
  destaque?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 rounded-md border px-4 py-3",
        destaque ? "border-primary bg-secondary" : "border-border bg-muted",
      )}
    >
      <span className="texto-small text-muted-foreground">{rotulo}</span>
      {apoio ? <span className="texto-small text-muted-foreground">{apoio}</span> : null}
      <strong className={cn("texto-h3 num", destaque && "text-secondary-foreground")}>
        {valor}
      </strong>
    </div>
  );
}
