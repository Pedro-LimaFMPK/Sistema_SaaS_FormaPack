import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Button do design system (design-system/components/Button).
 * Uma ação `primary` por tela; `destaque` para criar e para "Ler QR Code".
 * Rótulo começa com verbo, em caixa de frase.
 */
export const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border border-transparent",
    "texto-body cursor-pointer transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-45",
    "[&_svg]:pointer-events-none [&_svg]:size-icone-md [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary: "bg-primary font-bold text-primary-foreground hover:bg-primary-hover",
        destaque: "bg-destaque font-bold text-destaque-foreground hover:brightness-95",
        secondary: "bg-secondary text-secondary-foreground hover:brightness-95",
        outline: "border-input bg-background text-foreground hover:bg-muted",
        ghost: "bg-transparent text-foreground hover:bg-muted",
        destructive: "bg-destructive font-bold text-destructive-foreground hover:brightness-95",
      },
      size: {
        default: "min-h-alvo-toque px-4",
        sm: "min-h-8 px-3 texto-small",
        icon: "size-alvo-toque",
        chao: "min-h-alvo-toque-chao rounded-lg px-8 texto-chao-botao",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
