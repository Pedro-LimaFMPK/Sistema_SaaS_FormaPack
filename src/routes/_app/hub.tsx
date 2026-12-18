import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, MonitorSmartphone, Search } from "lucide-react";
import type { CSSProperties } from "react";
import { NumeroAnimado } from "@/components/ds/NumeroAnimado";
import { useAcesso } from "@/lib/acesso";
import { useIndicadores } from "@/lib/contagens";
import { vtModulo } from "@/lib/modulos";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/hub")({
  component: Hub,
});

function saudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

const hoje = () =>
  new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

function Hub() {
  const { acesso, modulosLiberados, eAdmin, pode } = useAcesso();
  const indicadores = useIndicadores();
  const primeiroNome = acesso?.nome?.split(" ")[0];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-6 py-8 md:px-10 md:py-12">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-2">
          <p className="texto-rotulo text-destaque first-letter:uppercase">{hoje()}</p>
          <h1 className="texto-display">
            {primeiroNome ? `${saudacao()}, ${primeiroNome}` : saudacao()}
          </h1>
          <p className="texto-body-lg text-muted-foreground">
            {eAdmin
              ? "Você vê todos os módulos. As permissões por perfil ainda serão definidas (D-009)."
              : "Estes são os módulos liberados para você."}
          </p>
        </div>
        <p className="hidden items-center gap-2 texto-small text-muted-foreground md:flex">
          <Search aria-hidden className="size-icone-sm" />
          Dica: aperte
          <kbd className="rounded-sm border border-border px-1.5 text-foreground">Ctrl K</kbd>
          para ir direto a qualquer tela.
        </p>
      </header>

      {modulosLiberados.length === 0 ? (
        <p className="text-muted-foreground">
          Nenhum módulo liberado para seu usuário. Peça ao administrador para definir seu setor.
        </p>
      ) : (
        <ul className="cascata grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {modulosLiberados.map((m, i) => {
            const Icone = m.icone;
            const numeros = indicadores.data?.[m.slug];
            return (
              <li key={m.slug} style={{ "--i": i } as CSSProperties}>
                <Link
                  to="/$modulo"
                  params={{ modulo: m.slug }}
                  className={cn(
                    "group relative flex h-full flex-col gap-6 overflow-hidden rounded-lg border border-border bg-card p-6",
                    "text-card-foreground no-underline fluido hover:-translate-y-1 hover:border-input hover:shadow-lg",
                  )}
                >
                  {/* Brilho que atravessa o cartão no hover */}
                  <span aria-hidden className="cartao-brilho" />
                  <div className="flex items-start justify-between">
                    <span
                      style={vtModulo(m.slug)}
                      className={cn(
                        "grid size-12 place-items-center rounded-md fluido group-hover:scale-110 group-hover:-rotate-3",
                        m.cor,
                      )}
                    >
                      <Icone aria-hidden className="size-6" />
                    </span>
                    <ArrowUpRight
                      aria-hidden
                      className="size-icone-md text-muted-foreground opacity-0 fluido group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="texto-h3 [overflow-wrap:anywhere]">{m.nome}</span>
                    <span className="texto-small text-muted-foreground">{m.descricao}</span>
                  </div>
                  <div className="mt-auto flex items-end justify-between gap-3 border-t border-border pt-4">
                    {numeros?.length ? (
                      <div className="flex gap-5">
                        {numeros.map((n) => (
                          <span key={n.rotulo} className="flex flex-col">
                            <span className="texto-h2">
                              <NumeroAnimado valor={n.valor} />
                            </span>
                            <span className="texto-small text-muted-foreground">{n.rotulo}</span>
                          </span>
                        ))}
                      </div>
                    ) : indicadores.isLoading ? (
                      <span className="h-8 w-20 animate-pulse rounded-sm bg-muted" />
                    ) : (
                      <span className="texto-small text-muted-foreground">
                        {m.secoes.length} {m.secoes.length === 1 ? "seção" : "seções"}
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {pode("producao") ? (
        <Link
          to="/terminal"
          className="group flex w-full items-center gap-5 overflow-hidden rounded-lg bg-sidebar p-6 text-sidebar-foreground no-underline fluido hover:shadow-lg md:max-w-2xl"
        >
          <span className="grid size-14 shrink-0 place-items-center rounded-md bg-destaque text-destaque-foreground fluido group-hover:scale-110">
            <MonitorSmartphone aria-hidden className="size-7" />
          </span>
          <span className="flex flex-1 flex-col gap-1">
            <span className="texto-h3 text-sidebar-accent-foreground">Terminal de apontamento</span>
            <span className="texto-small opacity-80">
              Tela do operador por setor, para o tablet com leitor de QR Code.
            </span>
          </span>
          <ArrowUpRight
            aria-hidden
            className="size-icone-md fluido group-hover:translate-x-1 group-hover:-translate-y-1"
          />
        </Link>
      ) : null}
    </div>
  );
}
