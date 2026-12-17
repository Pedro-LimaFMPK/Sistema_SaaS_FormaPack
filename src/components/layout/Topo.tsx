import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Menu, Moon, Sun, UserRound } from "lucide-react";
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
import { useTema } from "@/lib/tema";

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

export function Topo({ onAbrirMenu }: { onAbrirMenu: () => void }) {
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
    <header className="flex h-16 shrink-0 items-center gap-2 border-b border-border bg-background px-4 md:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={onAbrirMenu}
        aria-label="Abrir menu"
      >
        <Menu aria-hidden />
      </Button>
      <div className="flex-1" />
      <TrocaTema />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="gap-2 px-3">
            <UserRound aria-hidden />
            <span className="hidden max-w-48 truncate sm:inline">
              {acesso?.nome ?? acesso?.email ?? "Usuário"}
            </span>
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
