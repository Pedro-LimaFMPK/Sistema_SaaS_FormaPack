import { useId } from "react";
import { Input } from "@/components/ui/input";

/** Porte de S1 MeasurementGuide: cubo L × H × P com os três campos em mm. */
type Dim = "width" | "depth" | "height";

function CampoMedida({
  rotulo,
  valor,
  aoMudar,
  dica,
}: {
  rotulo: string;
  valor: number;
  aoMudar: (v: number) => void;
  dica: string;
}) {
  const id = useId();
  return (
    <div className="flex w-full flex-col gap-1">
      <label htmlFor={id} className="texto-rotulo text-primary">
        {rotulo}
      </label>
      <div className="relative">
        <Input
          id={id}
          type="number"
          min={1}
          value={valor === 0 || Number.isNaN(valor) ? "" : valor}
          placeholder="0"
          onChange={(e) => aoMudar(e.target.value === "" ? 0 : Number(e.target.value))}
          className="pr-10 num"
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 texto-small text-muted-foreground">
          mm
        </span>
      </div>
      <span className="texto-small text-muted-foreground">{dica}</span>
    </div>
  );
}

function Cubo() {
  return (
    <svg viewBox="0 0 240 200" className="h-44 w-full max-w-72 text-foreground" aria-hidden>
      <g className="text-primary">
        <path d="M55 65 L120 35 L205 65 L140 95 Z" fill="currentColor" fillOpacity="0.06" />
        <path d="M55 65 L55 150 L140 180 L140 95 Z" fill="currentColor" fillOpacity="0.04" />
        <path d="M140 95 L205 65 L205 150 L140 180 Z" fill="currentColor" fillOpacity="0.07" />
      </g>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M55 65 L120 35 L205 65 L140 95 Z" />
        <path d="M55 65 L55 150 L140 180 L140 95 Z" />
        <path d="M140 95 L205 65 L205 150 L140 180 Z" />
        <path d="M120 35 L120 120 L55 150 M120 120 L205 150" strokeDasharray="2 3" opacity="0.35" />
      </g>
      <g
        className="text-primary"
        stroke="currentColor"
        strokeWidth={1.1}
        strokeDasharray="3 3"
        fill="none"
      >
        <line x1="55" y1="165" x2="140" y2="195" />
        <line x1="140" y1="195" x2="215" y2="160" />
        <line x1="218" y1="65" x2="218" y2="150" />
      </g>
      <g className="text-primary" fill="currentColor" fontSize="11" fontWeight="700">
        <text x="92" y="184" textAnchor="middle">
          L
        </text>
        <text x="182" y="180" textAnchor="middle">
          P
        </text>
        <text x="225" y="112">
          H
        </text>
      </g>
    </svg>
  );
}

export function MeasurementGuide({
  width,
  depth,
  height,
  onChange,
}: {
  width: number;
  depth: number;
  height: number;
  onChange: (k: Dim, v: number) => void;
}) {
  return (
    <div className="rounded-md border border-border bg-muted p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h5 className="texto-rotulo text-muted-foreground">Guia de medidas técnicas</h5>
        <span className="texto-small text-muted-foreground">
          L = Largura · P = Profundidade · H = Altura
        </span>
      </div>
      <div className="grid items-center gap-4 sm:grid-cols-[1fr_auto_1fr]">
        <div className="order-2 sm:order-1 sm:max-w-40 sm:justify-self-end">
          <CampoMedida
            rotulo="Largura (L)"
            valor={width}
            aoMudar={(v) => onChange("width", v)}
            dica="Base — frente"
          />
        </div>
        <div className="order-1 flex justify-center sm:order-2">
          <Cubo />
        </div>
        <div className="order-3 flex flex-col gap-3 sm:max-w-40">
          <CampoMedida
            rotulo="Altura (H)"
            valor={height}
            aoMudar={(v) => onChange("height", v)}
            dica="Vertical"
          />
          <CampoMedida
            rotulo="Profundidade (P)"
            valor={depth}
            aoMudar={(v) => onChange("depth", v)}
            dica="Base — lateral"
          />
        </div>
      </div>
    </div>
  );
}
