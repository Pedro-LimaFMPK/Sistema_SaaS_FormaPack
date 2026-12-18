import { cn } from "@/lib/utils";

/**
 * As três faixas paralelas a 30° do símbolo da marca (a caixa em isometria),
 * usadas como indicador de carregamento e como desenho dos estados vazios.
 * `animado`: as faixas se acendem em sequência, como a caixa sendo montada.
 */
export function Faixas({
  animado = true,
  tamanho = "md",
  className,
  rotulo = "Carregando",
}: {
  animado?: boolean;
  tamanho?: "sm" | "md" | "lg";
  className?: string;
  rotulo?: string;
}) {
  return (
    <span
      role={animado ? "status" : undefined}
      aria-label={animado ? rotulo : undefined}
      aria-hidden={animado ? undefined : true}
      className={cn("faixas", `faixas-${tamanho}`, animado && "faixas-animadas", className)}
    >
      <i />
      <i />
      <i />
    </span>
  );
}
