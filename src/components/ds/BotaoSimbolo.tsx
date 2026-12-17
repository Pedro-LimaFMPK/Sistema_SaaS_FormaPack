import { cn } from "@/lib/utils";

export type AcaoTerminal = "iniciar" | "pausar" | "proxima" | "finalizar" | "ocorrencia";

/** Símbolos do design system (design-system/components/BotaoSimbolo/preview.html). */
const SIMBOLO: Record<AcaoTerminal, React.ReactNode> = {
  iniciar: <path d="M8 4.5v15l12-7.5z" />,
  pausar: (
    <>
      <rect x="6" y="4.5" width="4" height="15" rx="1" />
      <rect x="14" y="4.5" width="4" height="15" rx="1" />
    </>
  ),
  proxima: (
    <>
      <path d="M5 4.5v15l11-7.5z" />
      <rect x="16.5" y="4.5" width="3" height="15" rx="1" />
    </>
  ),
  finalizar: <path d="M9.4 18.6 3.3 12.5l2.4-2.4 3.7 3.7 9-9 2.4 2.4z" />,
  ocorrencia: (
    <>
      <rect x="10.5" y="3.5" width="3" height="11" rx="1.5" />
      <circle cx="12" cy="19" r="1.9" />
    </>
  ),
};

export const ROTULO_ACAO: Record<AcaoTerminal, string> = {
  iniciar: "Iniciar",
  pausar: "Pausar",
  proxima: "Próxima etapa",
  finalizar: "Finalizar",
  ocorrencia: "Ocorrência",
};

/** A cor do botão é a cor do status que a ação gera (D-016). */
const COR: Record<AcaoTerminal, string> = {
  iniciar: "bg-status-producao text-status-on",
  pausar: "bg-status-setup text-status-setup-on",
  proxima: "border-3 border-foreground bg-card text-foreground",
  finalizar: "bg-status-concluida text-status-on",
  ocorrencia: "bg-destructive text-destructive-foreground",
};

/** Ordem fixa das ações (D-016). */
export const ORDEM_ACOES: AcaoTerminal[] = [
  "iniciar",
  "pausar",
  "proxima",
  "finalizar",
  "ocorrencia",
];

export function BotaoSimbolo({
  acao,
  pequeno = false,
  onClick,
}: {
  acao: AcaoTerminal;
  pequeno?: boolean;
  onClick?: () => void;
}) {
  const rotulo = ROTULO_ACAO[acao];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={pequeno ? rotulo : undefined}
      className="group inline-flex cursor-pointer flex-col items-center gap-2 bg-transparent p-0 text-foreground focus-visible:shadow-none"
    >
      <span
        className={cn(
          "grid place-items-center rounded-full transition-transform group-active:scale-94",
          "foco-simbolo",
          pequeno ? "size-alvo-toque" : "size-simbolo",
          COR[acao],
        )}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden
          className={cn(
            "fill-current",
            pequeno ? "size-4.5" : acao === "finalizar" ? "size-13" : "size-11",
          )}
        >
          {SIMBOLO[acao]}
        </svg>
      </span>
      {pequeno ? null : <span className="texto-simbolo-rotulo">{rotulo}</span>}
    </button>
  );
}
