import { Navigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useAcesso } from "@/lib/acesso";
import type { ModuloSlug } from "@/lib/modulos";

/** Tela de módulo não liberado nunca é desenhada: o usuário volta ao HUB. */
export function ExigeModulo({ modulo, children }: { modulo: ModuloSlug; children: ReactNode }) {
  const { pode } = useAcesso();
  if (!pode(modulo)) return <Navigate to="/hub" replace />;
  return <>{children}</>;
}
