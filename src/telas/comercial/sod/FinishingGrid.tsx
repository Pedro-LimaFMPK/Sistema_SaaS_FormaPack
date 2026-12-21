import { useMemo } from "react";
import { Check } from "lucide-react";
import {
  finishingsForCategory,
  getDisabledFinishings,
  getLockedFinishings,
  MODELS,
  type Config,
  type FinishingGroup,
  type FinishingId,
  type FinishingOption,
} from "@/lib/s1/pricing";
import {
  acabamentoFinishingId,
  acabamentoLegacyGroup,
  type Acabamento,
} from "@/lib/s1/acabamentos";
import { cn } from "@/lib/utils";

/**
 * Porte de S1 FinishingGrid: grade de acabamentos montada a partir do cadastro
 * (tabela acabamentos) com as mesmas regras de bloqueio e obrigatoriedade.
 */
const GRUPOS: { id: FinishingGroup; label: string }[] = [
  { id: "varnish", label: "Verniz" },
  { id: "lamination", label: "Laminação" },
  { id: "hotstamping", label: "Hotstamping" },
  { id: "structural", label: "Estruturais & Acessórios" },
];

export function FinishingGrid({
  config,
  onToggle,
  onToggleVerso,
  acabamentos,
}: {
  config: Config;
  onToggle: (id: FinishingId) => void;
  onToggleVerso?: (id: FinishingId) => void;
  acabamentos?: Acabamento[];
}) {
  const model = MODELS.find((m) => m.id === config.modelId);
  const disabled = getDisabledFinishings(config);
  const locked = getLockedFinishings(config);
  const verso = new Set(config.finishingsVerso ?? []);

  const dinamicos = useMemo(() => {
    if (!acabamentos) return null;
    const map = new Map<string, FinishingOption[]>();
    for (const a of acabamentos) {
      const opt: FinishingOption = {
        id: acabamentoFinishingId(a) as FinishingId,
        label: a.nome,
        group: acabamentoLegacyGroup(a),
      };
      const key = a.grupo?.trim() || "Outros";
      map.set(key, [...(map.get(key) ?? []), opt]);
    }
    return [...map.entries()];
  }, [acabamentos]);

  const chip = (opt: FinishingOption) => (
    <Chip
      key={opt.id}
      opt={opt}
      on={config.finishings.includes(opt.id)}
      motivoBloqueio={disabled[opt.id]}
      obrigatorio={locked.has(opt.id)}
      aoClicar={() => onToggle(opt.id)}
      mostrarVerso={opt.group === "varnish" || opt.group === "lamination"}
      verso={verso.has(opt.id)}
      aoAlternarVerso={onToggleVerso ? () => onToggleVerso(opt.id) : undefined}
    />
  );

  const grupos: [string, FinishingOption[]][] =
    dinamicos ??
    GRUPOS.map(
      (g) =>
        [
          g.label,
          finishingsForCategory(model?.category ?? "cartucho").filter((f) => f.group === g.id),
        ] as [string, FinishingOption[]],
    ).filter(([, l]) => l.length > 0);

  return (
    <div className="flex flex-col gap-5">
      {grupos.map(([grupo, itens]) => (
        <div key={grupo}>
          <h4 className="mb-2 texto-rotulo text-muted-foreground">{grupo}</h4>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {itens.map(chip)}
          </div>
        </div>
      ))}
      {dinamicos && dinamicos.length === 0 ? (
        <p className="texto-small text-muted-foreground">
          Nenhum acabamento ativo para esta linha. Cadastre em Cadastros → Acabamentos.
        </p>
      ) : null}
    </div>
  );
}

function Chip({
  opt,
  on,
  motivoBloqueio,
  obrigatorio,
  aoClicar,
  mostrarVerso,
  verso,
  aoAlternarVerso,
}: {
  opt: FinishingOption;
  on: boolean;
  motivoBloqueio?: string;
  obrigatorio: boolean;
  aoClicar: () => void;
  mostrarVerso: boolean;
  verso: boolean;
  aoAlternarVerso?: () => void;
}) {
  const bloqueado = !!motivoBloqueio && !on;
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 rounded-md border px-3 py-2.5 texto-small fluido",
        bloqueado
          ? "cursor-not-allowed border-border bg-muted text-muted-foreground"
          : on
            ? obrigatorio
              ? "border-primary bg-secondary text-foreground"
              : "border-primary bg-card text-foreground"
            : "border-border bg-card text-foreground hover:border-input",
      )}
    >
      <button
        type="button"
        onClick={bloqueado || obrigatorio ? undefined : aoClicar}
        disabled={bloqueado || obrigatorio}
        aria-pressed={on}
        title={motivoBloqueio ?? (obrigatorio ? "Configuração técnica obrigatória" : undefined)}
        className="flex items-start gap-2 text-left disabled:cursor-not-allowed"
      >
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="peso-medio">{opt.label}</span>
          {obrigatorio && on ? (
            <span className="texto-rotulo text-primary">Obrigatório</span>
          ) : null}
          {bloqueado ? <span className="texto-rotulo">Bloqueado</span> : null}
        </span>
        <span
          aria-hidden
          className={cn(
            "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border",
            on ? "border-primary bg-primary text-primary-foreground" : "border-border",
          )}
        >
          {on ? <Check className="size-3" /> : null}
        </span>
      </button>
      {on && mostrarVerso && aoAlternarVerso ? (
        <label className="inline-flex cursor-pointer items-center gap-1.5 texto-small text-foreground">
          <input
            type="checkbox"
            checked={verso}
            onChange={aoAlternarVerso}
            className="size-3 accent-primary"
          />
          Aplicar no verso / interno
        </label>
      ) : null}
    </div>
  );
}
