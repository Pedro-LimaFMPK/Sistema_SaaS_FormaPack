import { BotaoSimbolo, ORDEM_ACOES, type AcaoTerminal } from "@/components/ds/BotaoSimbolo";
import { StatusBadge, type StatusOS } from "@/components/ds/StatusBadge";
import { Logo } from "@/components/ds/Logo";

/** Ações válidas por status, na ordem fixa (D-016). "Pausada" ainda é pendência do DS. */
export const ACOES_POR_STATUS: Record<StatusOS, AcaoTerminal[]> = {
  aguardando: ["iniciar"],
  setup: ["proxima", "ocorrencia"],
  producao: ["pausar", "finalizar", "ocorrencia"],
  parada: ["iniciar", "finalizar"],
  concluida: [],
};

export type DadosOS = {
  numero: string;
  cliente: string;
  produto: string;
  etapa: string;
  meta: number;
  feito: number;
};

/** Tela do operador após ler o QR Code (esqueleto: sem gravar nada nesta etapa). */
export function ApontamentoTerminal({
  setor,
  os,
  status,
  onAcao,
}: {
  setor: string;
  os: DadosOS;
  status: StatusOS;
  onAcao?: (acao: AcaoTerminal) => void;
}) {
  const acoes = ORDEM_ACOES.filter((a) => ACOES_POR_STATUS[status].includes(a));
  const pct = os.meta > 0 ? Math.min(100, Math.round((os.feito / os.meta) * 100)) : 0;
  const n = (v: number) => v.toLocaleString("pt-BR");

  return (
    <section className="flex w-full max-w-3xl flex-col gap-5 rounded-lg border border-border bg-background p-6 text-foreground">
      <header className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Logo variante="simbolo" className="h-10" />
          <h1 className="texto-chao-titulo">{setor}</h1>
        </div>
        <StatusBadge status={status} grande />
      </header>

      <div>
        <p className="texto-rotulo text-muted-foreground">O.S.</p>
        <p className="texto-chao-numero">{os.numero}</p>
      </div>

      <dl className="grid grid-cols-1 gap-x-8 gap-y-1 texto-chao-corpo text-muted-foreground sm:grid-cols-2">
        <div>
          <dt className="inline">Cliente: </dt>
          <dd className="inline peso-titulo text-foreground">{os.cliente}</dd>
        </div>
        <div>
          <dt className="inline">Etapa: </dt>
          <dd className="inline peso-titulo text-foreground">{os.etapa}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="inline">Produto: </dt>
          <dd className="inline peso-titulo text-foreground">{os.produto}</dd>
        </div>
      </dl>

      <div className="flex flex-col gap-2">
        <div className="flex justify-between texto-chao-corpo">
          <span>
            <b>{n(os.feito)}</b> de {n(os.meta)} un.
          </span>
          <span className="num">{pct}%</span>
        </div>
        <div
          className="h-3 overflow-hidden rounded-sm bg-muted"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso da O.S."
        >
          <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="flex flex-wrap justify-around gap-4 pt-2">
        {acoes.length === 0 ? (
          <p className="texto-chao-corpo text-muted-foreground">O.S. concluída neste setor.</p>
        ) : (
          acoes.map((a) => <BotaoSimbolo key={a} acao={a} onClick={() => onAcao?.(a)} />)
        )}
      </div>
    </section>
  );
}
