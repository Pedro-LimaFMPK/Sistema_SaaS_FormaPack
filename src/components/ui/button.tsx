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
    "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md border border-transparent",
    "texto-body peso-medio cursor-pointer fluido",
    "active:scale-98 disabled:pointer-events-none disabled:opacity-45",
    "[&_svg]:pointer-events-none [&_svg]:size-icone-sm [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-primary peso-titulo text-primary-foreground shadow-sm hover:-translate-y-px hover:bg-primary-hover hover:shadow-md",
        destaque:
          "bg-destaque peso-titulo text-destaque-foreground shadow-sm hover:-translate-y-px hover:brightness-95 hover:shadow-md",
        secondary: "bg-secondary text-secondary-foreground hover:brightness-97",
        outline: "border-border bg-card text-foreground hover:border-input hover:bg-muted",
        ghost: "bg-transparent text-foreground hover:bg-muted",
        destructive:
          "bg-destructive peso-titulo text-destructive-foreground shadow-sm hover:-translate-y-px hover:brightness-95 hover:shadow-md",
      },
      size: {
        default: "min-h-alvo-toque px-4",
        sm: "min-h-8 px-3 texto-small peso-medio",
        icon: "size-alvo-toque [&_svg]:size-icone-md",
        chao: "min-h-alvo-toque-chao rounded-lg px-8 texto-chao-botao [&_svg]:size-icone-chao",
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
