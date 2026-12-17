import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-alvo-toque w-full rounded-md border border-input bg-card px-3 texto-body text-foreground fluido",
        "hover:border-foreground focus-visible:border-ring",
        "placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-45",
        "aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}
