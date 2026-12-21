/** Porte de S1 /hub-os — no legado era só a entrada para o monitor de produção. */
import { Link } from "@tanstack/react-router";
import { ClipboardClock, Monitor } from "lucide-react";
import { Pagina } from "@/components/layout/Pagina";
import { Card } from "@/components/ds/Card";
import { buttonVariants } from "@/components/ui/button";
import type { PropsTela } from "@/telas/registro";

export default function TelaHubOs({ modulo }: PropsTela) {
  return (
    <Pagina
      sobretitulo="HUB O.S."
      modulo={modulo}
      titulo="Ordens de Produção"
      descricao="Acompanhamento em tempo real para o chão de fábrica e consulta geral."
    >
      <Card className="max-w-3xl flex-col gap-6 p-6 sm:flex-row sm:items-center">
        <div className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
          <ClipboardClock className="size-7" aria-hidden />
        </div>
        <div className="flex-1">
          <h2 className="texto-h3">Monitor de ordens</h2>
          <p className="mt-1 text-muted-foreground">
            A visualização operacional permanece disponível no monitor de produção.
          </p>
        </div>
        <Link
          to="/$modulo/$secao"
          params={{ modulo: "producao", secao: "tv-pcp" }}
          className={buttonVariants()}
        >
          <Monitor aria-hidden />
          Abrir monitor
        </Link>
      </Card>
    </Pagina>
  );
}
