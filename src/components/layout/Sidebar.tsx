import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronRight, House, MonitorSmartphone } from "lucide-react";
import { Logo } from "@/components/ds/Logo";
import { useAcesso } from "@/lib/acesso";
import { gruposDe, type Modulo } from "@/lib/modulos";
import { cn } from "@/lib/utils";

const ITEM = cn(
  "group/item relative flex min-h-10 items-center gap-3 rounded-md px-3 no-underline fluido",
  "texto-body text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
  "[&_svg]:size-icone-md [&_svg]:shrink-0",
);
const ATIVO = "bg-sidebar-accent text-sidebar-accent-foreground peso-medio";

/** Quadrado laranja de 6px do item ativo (eco do símbolo da marca). */
function MarcaAtivo() {
  return <span aria-hidden className="ml-auto size-1.5 shrink-0 bg-marca-laranja" />;
}

function Grupo({ children }: { children: string }) {
  return <li className="px-3 pt-5 pb-2 texto-rotulo text-sidebar-foreground/50">{children}</li>;
}

function ItemModulo({ modulo, aberto }: { modulo: Modulo; aberto: boolean }) {
  const caminho = useRouterState({ select: (s) => s.location.pathname });
  const Icone = modulo.icone;
  return (
    <li>
      <Link
        to="/$modulo"
        params={{ modulo: modulo.slug }}
        className={cn(ITEM, aberto && "peso-medio text-sidebar-foreground")}
        aria-expanded={aberto}
      >
        <Icone aria-hidden />
        <span className="truncate">{modulo.nome}</span>
        <ChevronRight
          aria-hidden
          className={cn(
            "ml-auto size-icone-sm! fluido",
            aberto ? "rotate-90 opacity-80" : "opacity-0 group-hover/item:opacity-60",
          )}
        />
      </Link>
      <div
        className={cn(
          "grid fluido",
          aberto ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <ul className="ml-5 flex min-h-0 flex-col gap-0.5 overflow-hidden border-l border-sidebar-accent pl-2">
          {gruposDe(modulo).map(({ grupo, secoes }) => (
            <li key={grupo ?? "geral"} className="first:mt-1 last:mb-2">
              {grupo ? (
                <p className="px-3 pt-3 pb-1 texto-rotulo text-sidebar-foreground/50">{grupo}</p>
              ) : null}
              <ul className="flex flex-col gap-0.5">
                {secoes.map((s) => {
                  const ativo = caminho === `/${modulo.slug}/${s.slug}`;
                  return (
                    <li key={s.slug}>
                      <Link
                        to="/$modulo/$secao"
                        params={{ modulo: modulo.slug, secao: s.slug }}
                        tabIndex={aberto ? 0 : -1}
                        aria-current={ativo ? "page" : undefined}
                        className={cn(ITEM, "min-h-8 texto-small", ativo && ATIVO)}
                      >
                        <span className="truncate">{s.nome}</span>
                        {ativo ? <MarcaAtivo /> : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

/**
 * Barra lateral (design-system/components/Sidebar): verde-escura, logo branca
 * centralizada com 20px de margem, só os módulos que o perfil acessa.
 */
export function Sidebar({ className }: { className?: string }) {
  const caminho = useRouterState({ select: (s) => s.location.pathname });
  const { modulosLiberados, pode } = useAcesso();
  const moduloAtual = caminho.split("/")[1] ?? "";
  const noHub = caminho === "/hub";

  return (
    <aside
      className={cn(
        "flex h-full w-sidebar shrink-0 flex-col bg-sidebar text-sidebar-foreground",
        className,
      )}
    >
      <Link
        to="/hub"
        aria-label="Ir para o HUB"
        className="m-5 flex justify-center rounded-md fluido hover:opacity-90"
      >
        <Logo variante="branca" className="h-auto w-full" />
      </Link>
      <div className="mx-5 h-px bg-sidebar-accent" />
      <nav aria-label="Módulos" className="rolagem-sidebar flex-1 overflow-y-auto px-3 py-2">
        <ul className="flex flex-col gap-0.5">
          <li>
            <Link
              to="/hub"
              aria-current={noHub ? "page" : undefined}
              className={cn(ITEM, noHub && ATIVO)}
            >
              <House aria-hidden />
              <span>Início</span>
              {noHub ? <MarcaAtivo /> : null}
            </Link>
          </li>
          <Grupo>Módulos</Grupo>
          {modulosLiberados.map((m) => (
            <ItemModulo key={m.slug} modulo={m} aberto={moduloAtual === m.slug} />
          ))}
          {pode("producao") ? (
            <>
              <Grupo>Chão de fábrica</Grupo>
              <li>
                <Link to="/terminal" className={ITEM}>
                  <MonitorSmartphone aria-hidden />
                  <span>Terminal de apontamento</span>
                </Link>
              </li>
            </>
          ) : null}
        </ul>
      </nav>
    </aside>
  );
}
