import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Command } from "cmdk";
import { CornerDownLeft, House, LogOut, MonitorSmartphone, Moon, Search, Sun } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { sair, useAcesso } from "@/lib/acesso";
import { useTema } from "@/lib/tema";
import { cn } from "@/lib/utils";

const ITEM = cn(
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 texto-body text-foreground fluido",
  "data-[selected=true]:bg-muted [&_svg]:size-icone-md [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
);
const GRUPO =
  "px-2 pt-3 [&_[cmdk-group-heading]]:px-1 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:texto-rotulo [&_[cmdk-group-heading]]:text-muted-foreground";

const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");

/**
 * Critério da busca: começo de palavra vale mais que trecho no meio; descrição
 * conta menos; sem diferenciar acentos. ("fresa" acha Fresa antes de Facilities.)
 */
function filtrar(valor: string, busca: string, palavrasChave?: string[]): number {
  const termos = semAcento(busca).split(/\s+/).filter(Boolean);
  if (!termos.length) return 1;
  const v = semAcento(valor);
  const extra = semAcento((palavrasChave ?? []).join(" "));
  let nota = 0;
  for (const t of termos) {
    if (new RegExp(`(^|\\s|/)${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(v)) nota += 1;
    else if (v.includes(t)) nota += 0.6;
    else if (extra.includes(t)) nota += 0.3;
    else return 0;
  }
  return nota / termos.length;
}

/** Abre a busca com Ctrl+K (Windows) ou ⌘K (Mac), de qualquer tela logada. */
export function useAtalhoBusca(abrir: () => void) {
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        abrir();
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [abrir]);
}

/**
 * Busca universal: vai direto a qualquer módulo ou seção liberada e executa
 * ações rápidas. Nas próximas etapas recebe S.O.D., pedidos e clientes.
 */
export function BuscaUniversal({
  aberta,
  aoMudar,
}: {
  aberta: boolean;
  aoMudar: (aberta: boolean) => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { modulosLiberados, pode } = useAcesso();
  const { tema, alternar } = useTema();
  const [termo, setTermo] = useState("");

  useEffect(() => {
    if (!aberta) setTermo("");
  }, [aberta]);

  function ir(fn: () => unknown) {
    aoMudar(false);
    void fn();
  }

  return (
    <Dialog open={aberta} onOpenChange={aoMudar}>
      <DialogContent className="top-[18vh] translate-y-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Busca universal</DialogTitle>
        <DialogDescription className="sr-only">
          Digite o nome de um módulo, seção ou ação.
        </DialogDescription>
        <Command label="Busca universal" loop filter={filtrar}>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <Search aria-hidden className="size-icone-md text-muted-foreground" />
            <Command.Input
              value={termo}
              onValueChange={setTermo}
              placeholder="Ir para… (módulo, seção ou ação)"
              className="h-14 flex-1 bg-transparent texto-body-lg text-foreground outline-none placeholder:text-muted-foreground focus-visible:shadow-none"
            />
            <kbd className="rounded-sm border border-border px-2 py-0.5 texto-small text-muted-foreground">
              Esc
            </kbd>
          </div>
          <Command.List className="max-h-[min(60vh,28rem)] overflow-y-auto pb-2">
            <Command.Empty className="px-4 py-10 text-center text-muted-foreground">
              Nada encontrado para “{termo}”.
            </Command.Empty>

            <Command.Group heading="Ações" className={GRUPO}>
              <Command.Item className={ITEM} onSelect={() => ir(() => navigate({ to: "/hub" }))}>
                <House aria-hidden />
                Ir para o início
              </Command.Item>
              {pode("producao") ? (
                <Command.Item
                  className={ITEM}
                  onSelect={() => ir(() => navigate({ to: "/terminal" }))}
                >
                  <MonitorSmartphone aria-hidden />
                  Abrir terminal de apontamento
                </Command.Item>
              ) : null}
              <Command.Item className={ITEM} onSelect={() => ir(alternar)}>
                {tema === "escuro" ? <Sun aria-hidden /> : <Moon aria-hidden />}
                {tema === "escuro" ? "Usar fundo branco" : "Usar fundo preto"}
              </Command.Item>
              <Command.Item
                className={ITEM}
                keywords={["logout", "sair"]}
                onSelect={() =>
                  ir(async () => {
                    await sair();
                    queryClient.clear();
                    await navigate({ to: "/login" });
                  })
                }
              >
                <LogOut aria-hidden />
                Sair do sistema
              </Command.Item>
            </Command.Group>

            {modulosLiberados.map((m) => {
              const Icone = m.icone;
              return (
                <Command.Group key={m.slug} heading={m.nome} className={GRUPO}>
                  {m.secoes.map((s) => (
                    <Command.Item
                      key={s.slug}
                      value={`${m.nome} ${s.nome}`}
                      keywords={[s.descricao]}
                      className={ITEM}
                      onSelect={() =>
                        ir(() =>
                          navigate({
                            to: "/$modulo/$secao",
                            params: { modulo: m.slug, secao: s.slug },
                          }),
                        )
                      }
                    >
                      <Icone aria-hidden />
                      <span className="flex-1 truncate">{s.nome}</span>
                      <span className="truncate texto-small text-muted-foreground">{m.nome}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              );
            })}
          </Command.List>
          <div className="flex items-center justify-end gap-4 border-t border-border px-4 py-2 texto-small text-muted-foreground">
            <span className="flex items-center gap-1">
              <kbd className="rounded-sm border border-border px-1.5">↑</kbd>
              <kbd className="rounded-sm border border-border px-1.5">↓</kbd>
              navegar
            </span>
            <span className="flex items-center gap-1">
              <CornerDownLeft aria-hidden className="size-icone-sm" />
              abrir
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
