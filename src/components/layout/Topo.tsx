import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, LogOut, Menu, Moon, Search, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ROTULO_PAPEL, sair, useAcesso } from "@/lib/acesso";
import { acharModulo, acharSecao } from "@/lib/modulos";
import { useTema } from "@/lib/tema";

function Trilha() {
  const caminho = useRouterState({ select: (s) => s.location.pathname });
  const [m, s] = caminho.split("/").filter(Boolean);
  const modulo = m ? acharModulo(m) : undefined;
  const secao = modulo && s ? acharSecao(modulo, s) : undefined;
  return (
    <nav aria-label="Você está em" className="flex min-w-0 items-center gap-1.5 texto-small">
      <Link to="/hub" className="text-muted-foreground no-underline fluido hover:text-foreground">
        Início
      </Link>
      {modulo ? (
        <>
          <ChevronRight aria-hidden className="size-icone-sm shrink-0 text-muted-foreground" />
          <Link
            to="/$modulo"
            params={{ modulo: modulo.slug }}
            className={
              secao
                ? "truncate text-muted-foreground no-underline fluido hover:text-foreground"
                : "truncate peso-medio text-foreground no-underline"
            }
          >
            {modulo.nome}
          </Link>
        </>
      ) : null}
      {secao ? (
        <>
          <ChevronRight aria-hidden className="size-icone-sm shrink-0 text-muted-foreground" />
          <span className="truncate peso-medio text-foreground">{secao.nome}</span>
        </>
      ) : null}
    </nav>
  );
}

function Iniciais({ nome }: { nome: string }) {
  const ini = nome
    .replace(/\(.*?\)/g, "")
    .split(/[^\p{L}]+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden
      className="grid size-8 place-items-center rounded-full bg-primary texto-small peso-titulo text-primary-foreground"
    >
      {ini}
    </span>
  );
}

export function TrocaTema() {
  const { tema, alternar } = useTema();
  const rotulo = tema === "escuro" ? "Usar fundo branco" : "Usar fundo preto";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" onClick={alternar} aria-label={rotulo}>
          {tema === "escuro" ? <Sun aria-hidden /> : <Moon aria-hidden />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{rotulo}</TooltipContent>
    </Tooltip>
  );
}

export function Topo({
  onAbrirMenu,
  onAbrirBusca,
}: {
  onAbrirMenu: () => void;
  onAbrirBusca: () => void;
}) {
  const { acesso } = useAcesso();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function sairDoSistema() {
    await sair();
    queryClient.clear();
    await navigate({ to: "/login" });
  }

  const papel = acesso?.papeis.includes("admin") ? "admin" : (acesso?.papeis[0] ?? null);

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-background px-4 md:px-8">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={onAbrirMenu}
        aria-label="Abrir menu"
      >
        <Menu aria-hidden />
      </Button>
      <div className="min-w-0 flex-1">
        <Trilha />
      </div>
      <button
        type="button"
        onClick={onAbrirBusca}
        className="hidden min-h-9 w-64 items-center gap-2 rounded-md border border-border bg-muted px-3 texto-small text-muted-foreground fluido hover:border-input hover:text-foreground md:flex"
      >
        <Search aria-hidden className="size-icone-sm" />
        <span className="flex-1 text-left">Buscar ou ir para…</span>
        <kbd className="rounded-sm border border-border bg-background px-1.5">Ctrl K</kbd>
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={onAbrirBusca}
        aria-label="Buscar"
      >
        <Search aria-hidden />
      </Button>
      <TrocaTema />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="gap-2 py-1 pr-2 pl-1">
            <Iniciais nome={acesso?.nome ?? acesso?.email ?? "U"} />
            <span className="hidden max-w-48 truncate sm:inline">
              {acesso?.nome ?? acesso?.email ?? "Usuário"}
            </span>
            <ChevronDown aria-hidden className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>
            <span className="block truncate text-foreground">{acesso?.email}</span>
            {papel ? <span className="block">{ROTULO_PAPEL[papel]}</span> : null}
            {acesso?.setor ? <span className="block">Setor: {acesso.setor}</span> : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={sairDoSistema}>
            <LogOut aria-hidden />
            Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
