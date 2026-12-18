import * as React from "react";
import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      rows={2}
      className={cn(
        "w-full rounded-md border border-input bg-card px-3 py-2 texto-body text-foreground fluido",
        "placeholder:text-muted-foreground hover:border-foreground focus-visible:border-ring",
        "aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}
