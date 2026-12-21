/**
 * Peças de interface usadas pelas telas portadas do S2 que o design system do
 * sistema novo ainda não tem como componente (seleção, caixa de marcação,
 * barra de progresso, confirmação). Mantêm a API dos componentes shadcn do
 * legado para o porte ficar fiel, mas desenham com os tokens do sistema novo:
 * a seleção é o `SelectNativo` (melhor no tablet) e a confirmação é o `Dialog`.
 */
import * as React from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { SelectNativo } from "@/components/ui/select-nativo";
import { cn } from "@/lib/utils";

/* --------------------------------- Seleção --------------------------------- */

type ItemProps = { value: string; children?: React.ReactNode; disabled?: boolean };
type TriggerProps = {
  className?: string;
  id?: string;
  "aria-label"?: string;
  children?: React.ReactNode;
};
type ValueProps = { placeholder?: string };

export function SelectItem(_props: ItemProps): React.ReactElement | null {
  return null;
}
export function SelectTrigger(_props: TriggerProps): React.ReactElement | null {
  return null;
}
export function SelectValue(_props: ValueProps): React.ReactElement | null {
  return null;
}
export function SelectContent(_props: { children?: React.ReactNode; className?: string }) {
  return null;
}

function textoDe(no: React.ReactNode): string {
  if (no == null || typeof no === "boolean") return "";
  if (typeof no === "string" || typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(textoDe).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(no)) return textoDe(no.props.children);
  return "";
}

function coletar(
  children: React.ReactNode,
  acc: { itens: ItemProps[]; gatilho?: TriggerProps; placeholder?: string },
) {
  React.Children.forEach(children, (filho) => {
    if (!React.isValidElement(filho)) return;
    if (filho.type === SelectItem) acc.itens.push(filho.props as ItemProps);
    else if (filho.type === SelectTrigger) {
      acc.gatilho = filho.props as TriggerProps;
      coletar((filho.props as TriggerProps).children, acc);
    } else if (filho.type === SelectValue) {
      acc.placeholder = (filho.props as ValueProps).placeholder;
    } else {
      const p = filho.props as { children?: React.ReactNode };
      if (p.children) coletar(p.children, acc);
    }
  });
  return acc;
}

/** Seleção com a API do shadcn (Select/SelectTrigger/SelectItem), desenhada como select nativo. */
export function Select({
  value,
  onValueChange,
  disabled,
  children,
}: {
  value?: string;
  onValueChange?: (v: string) => void;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  const { itens, gatilho, placeholder } = coletar(children, { itens: [] });
  const temValor = value != null && itens.some((i) => i.value === value);
  return (
    <SelectNativo
      id={gatilho?.id}
      aria-label={gatilho?.["aria-label"]}
      className={gatilho?.className}
      value={temValor ? value : ""}
      disabled={disabled}
      onChange={(e) => onValueChange?.(e.target.value)}
    >
      {!temValor ? (
        <option value="" disabled>
          {placeholder ?? "Selecione"}
        </option>
      ) : null}
      {itens.map((i) => (
        <option key={i.value} value={i.value} disabled={i.disabled}>
          {textoDe(i.children)}
        </option>
      ))}
    </SelectNativo>
  );
}

/* ----------------------------- Marcação e progresso ----------------------------- */

/** Caixa de marcação nativa (aceita "indeterminate" como no shadcn). */
export function Checkbox({
  checked,
  onCheckedChange,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "checked" | "type"> & {
  checked?: boolean | "indeterminate";
  onCheckedChange?: (v: boolean) => void;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (ref.current) ref.current.indeterminate = checked === "indeterminate";
  }, [checked]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked === true}
      onChange={(e) => onCheckedChange?.(e.target.checked)}
      className={cn("size-4 cursor-pointer accent-primary disabled:cursor-default", className)}
      {...props}
    />
  );
}

/** Liga/desliga compacto (sem rótulo próprio; use com <Label>). */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  id,
  "aria-label": ariaLabel,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 cursor-pointer rounded-full fluido disabled:opacity-45",
        checked ? "bg-primary" : "bg-input",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow-sm fluido",
          checked && "translate-x-5",
        )}
      />
    </button>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div className="h-full bg-primary fluido" style={{ width: `${v}%` }} />
    </div>
  );
}

/* --------------------------------- Confirmação --------------------------------- */

export function AlertDialog({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {children}
    </Dialog>
  );
}
export function AlertDialogContent({ children }: { children: React.ReactNode }) {
  return <DialogContent className="w-[min(92vw,32rem)] p-6">{children}</DialogContent>;
}
export function AlertDialogHeader({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-2">{children}</div>;
}
export function AlertDialogTitle({ children }: { children: React.ReactNode }) {
  return <DialogTitle className="texto-h3">{children}</DialogTitle>;
}
export function AlertDialogDescription({ children }: { children: React.ReactNode }) {
  return <DialogDescription className="text-muted-foreground">{children}</DialogDescription>;
}
export function AlertDialogFooter({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 flex flex-wrap justify-end gap-2">{children}</div>;
}
export function AlertDialogCancel(props: ButtonProps) {
  return (
    <DialogClose asChild>
      <Button type="button" variant="outline" {...props} />
    </DialogClose>
  );
}
export function AlertDialogAction(props: ButtonProps) {
  return <Button type="button" {...props} />;
}

/* ---------------------------------- Diálogo ---------------------------------- */

export { Dialog } from "@/components/ui/dialog";

/** Conteúdo de diálogo com o respiro e a rolagem do design system. */
export function DialogoConteudo({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DialogContent>) {
  return (
    <DialogContent className={cn("max-h-[90vh] overflow-y-auto p-6", className)} {...props}>
      {children}
    </DialogContent>
  );
}
export function DialogHeader({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("mb-4 flex flex-col gap-1", className)}>{children}</div>;
}
export function DialogFooter({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("mt-6 flex flex-wrap justify-end gap-2", className)}>{children}</div>;
}
export function DialogoTitulo({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <DialogTitle className={cn("texto-h3", className)}>{children}</DialogTitle>;
}
export function DialogoDescricao({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <DialogDescription className={cn("texto-small text-muted-foreground", className)}>
      {children}
    </DialogDescription>
  );
}
