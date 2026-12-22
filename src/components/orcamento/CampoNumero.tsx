import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const formatos = new Map<number, Intl.NumberFormat>();
/** Número no padrão brasileiro: 1.234,56. */
export function fmt(v: unknown, casas = 2): string {
  let f = formatos.get(casas);
  if (!f) {
    f = new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: casas,
      maximumFractionDigits: casas,
    });
    formatos.set(casas, f);
  }
  const x = Number(v);
  return f.format(Number.isFinite(x) ? x : 0);
}

/** "1.234,56", "1234,56", "1234.56" ou "30.000" (milhar) → número; vazio → 0. */
export function lerNumero(texto: string, inteiro = false): number {
  let t = String(texto ?? "")
    .trim()
    .replace(/\s/g, "");
  if (!t) return 0;
  if (inteiro)
    return (
      Number(
        t
          .replace(/[.,](?=\d{3}(\D|$))/g, "")
          .replace(",", ".")
          .split(".")[0],
      ) || 0
    );
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Campo de número: digita livre, mostra formatado ao sair. Avisa a mudança só ao
 * sair do campo ou com Enter (o recálculo acontece uma vez por campo).
 */
export function CampoNumero({
  valor,
  aoMudar,
  casas = 2,
  inteiro = false,
  vazioSeZero = false,
  className,
  ...props
}: {
  valor: unknown;
  aoMudar: (v: number) => void;
  casas?: number;
  inteiro?: boolean;
  vazioSeZero?: boolean;
} & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const mostrar = (v: unknown) => (vazioSeZero && !Number(v) ? "" : fmt(v, inteiro ? 0 : casas));
  const [texto, setTexto] = useState(() => mostrar(valor));
  const [editando, setEditando] = useState(false);
  useEffect(() => {
    if (!editando) setTexto(mostrar(valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor, editando, casas, inteiro]);
  const confirmar = () => {
    setEditando(false);
    const v = lerNumero(texto, inteiro);
    if (v !== Number(valor ?? 0)) aoMudar(v);
    else setTexto(mostrar(valor));
  };
  return (
    <Input
      inputMode="decimal"
      autoComplete="off"
      className={cn("text-right tabular-nums", className)}
      value={texto}
      onFocus={(e) => {
        setEditando(true);
        e.currentTarget.select();
      }}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={confirmar}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          confirmar();
        }
      }}
      {...props}
    />
  );
}
