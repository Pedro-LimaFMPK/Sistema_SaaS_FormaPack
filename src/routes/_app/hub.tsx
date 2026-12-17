import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, MonitorSmartphone } from "lucide-react";
import { Pagina } from "@/components/layout/Pagina";
import { useAcesso } from "@/lib/acesso";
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

function Hub() {
  const { acesso, modulosLiberados, eAdmin, pode } = useAcesso();
  const primeiroNome = acesso?.nome?.split(" ")[0];

  return (
    <Pagina
      sobretitulo="HUB Formapack"
      titulo={primeiroNome ? `${saudacao()}, ${primeiroNome}` : saudacao()}
      descricao="Escolha um módulo para começar."
    >
      {eAdmin ? (
        <p className="flex items-center gap-2 rounded-md border border-border bg-muted px-4 py-3 texto-small text-muted-foreground">
          Você é administrador e vê todos os módulos. As regras de acesso por perfil ainda serão
          definidas (D-009).
        </p>
      ) : null}

      {modulosLiberados.length === 0 ? (
        <p className="text-muted-foreground">
          Nenhum módulo liberado para seu usuário. Peça ao administrador para definir seu setor.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {modulosLiberados.map((m) => {
            const Icone = m.icone;
            return (
              <li key={m.slug}>
                <Link
                  to="/$modulo"
                  params={{ modulo: m.slug }}
                  className="group flex h-full flex-col gap-5 rounded-lg border border-border bg-card p-6 text-card-foreground no-underline fluido hover:-translate-y-0.5 hover:border-input hover:shadow-md"
                >
                  <span
                    className={cn(
                      "grid size-12 place-items-center rounded-md fluido group-hover:scale-105",
                      m.cor,
                    )}
                  >
                    <Icone aria-hidden className="size-6" />
                  </span>
                  <span className="flex flex-col gap-1">
                    <span className="texto-h3">{m.nome}</span>
                    <span className="texto-small text-muted-foreground">{m.descricao}</span>
                  </span>
                  <span className="mt-auto flex items-center justify-between border-t border-border pt-4 texto-small text-muted-foreground">
                    <span className="num">
                      {m.secoes.length} {m.secoes.length === 1 ? "seção" : "seções"}
                    </span>
                    <ArrowRight
                      aria-hidden
                      className="size-icone-sm fluido group-hover:translate-x-1 group-hover:text-foreground"
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {pode("producao") ? (
        <section className="flex flex-col gap-3">
          <h2 className="texto-h2">Chão de fábrica</h2>
          <Link
            to="/terminal"
            className="group flex w-full max-w-xl items-center gap-4 rounded-lg border border-border bg-card p-6 no-underline fluido hover:-translate-y-0.5 hover:border-input hover:shadow-md"
          >
            <span className="grid size-12 place-items-center rounded-md bg-destaque text-destaque-foreground">
              <MonitorSmartphone aria-hidden className="size-6" />
            </span>
            <span className="flex flex-col">
              <span className="texto-h3 text-foreground">Terminal de apontamento</span>
              <span className="texto-small text-muted-foreground">
                Tela do operador por setor, para o tablet com leitor de QR Code.
              </span>
            </span>
          </Link>
        </section>
      ) : null}
    </Pagina>
  );
}
