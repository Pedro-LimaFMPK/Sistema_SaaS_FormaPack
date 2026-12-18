import { Faixas } from "@/components/ds/Faixas";
import { Logo } from "@/components/ds/Logo";

/** Tela neutra até a sessão e o acesso serem conhecidos (nada de menus antes disso). */
export function TelaCarregando() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-sidebar">
      <Logo variante="branca" className="h-12" />
      <Faixas tamanho="md" />
    </div>
  );
}
