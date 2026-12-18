import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Seleção múltipla em pílulas (ex.: aplicações permitidas). */
export function Chips({
  opcoes,
  selecionadas,
  aoMudar,
  dica,
}: {
  opcoes: { valor: string; rotulo: string }[];
  selecionadas: string[];
  aoMudar: (v: string[]) => void;
  dica?: (valor: string) => string | undefined;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {opcoes.map((o) => {
        const on = selecionadas.includes(o.valor);
        return (
          <button
            key={o.valor}
            type="button"
            aria-pressed={on}
            title={dica?.(o.valor)}
            onClick={() =>
              aoMudar(on ? selecionadas.filter((v) => v !== o.valor) : [...selecionadas, o.valor])
            }
            className={cn(
              "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 texto-small fluido active:scale-95",
              on
                ? "border-primary bg-secondary text-secondary-foreground"
                : "border-border bg-card text-muted-foreground hover:border-input hover:text-foreground",
            )}
          >
            {on ? <Check aria-hidden className="size-icone-sm" /> : null}
            {o.rotulo}
          </button>
        );
      })}
    </div>
  );
}
