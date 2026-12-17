import { cn } from "@/lib/utils";

type Variante = "colorida" | "branca" | "simbolo" | "simbolo-branco";

const ARQUIVO: Record<Variante, string> = {
  colorida: "/brand/formapack-logo.svg",
  branca: "/brand/formapack-logo-branco.svg",
  simbolo: "/brand/formapack-simbolo.svg",
  "simbolo-branco": "/brand/formapack-simbolo-branco.svg",
};

/** Logos de public/brand/ — usadas como estão, sem recolorir. Altura mínima 24px. */
export function Logo({
  variante = "colorida",
  className,
}: {
  variante?: Variante;
  className?: string;
}) {
  return (
    <img
      src={ARQUIVO[variante]}
      alt="Formapack"
      className={cn("h-7 w-auto select-none", className)}
      draggable={false}
    />
  );
}

/** Colorida no tema claro, branca no escuro. */
export function LogoTema({ className }: { className?: string }) {
  return (
    <>
      <Logo variante="colorida" className={cn("dark:hidden", className)} />
      <Logo variante="branca" className={cn("hidden dark:block", className)} />
    </>
  );
}
