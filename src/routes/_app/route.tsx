import { useCallback, useEffect, useState } from "react";
import { Outlet, createFileRoute, redirect, useRouterState } from "@tanstack/react-router";
import { BuscaUniversal, useAtalhoBusca } from "@/components/layout/BuscaUniversal";
import { Sidebar } from "@/components/layout/Sidebar";
import { TelaCarregando } from "@/components/layout/TelaCarregando";
import { Topo } from "@/components/layout/Topo";
import { temSessao, useAcesso } from "@/lib/acesso";
import { aplicarTema, temaSalvo } from "@/lib/tema";
import { cn } from "@/lib/utils";

/** Área logada do escritório: exige sessão, desenha barra lateral e topo. */
export const Route = createFileRoute("/_app")({
  ssr: false,
  beforeLoad: async () => {
    if (!(await temSessao())) throw redirect({ to: "/login" });
  },
  pendingComponent: TelaCarregando,
  pendingMs: 0,
  component: AreaLogada,
});

function AreaLogada() {
  const { carregando, erro, acesso } = useAcesso();
  const caminho = useRouterState({ select: (s) => s.location.pathname });
  // A faixa da transição parte quando a tela nova é desenhada (rota resolvida),
  // no mesmo instante da View Transition.
  const telaDesenhada = useRouterState({
    select: (s) => s.resolvedLocation?.pathname ?? s.location.pathname,
  });
  const [menuAberto, setMenuAberto] = useState(false);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const abrirBusca = useCallback(() => setBuscaAberta(true), []);
  useAtalhoBusca(abrirBusca);

  // Volta ao tema escolhido ao sair do terminal (que força o claro).
  useEffect(() => aplicarTema(temaSalvo(), false), []);
  useEffect(() => setMenuAberto(false), [caminho]);

  if (carregando) return <TelaCarregando />;
  if (erro || (acesso && !acesso.ativo)) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center">
        <p className="max-w-md">
          {erro
            ? "Não foi possível carregar seu acesso. Recarregue a página; se continuar, avise o administrador."
            : "Seu usuário está inativo. Fale com o administrador do sistema."}
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar className="hidden md:flex" />
      {menuAberto ? (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <Sidebar className="shadow-lg" />
          <button
            type="button"
            aria-label="Fechar menu"
            className="flex-1 bg-sidebar opacity-60"
            onClick={() => setMenuAberto(false)}
          />
        </div>
      ) : null}
      <div className={cn("flex min-w-0 flex-1 flex-col")}>
        <Topo onAbrirMenu={() => setMenuAberto(true)} onAbrirBusca={abrirBusca} />
        <main className="tela-conteudo relative flex-1 overflow-y-auto">
          {/* Faixa que atravessa a área de conteúdo a cada troca de tela */}
          <span key={telaDesenhada} aria-hidden className="varredura" />
          <Outlet />
        </main>
      </div>
      <BuscaUniversal aberta={buscaAberta} aoMudar={setBuscaAberta} />
    </div>
  );
}
