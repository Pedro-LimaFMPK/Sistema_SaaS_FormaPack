import { Link, useRouterState } from "@tanstack/react-router";
import { House, MonitorSmartphone } from "lucide-react";
import { Logo } from "@/components/ds/Logo";
import { useAcesso } from "@/lib/acesso";
import { gruposDe, type Modulo } from "@/lib/modulos";
import { cn } from "@/lib/utils";

const ITEM =
  "flex min-h-alvo-toque items-center gap-3 rounded-md px-3 texto-body text-sidebar-foreground no-underline hover:bg-sidebar-accent [&_svg]:size-icone-md [&_svg]:shrink-0";
const ATIVO = "bg-sidebar-accent text-sidebar-accent-foreground";

/** Quadrado laranja de 6px do item ativo (eco do símbolo da marca). */
function MarcaAtivo() {
  return <span aria-hidden className="ml-auto size-1.5 shrink-0 bg-marca-laranja" />;
}

function ItemModulo({ modulo, aberto }: { modulo: Modulo; aberto: boolean }) {
  const caminho = useRouterState({ select: (s) => s.location.pathname });
  const Icone = modulo.icone;
  return (
    <li>
      <Link
        to="/$modulo"
        params={{ modulo: modulo.slug }}
        className={cn(ITEM, aberto && "font-bold")}
        aria-expanded={aberto}
      >
        <Icone aria-hidden />
        <span className="truncate">{modulo.nome}</span>
      </Link>
      {aberto ? (
        <ul className="mt-1 mb-2 ml-4 flex flex-col gap-0.5 border-l border-sidebar-accent pl-2">
          {gruposDe(modulo).map(({ grupo, secoes }) => (
            <li key={grupo ?? "geral"}>
              {grupo ? (
                <p className="px-3 pt-3 pb-1 texto-rotulo text-sidebar-foreground opacity-70">
                  {grupo}
                </p>
              ) : null}
              <ul className="flex flex-col gap-0.5">
                {secoes.map((s) => {
                  const href = `/${modulo.slug}/${s.slug}`;
                  const ativo = caminho === href;
                  return (
                    <li key={s.slug}>
                      <Link
                        to="/$modulo/$secao"
                        params={{ modulo: modulo.slug, secao: s.slug }}
                        aria-current={ativo ? "page" : undefined}
                        className={cn(ITEM, "min-h-9 texto-small", ativo && ATIVO)}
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
      ) : null}
    </li>
  );
}

/**
 * Barra lateral (design-system/components/Sidebar): verde-escura, logo branca,
 * só os módulos que o perfil acessa — nada desabilitado aparece.
 */
export function Sidebar({ className }: { className?: string }) {
  const caminho = useRouterState({ select: (s) => s.location.pathname });
  const { modulosLiberados, pode } = useAcesso();
  const moduloAtual = caminho.split("/")[1] ?? "";
  const noHub = caminho === "/hub";

  return (
    <aside
      className={cn(
        "flex h-full w-sidebar shrink-0 flex-col gap-4 bg-sidebar px-3 py-4 text-sidebar-foreground",
        className,
      )}
    >
      <Link to="/hub" className="mx-2 block w-fit" aria-label="Ir para o HUB">
        <Logo variante="branca" />
      </Link>
      <nav aria-label="Módulos" className="rolagem-sidebar -mx-1 flex-1 overflow-y-auto px-1">
        <ul className="flex flex-col gap-0.5">
          <li>
            <Link
              to="/hub"
              aria-current={noHub ? "page" : undefined}
              className={cn(ITEM, noHub && ATIVO)}
            >
              <House aria-hidden />
              <span>HUB</span>
              {noHub ? <MarcaAtivo /> : null}
            </Link>
          </li>
          <li className="px-3 pt-4 pb-1 texto-rotulo opacity-70">Módulos</li>
          {modulosLiberados.map((m) => (
            <ItemModulo key={m.slug} modulo={m} aberto={moduloAtual === m.slug} />
          ))}
          {pode("producao") ? (
            <>
              <li className="px-3 pt-4 pb-1 texto-rotulo opacity-70">Chão de fábrica</li>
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
