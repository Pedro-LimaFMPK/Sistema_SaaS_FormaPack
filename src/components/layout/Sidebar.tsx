import { useEffect, useRef, useState, type CSSProperties } from "react";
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
const ATIVO = "bg-sidebar-accent text-sidebar-accent-foreground";

/** Tempo que o mouse precisa ficar sobre um módulo para abri-lo (evita abrir ao só passar). */
const INTENCAO_MS = 110;
/** Tempo para voltar ao módulo da tela atual depois que o mouse sai do menu. */
const SAIDA_MS = 450;
/**
 * Enquanto uma lista abre e a outra fecha, os itens mudam de lugar sob o mouse.
 * Nesse intervalo nenhum outro módulo abre, para não disparar sem querer.
 */
const TRAVA_MS = 380;

/** Quadrado laranja de 6px do item ativo (eco do símbolo da marca). */
function MarcaAtivo() {
  return <span aria-hidden className="ml-auto size-1.5 shrink-0 bg-marca-laranja" />;
}

function Grupo({ children }: { children: string }) {
  return <li className="px-3 pt-5 pb-2 texto-rotulo text-sidebar-foreground/50">{children}</li>;
}

function ItemModulo({
  modulo,
  aberto,
  atual,
  onIntencao,
  onDesistir,
}: {
  modulo: Modulo;
  aberto: boolean;
  atual: boolean;
  onIntencao: () => void;
  onDesistir: () => void;
}) {
  const caminho = useRouterState({ select: (s) => s.location.pathname });
  const Icone = modulo.icone;
  let ordem = 0;

  return (
    <li>
      <Link
        to="/$modulo"
        params={{ modulo: modulo.slug }}
        onPointerMove={onIntencao}
        onPointerLeave={onDesistir}
        onFocus={onIntencao}
        aria-expanded={aberto}
        className={cn(ITEM, (aberto || atual) && "text-sidebar-foreground")}
      >
        <Icone aria-hidden />
        <span className={cn("truncate", atual && "peso-titulo")}>{modulo.nome}</span>
        <ChevronRight
          aria-hidden
          className={cn(
            "ml-auto size-icone-sm! transition-transform duration-300 ease-out",
            aberto ? "rotate-90 opacity-80" : "opacity-40",
          )}
        />
      </Link>

      {/* Lista do módulo: abre e fecha deslizando (altura animada pela grade) */}
      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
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
                  // Itens entram em cascata quando o módulo abre.
                  const atraso: CSSProperties = {
                    transitionDelay: aberto ? `${ordem++ * 18}ms` : "0ms",
                  };
                  return (
                    <li
                      key={s.slug}
                      style={atraso}
                      className={cn(
                        "transition-[opacity,translate] duration-300 ease-out",
                        aberto ? "translate-x-0 opacity-100" : "-translate-x-2 opacity-0",
                      )}
                    >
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
 *
 * Ao deixar o mouse sobre um módulo, a lista dele abre; descer pela lista não a
 * fecha; parar sobre outro módulo abre esse e fecha o anterior. Ao sair do menu,
 * volta a mostrar o módulo da tela atual.
 */
export function Sidebar({ className }: { className?: string }) {
  const caminho = useRouterState({ select: (s) => s.location.pathname });
  const { modulosLiberados, pode } = useAcesso();
  const moduloAtual = caminho.split("/")[1] ?? "";
  const noHub = caminho === "/hub";

  const [emFoco, setEmFoco] = useState<string | null>(null);
  const timerIntencao = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const timerSaida = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const travadoAte = useRef(0);

  useEffect(
    () => () => {
      clearTimeout(timerIntencao.current);
      clearTimeout(timerSaida.current);
    },
    [],
  );

  function intencao(slug: string) {
    clearTimeout(timerSaida.current);
    if ((emFoco ?? moduloAtual) === slug || performance.now() < travadoAte.current) return;
    clearTimeout(timerIntencao.current);
    timerIntencao.current = setTimeout(() => {
      travadoAte.current = performance.now() + TRAVA_MS;
      setEmFoco(slug);
    }, INTENCAO_MS);
  }

  function desistir() {
    clearTimeout(timerIntencao.current);
  }

  function sairDoMenu() {
    clearTimeout(timerIntencao.current);
    timerSaida.current = setTimeout(() => setEmFoco(null), SAIDA_MS);
  }

  const aberto = emFoco ?? moduloAtual;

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
      <nav
        aria-label="Módulos"
        onPointerEnter={() => clearTimeout(timerSaida.current)}
        onPointerLeave={sairDoMenu}
        className="rolagem-sidebar flex-1 overflow-y-auto px-3 py-2"
      >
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
            <ItemModulo
              key={m.slug}
              modulo={m}
              aberto={aberto === m.slug}
              atual={moduloAtual === m.slug}
              onIntencao={() => intencao(m.slug)}
              onDesistir={desistir}
            />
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
