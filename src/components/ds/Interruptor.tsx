import { cn } from "@/lib/utils";

/** Liga/desliga com rótulo sempre visível (ex.: "Ativo"). */
export function Interruptor({
  ligado,
  aoMudar,
  rotulo,
  desabilitado,
}: {
  ligado: boolean;
  aoMudar: (v: boolean) => void;
  rotulo: string;
  desabilitado?: boolean;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-3 texto-body text-foreground">
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        disabled={desabilitado}
        onClick={() => aoMudar(!ligado)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full fluido disabled:opacity-45",
          ligado ? "bg-primary" : "bg-input",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow-sm fluido",
            ligado && "translate-x-5",
          )}
        />
      </button>
      {rotulo}
    </label>
  );
}
