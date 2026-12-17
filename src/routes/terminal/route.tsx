import { useEffect } from "react";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { TelaCarregando } from "@/components/layout/TelaCarregando";
import { temSessao } from "@/lib/acesso";
import { aplicarTema } from "@/lib/tema";

/**
 * Terminal de chão de fábrica: sem barra lateral e sempre no tema claro (D-018).
 * A classe `light` repõe os tokens claros mesmo se o escritório estiver no escuro.
 */
export const Route = createFileRoute("/terminal")({
  ssr: false,
  beforeLoad: async () => {
    if (!(await temSessao())) throw redirect({ to: "/login" });
  },
  pendingComponent: TelaCarregando,
  pendingMs: 0,
  component: Terminal,
});

function Terminal() {
  useEffect(() => aplicarTema("claro", false), []);
  return (
    <div className="light min-h-screen bg-background text-foreground">
      <Outlet />
    </div>
  );
}
