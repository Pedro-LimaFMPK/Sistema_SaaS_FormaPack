import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

/** Abas simples (botões com role="tab"); o conteúdo é escolhido pela tela. */
export function Abas<T extends string>({
  abas,
  valor,
  aoMudar,
  rotulo,
}: {
  abas: { id: T; rotulo: string; contador?: number }[];
  valor: T;
  aoMudar: (v: T) => void;
  rotulo: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={rotulo}
      className="flex w-full flex-wrap items-center gap-1 rounded-md bg-muted p-1"
    >
      {abas.map((a) => (
        <button
          key={a.id}
          type="button"
          role="tab"
          aria-selected={valor === a.id}
          onClick={() => aoMudar(a.id)}
          className={cn(
            "inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-sm px-3 texto-small fluido",
            valor === a.id
              ? "bg-card text-foreground shadow-sm peso-titulo"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {a.rotulo}
          {a.contador ? (
            <span className="rounded-full bg-accent px-1.5 texto-small text-accent-foreground num">
              {a.contador}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** Indicador com ícone (KPI do overview). */
export function Kpi({
  icone,
  rotulo,
  valor,
  apoio,
  atencao,
}: {
  icone: ReactNode;
  rotulo: string;
  valor: string;
  apoio?: string;
  atencao?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-md border border-border bg-card p-4">
      <span className="flex items-center gap-2 texto-rotulo text-muted-foreground">
        <span className={cn("shrink-0", atencao ? "text-destaque" : "text-primary")}>{icone}</span>
        <span className="min-w-0 break-words">{rotulo}</span>
      </span>
      <span className="texto-h2 num break-words">{valor}</span>
      {apoio ? <span className="texto-small text-muted-foreground">{apoio}</span> : null}
    </div>
  );
}

/** Bloco de conteúdo com título, descrição e ações. */
export function Bloco({
  titulo,
  descricao,
  acoes,
  children,
  className,
}: {
  titulo: string;
  descricao?: string;
  acoes?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("flex min-w-0 flex-col rounded-md border border-border bg-card", className)}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 flex-col">
          <h2 className="texto-h3">{titulo}</h2>
          {descricao ? <p className="texto-small text-muted-foreground">{descricao}</p> : null}
        </div>
        {acoes ? <div className="flex flex-wrap items-center gap-2">{acoes}</div> : null}
      </header>
      <div className="min-w-0 p-4">{children}</div>
    </section>
  );
}

/** Aviso de "ainda não há dado": diz o que falta para o bloco funcionar. */
export function SemDados({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-md border border-dashed border-border bg-muted px-4 py-3 texto-small text-muted-foreground">
      {children}
    </p>
  );
}

/** Link para o registro: S.O.D., F8 ou pedido. */
export function AbrirRegistro({
  tipo,
  id,
  rotulo = "Abrir",
}: {
  tipo: "SOD" | "F8" | "Pedido";
  id: string;
  rotulo?: string;
}) {
  const cls =
    "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-sm border border-border bg-card px-2.5 texto-small text-foreground no-underline fluido hover:bg-muted";
  const secao = tipo === "F8" ? "pre-impressao" : tipo === "Pedido" ? "pedidos" : "sod";
  const modulo = tipo === "F8" ? "producao" : "comercial";
  return (
    <Link to="/$modulo/$secao/$id" params={{ modulo, secao, id }} className={cls}>
      {rotulo}
      <ExternalLink aria-hidden className="size-icone-sm" />
    </Link>
  );
}

export const pct = (n: number | null, casas = 1) =>
  n == null ? "—" : n.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: casas });

export const diasRotulo = (d: number) =>
  d === 0 ? "menos de 1 dia" : d === 1 ? "1 dia" : `${d} dias`;

export function formatarData(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}
