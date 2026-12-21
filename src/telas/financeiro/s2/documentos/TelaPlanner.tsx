/** Planner de vencimentos (S2 /planner): calendário mensal dos vencimentos por empresa. */
import { useMemo, useState } from "react";
import {
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import {
  CATEGORIES,
  formatCnpj,
  formatDate,
  openPdf,
  renewalLabel,
  resolverVersoes,
  useDocumentos,
  useEmissores,
  useTodasVersoes,
  type Documento,
} from "@/lib/s2/gestao";
import { cn } from "@/lib/utils";
import type { PropsTela } from "@/telas/registro";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogoConteudo,
  DialogoDescricao,
  DialogoTitulo,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui";
import { StatusDoc } from "./comum";
import { DocumentUpdateDialog } from "./dialogos";

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

type Evento = {
  documento: Documento;
  vencimento: string;
  arquivoUrl: string | null;
  empresa: string | null;
};

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Situação do vencimento em palavras (a cor só reforça). */
export function situacaoVencimento(vencimento: string, hojeIso: string, prefixoMes: string) {
  if (vencimento < hojeIso) return "vencido" as const;
  if (vencimento.startsWith(prefixoMes)) return "no-mes" as const;
  return "futuro" as const;
}

const TOM = {
  vencido: "bg-status-parada-bg text-status-parada-fg",
  "no-mes": "bg-status-aguardando-bg text-status-aguardando-fg",
  futuro: "bg-status-concluida-bg text-status-concluida-fg",
};
const ROTULO = { vencido: "Vencido", "no-mes": "Vence", futuro: "Em dia" };

export default function TelaPlanner({ modulo, secao }: PropsTela) {
  const hoje = new Date();
  const { data: docs = [] } = useDocumentos();
  const { data: versoes = [] } = useTodasVersoes();
  const { data: emissores = [] } = useEmissores();
  const [mes, setMes] = useState(hoje.getMonth());
  const [ano, setAno] = useState(hoje.getFullYear());
  const [empresa, setEmpresa] = useState("todas");
  const [categoria, setCategoria] = useState("todas");
  const [selecionado, setSelecionado] = useState<Evento | null>(null);
  const [atualizando, setAtualizando] = useState<Documento | null>(null);
  const hojeIso = iso(hoje);

  const eventos = useMemo<Evento[]>(
    () =>
      docs
        .filter((d) => d.status !== "Inativo")
        .filter((d) => empresa === "todas" || d.issuer_id === empresa)
        .filter((d) => categoria === "todas" || d.category === categoria)
        .map((d) => {
          const { vigente } = resolverVersoes(
            d,
            versoes.filter((v) => v.document_id === d.id),
          );
          const vencimento = vigente?.vencimento ?? d.expiry_date;
          if (!vencimento) return null;
          return {
            documento: d,
            vencimento,
            arquivoUrl: vigente?.url ?? d.file_url,
            empresa: emissores.find((e) => e.id === d.issuer_id)?.name ?? null,
          };
        })
        .filter((e): e is Evento => e !== null),
    [docs, versoes, emissores, empresa, categoria],
  );

  const prefixoMes = `${ano}-${String(mes + 1).padStart(2, "0")}`;
  const doMes = eventos.filter((e) => e.vencimento.startsWith(prefixoMes));
  const vencidosNoMes = doMes.filter((e) => e.vencimento < hojeIso).length;
  const porDia = new Map<string, Evento[]>();
  for (const e of doMes) porDia.set(e.vencimento, [...(porDia.get(e.vencimento) ?? []), e]);

  const primeiroDia = new Date(ano, mes, 1).getDay();
  const diasNoMes = new Date(ano, mes + 1, 0).getDate();
  const celulas: (number | null)[] = [
    ...Array.from({ length: primeiroDia }, () => null),
    ...Array.from({ length: diasNoMes }, (_, i) => i + 1),
  ];
  while (celulas.length % 7 !== 0) celulas.push(null);

  function mover(delta: number) {
    const d = new Date(ano, mes + delta, 1);
    setMes(d.getMonth());
    setAno(d.getFullYear());
  }
  const anos = Array.from({ length: 7 }, (_, i) => hoje.getFullYear() - 2 + i);

  return (
    <Pagina
      sobretitulo={modulo.nome}
      modulo={modulo}
      titulo={secao.nome}
      descricao="Calendário de renovações de documentos e licenças."
    >
      <div className="grid gap-3 rounded-lg border border-border bg-card p-4 shadow-sm md:grid-cols-4">
        <Select value={empresa} onValueChange={setEmpresa}>
          <SelectTrigger aria-label="Empresa">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as empresas</SelectItem>
            {emissores.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.name}
                {e.cnpj ? ` • ${formatCnpj(e.cnpj)}` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={categoria} onValueChange={setCategoria}>
          <SelectTrigger aria-label="Categoria">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as categorias</SelectItem>
            {CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={String(mes)} onValueChange={(v) => setMes(Number(v))}>
          <SelectTrigger aria-label="Mês">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MESES.map((m, i) => (
              <SelectItem key={m} value={String(i)}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={String(ano)} onValueChange={(v) => setAno(Number(v))}>
          <SelectTrigger aria-label="Ano">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {anos.map((a) => (
              <SelectItem key={a} value={String(a)}>
                {a}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Button
              size="icon"
              variant="outline"
              aria-label="Mês anterior"
              onClick={() => mover(-1)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <span className="min-w-44 text-center peso-titulo">
              {MESES[mes]} de {ano}
            </span>
            <Button size="icon" variant="outline" aria-label="Próximo mês" onClick={() => mover(1)}>
              <ChevronRight aria-hidden />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 texto-small text-secondary-foreground">
              <CalendarDays aria-hidden className="size-icone-sm" />
              {doMes.length} documento{doMes.length === 1 ? "" : "s"} a vencer neste mês
            </span>
            {vencidosNoMes > 0 ? (
              <span className="rounded-full bg-status-parada-bg px-3 py-1 texto-small text-status-parada-fg">
                {vencidosNoMes} já vencido{vencidosNoMes === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>
        </div>
        <div className="overflow-x-auto p-4">
          <div className="grid min-w-4xl grid-cols-7 gap-2">
            {DIAS.map((d) => (
              <div key={d} className="pb-1 text-center texto-rotulo text-muted-foreground">
                {d}
              </div>
            ))}
            {celulas.map((dia, idx) => {
              const dataIso = dia ? `${prefixoMes}-${String(dia).padStart(2, "0")}` : null;
              const doDia = dataIso ? (porDia.get(dataIso) ?? []) : [];
              return (
                <div
                  key={idx}
                  className={cn(
                    "min-h-28 rounded-md border border-border p-1.5",
                    dia ? "bg-background" : "bg-muted/30",
                    dataIso === hojeIso && "border-primary ring-1 ring-primary",
                  )}
                >
                  {dia ? <div className="mb-1 texto-small text-muted-foreground">{dia}</div> : null}
                  <div className="flex flex-col gap-1">
                    {doDia.map((e) => {
                      const s = situacaoVencimento(e.vencimento, hojeIso, prefixoMes);
                      return (
                        <button
                          key={e.documento.id}
                          type="button"
                          onClick={() => setSelecionado(e)}
                          className={cn(
                            "block w-full rounded-sm px-1.5 py-1 text-left texto-small hover:opacity-80",
                            TOM[s],
                          )}
                        >
                          <span className="block truncate peso-medio">{e.documento.name}</span>
                          <span className="block truncate">
                            {ROTULO[s]}
                            {e.empresa ? ` · ${e.empresa}` : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <Dialog open={!!selecionado} onOpenChange={(v) => !v && setSelecionado(null)}>
        <DialogoConteudo className="w-[min(92vw,28rem)]">
          <DialogHeader>
            <DialogoTitulo>{selecionado?.documento.name}</DialogoTitulo>
            <DialogoDescricao>
              Vencimento em {selecionado ? formatDate(selecionado.vencimento) : "—"}
            </DialogoDescricao>
          </DialogHeader>
          {selecionado ? (
            <div className="flex flex-col gap-3">
              {selecionado.empresa ? (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Building2 aria-hidden className="size-icone-sm" />
                  {selecionado.empresa}
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <StatusDoc
                  status={
                    selecionado.vencimento < hojeIso ? "Vencido" : selecionado.documento.status
                  }
                />
                <span className="rounded-full bg-muted px-2.5 py-0.5 texto-small text-muted-foreground">
                  {selecionado.documento.category}
                </span>
                {renewalLabel(
                  selecionado.documento.renewal_frequency,
                  selecionado.documento.renewal_custom_days,
                ) ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 texto-small text-muted-foreground">
                    <RefreshCw aria-hidden className="size-3" />
                    {renewalLabel(
                      selecionado.documento.renewal_frequency,
                      selecionado.documento.renewal_custom_days,
                    )}
                  </span>
                ) : null}
              </div>
              {selecionado.documento.notes ? (
                <p className="texto-small text-muted-foreground">{selecionado.documento.notes}</p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter className="sm:justify-between">
            <Button
              variant="outline"
              disabled={!selecionado?.arquivoUrl}
              onClick={async () => {
                if (!(await openPdf(selecionado?.arquivoUrl ?? null)))
                  toast.error("Não foi possível abrir o PDF.");
              }}
            >
              <Eye aria-hidden /> Abrir PDF
            </Button>
            <Button
              onClick={() => {
                setAtualizando(selecionado?.documento ?? null);
                setSelecionado(null);
              }}
            >
              <Upload aria-hidden /> Incluir atualização
            </Button>
          </DialogFooter>
        </DialogoConteudo>
      </Dialog>
      <DocumentUpdateDialog documento={atualizando} onOpenChange={() => setAtualizando(null)} />
    </Pagina>
  );
}
