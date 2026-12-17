import { Logo } from "@/components/ds/Logo";

/** Tela neutra até a sessão e o acesso serem conhecidos (nada de menus antes disso). */
export function TelaCarregando() {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="flex min-h-screen items-center justify-center bg-sidebar"
    >
      <Logo variante="branca" className="h-12 animate-pulse" />
    </div>
  );
}
