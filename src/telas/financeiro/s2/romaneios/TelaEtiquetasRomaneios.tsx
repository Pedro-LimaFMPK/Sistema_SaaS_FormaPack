/** Etiquetas e romaneios: as telas /romaneios e /etiquetas do S2 em abas. */
import { useState } from "react";
import { Tags, Truck } from "lucide-react";
import { Pagina } from "@/components/layout/Pagina";
import { cn } from "@/lib/utils";
import type { PropsTela } from "@/telas/registro";
import { EtiquetasAvulsas } from "./EtiquetasAvulsas";
import { TelaRomaneios } from "./TelaRomaneios";

const ABAS = [
  { id: "romaneios", rotulo: "Romaneios", icone: Truck },
  { id: "etiquetas", rotulo: "Etiquetas personalizadas", icone: Tags },
] as const;

export default function TelaEtiquetasRomaneios({ modulo, secao }: PropsTela) {
  const [aba, setAba] = useState<(typeof ABAS)[number]["id"]>("romaneios");
  return (
    <Pagina
      sobretitulo={modulo.nome}
      modulo={modulo}
      titulo={secao.nome}
      descricao={
        aba === "romaneios"
          ? "Emissão, impressão e histórico das entregas."
          : "Etiquetas 10 x 8 cm para pastas e documentos."
      }
    >
      <div
        role="tablist"
        aria-label="Etiquetas e romaneios"
        className="flex gap-1 border-b border-border"
      >
        {ABAS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => setAba(a.id)}
            className={cn(
              "-mb-px inline-flex min-h-alvo-toque items-center gap-2 border-b-2 px-4 fluido",
              aba === a.id
                ? "border-primary peso-titulo text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <a.icone aria-hidden className="size-icone-sm" />
            {a.rotulo}
          </button>
        ))}
      </div>
      <div role="tabpanel">{aba === "romaneios" ? <TelaRomaneios /> : <EtiquetasAvulsas />}</div>
    </Pagina>
  );
}
