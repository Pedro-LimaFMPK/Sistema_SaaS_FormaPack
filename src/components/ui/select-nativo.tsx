import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Select nativo com o visual dos campos (melhor no tablet e no celular). */
export function SelectNativo({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <span className={cn("relative block", className)}>
      <select
        className={cn(
          "h-alvo-toque w-full cursor-pointer appearance-none rounded-md border border-input bg-card pr-9 pl-3 texto-body text-foreground fluido",
          "hover:border-foreground focus-visible:border-ring aria-invalid:border-destructive",
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}
