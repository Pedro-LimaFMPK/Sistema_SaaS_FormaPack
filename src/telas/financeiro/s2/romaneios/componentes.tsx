/** Peças do romaneio (porte do S2): endereço com ViaCEP, busca de cliente e confirmação. */
import { useMemo, useState } from "react";
import { Check, Loader2, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  cnpjDigits,
  formatCep,
  formatCnpj,
  type Cliente,
  type EnderecoForm,
} from "@/lib/s2/gestao";
import { cn } from "@/lib/utils";

/** Endereço de entrega estruturado; o CEP preenche rua, bairro, cidade e UF (ViaCEP). */
export function AddressFields({
  value,
  onChange,
  disabled,
}: {
  value: EnderecoForm;
  onChange: (patch: Partial<EnderecoForm>) => void;
  disabled?: boolean;
}) {
  const [buscando, setBuscando] = useState(false);
  const [cepOk, setCepOk] = useState(false);

  async function buscarCep(raw: string) {
    const cep = raw.replace(/\D/g, "");
    if (cep.length !== 8) return setCepOk(false);
    setBuscando(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const json = (await res.json()) as Record<string, string> & { erro?: boolean };
      if (json.erro) {
        setCepOk(false);
        toast.error("CEP não encontrado.");
        return;
      }
      setCepOk(true);
      onChange({
        address: (json["logradouro"] ?? "").toUpperCase(),
        neighborhood: (json["bairro"] ?? "").toUpperCase(),
        city: (json["localidade"] ?? "").toUpperCase(),
        state: (json["uf"] ?? "").toUpperCase(),
      });
    } catch {
      setCepOk(false);
      toast.error("Não foi possível consultar o CEP.");
    } finally {
      setBuscando(false);
    }
  }

  const travado = disabled || cepOk;
  const campo = (
    id: keyof EnderecoForm,
    rotulo: string,
    col: string,
    opts: { travar?: boolean; maiusculas?: boolean; max?: number; placeholder?: string } = {},
  ) => (
    <div className={cn("flex flex-col gap-1", col)}>
      <Label htmlFor={`end-${id}`}>{rotulo}</Label>
      <Input
        id={`end-${id}`}
        value={value[id]}
        maxLength={opts.max}
        placeholder={opts.placeholder}
        disabled={opts.travar ? travado : disabled}
        className={opts.maiusculas ? "uppercase" : undefined}
        onChange={(e) =>
          onChange({ [id]: opts.maiusculas ? e.target.value.toUpperCase() : e.target.value })
        }
      />
    </div>
  );

  return (
    <div className="grid gap-3 sm:grid-cols-6">
      <div className="flex flex-col gap-1 sm:col-span-2">
        <Label htmlFor="end-cep">CEP</Label>
        <div className="relative">
          <Input
            id="end-cep"
            inputMode="numeric"
            placeholder="00000-000"
            value={value.cep}
            disabled={disabled}
            onChange={(e) => {
              const v = formatCep(e.target.value);
              onChange({ cep: v });
              void buscarCep(v);
            }}
          />
          {buscando ? (
            <Loader2
              aria-label="Buscando CEP"
              className="absolute top-1/2 right-2 size-icone-sm -translate-y-1/2 animate-spin text-muted-foreground"
            />
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-1 sm:col-span-4">
        <Label htmlFor="end-address" className="flex items-center gap-1">
          <MapPin aria-hidden className="size-icone-sm text-muted-foreground" /> Logradouro / rua
        </Label>
        <Input
          id="end-address"
          value={value.address}
          disabled={travado}
          className="uppercase"
          onChange={(e) => onChange({ address: e.target.value.toUpperCase() })}
        />
      </div>
      {campo("address_number", "Número *", "sm:col-span-1")}
      {campo("complement", "Complemento", "sm:col-span-2", { placeholder: "Ex.: Galpão B" })}
      {campo("neighborhood", "Bairro", "sm:col-span-3", { travar: true })}
      {campo("city", "Cidade", "sm:col-span-4", { travar: true })}
      {campo("state", "UF", "sm:col-span-2", { travar: true, maiusculas: true, max: 2 })}
    </div>
  );
}

/** Busca de cliente do cadastro mestre por nome fantasia, razão social ou CNPJ. */
export function ClientPicker({
  clientes,
  label,
  disabled,
  onSelect,
}: {
  clientes: Cliente[];
  label: string;
  disabled?: boolean;
  onSelect: (c: Cliente) => void;
}) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return clientes.slice(0, 50);
    const d = cnpjDigits(t);
    return clientes
      .filter(
        (c) =>
          c.razao_social.toLowerCase().includes(t) ||
          c.nome_fantasia.toLowerCase().includes(t) ||
          c.codigo.toLowerCase().includes(t) ||
          (d.length >= 3 && cnpjDigits(c.documento).includes(d)),
      )
      .slice(0, 50);
  }, [clientes, busca]);

  return (
    <div className="relative">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
      />
      <Input
        role="combobox"
        aria-expanded={aberto}
        aria-label="Buscar cliente"
        disabled={disabled}
        className="pl-9"
        placeholder={label || "Buscar cliente por nome, razão social ou CNPJ"}
        value={busca}
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 150)}
        onChange={(e) => {
          setBusca(e.target.value);
          setAberto(true);
        }}
      />
      {label && !busca ? (
        <p className="mt-1 texto-small text-muted-foreground">Selecionado: {label}</p>
      ) : null}
      {aberto && !disabled ? (
        <ul
          role="listbox"
          className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-md"
        >
          {lista.length === 0 ? (
            <li className="px-3 py-2 text-muted-foreground">
              Nenhum cliente encontrado. Cadastre em Cadastros → Clientes.
            </li>
          ) : (
            lista.map((c) => (
              <li key={c.id} role="option" aria-selected={label === c.razao_social}>
                <button
                  type="button"
                  className="flex w-full items-start gap-2 rounded-sm px-3 py-2 text-left hover:bg-muted"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onSelect(c);
                    setBusca("");
                    setAberto(false);
                  }}
                >
                  <Check
                    aria-hidden
                    className={cn(
                      "mt-1 size-icone-sm shrink-0",
                      label.startsWith(c.razao_social) ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block truncate peso-medio">
                      {c.nome_fantasia || c.razao_social}
                    </span>
                    <span className="block truncate texto-small text-muted-foreground">
                      {[
                        c.razao_social,
                        c.documento && formatCnpj(c.documento),
                        c.cidade && `${c.cidade}/${c.uf ?? ""}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}

export type ConfirmTarget = {
  label: string;
  title?: string;
  onConfirm: () => void | Promise<void>;
};

export function ConfirmDeleteDialog({
  target,
  onOpenChange,
}: {
  target: ConfirmTarget | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <DialogoConfirmar
      aberto={!!target}
      aoFechar={() => onOpenChange(false)}
      titulo={target?.title ?? "Deseja excluir este item?"}
      texto={target?.label ?? ""}
      rotulo="Sim, confirmar exclusão"
      aoConfirmar={() => void target?.onConfirm()}
    />
  );
}
