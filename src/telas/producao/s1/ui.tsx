/**
 * Peças de interface usadas nas telas portadas do S1 (Produção) que o design
 * system ainda não tem como componente: cabeçalho e rodapé de diálogo, caixa
 * de seleção, abas simples, confirmação de exclusão e o selo de status da F8.
 */
import { createContext, useContext, useState, type ComponentProps, type ReactNode } from "react";
import { Check } from "lucide-react";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { normalizeF8Status } from "@/lib/s1/f8-status";
import { cn } from "@/lib/utils";

export function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-1 border-b border-border px-6 py-5", className)}
      {...props}
    />
  );
}

export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-wrap justify-end gap-2 border-t border-border px-6 py-4", className)}
      {...props}
    />
  );
}

export function Checkbox({
  checked,
  onCheckedChange,
  className,
  id,
  disabled,
  ...rest
}: {
  checked?: boolean;
  onCheckedChange?: (v: boolean) => void;
  className?: string;
  id?: string;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      id={id}
      aria-checked={!!checked}
      disabled={disabled}
      onClick={() => onCheckedChange?.(!checked)}
      className={cn(
        "grid size-5 shrink-0 cursor-pointer place-items-center rounded-sm border fluido disabled:cursor-default disabled:opacity-50",
        checked ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card",
        className,
      )}
      {...rest}
    >
      {checked ? <Check aria-hidden className="size-3.5" /> : null}
    </button>
  );
}

const AbasCtx = createContext<{ valor: string; mudar: (v: string) => void }>({
  valor: "",
  mudar: () => {},
});

export function Tabs({
  defaultValue,
  value,
  onValueChange,
  className,
  children,
}: {
  defaultValue?: string;
  value?: string;
  onValueChange?: (v: string) => void;
  className?: string;
  children: ReactNode;
}) {
  const [interno, setInterno] = useState(defaultValue ?? "");
  const valor = value ?? interno;
  const mudar = (v: string) => {
    setInterno(v);
    onValueChange?.(v);
  };
  return (
    <AbasCtx.Provider value={{ valor, mudar }}>
      <div className={className}>{children}</div>
    </AbasCtx.Provider>
  );
}

export function TabsList({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      role="tablist"
      className={cn("inline-flex flex-wrap items-center gap-1 rounded-md bg-muted p-1", className)}
      {...props}
    />
  );
}

export function TabsTrigger({
  value,
  className,
  ...props
}: ComponentProps<"button"> & { value: string }) {
  const { valor, mudar } = useContext(AbasCtx);
  const ativo = valor === value;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={ativo}
      onClick={() => mudar(value)}
      className={cn(
        "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-sm px-3 texto-small peso-medio fluido",
        ativo ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({
  value,
  className,
  ...props
}: ComponentProps<"div"> & { value: string }) {
  const { valor } = useContext(AbasCtx);
  if (valor !== value) return null;
  return <div role="tabpanel" className={className} {...props} />;
}

/** Confirmação de exclusão (porte de ConfirmDelete do S1). */
export function ConfirmDelete({
  open,
  onOpenChange,
  onConfirm,
  title = "Excluir",
  description = "Esta ação não pode ser desfeita.",
  confirmLabel = "Excluir",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onConfirm: () => void | Promise<void>;
  title?: string;
  description?: string;
  confirmLabel?: string;
}) {
  return (
    <DialogoConfirmar
      aberto={open}
      aoFechar={() => onOpenChange(false)}
      titulo={title}
      texto={description}
      rotulo={confirmLabel}
      aoConfirmar={() => {
        onOpenChange(false);
        void onConfirm();
      }}
    />
  );
}

const TOM_F8: Record<string, string> = {
  "Aguardando Fechamento": "bg-status-aguardando-bg text-status-aguardando-fg",
  "Em Pré-Impressão": "bg-status-producao-bg text-status-producao-fg",
  "Aguardando Aprovação": "bg-status-setup-bg text-status-setup-fg",
  "Aprovado (Liberado produção)": "bg-status-concluida-bg text-status-concluida-fg",
};

export function F8StatusBadge({
  status,
  className,
}: {
  status?: string | null;
  className?: string;
}) {
  const label = normalizeF8Status(status);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 texto-small peso-titulo uppercase",
        TOM_F8[label],
        className,
      )}
    >
      {label}
    </span>
  );
}

/** Caminho da ficha F8 (detalhe da Pré-Impressão). */
export function caminhoFicha(id: string, visao?: "client") {
  return `/producao/pre-impressao/${encodeURIComponent(id)}${visao ? "?view=client" : ""}`;
}
