import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { SeletorRepresentante } from "@/components/cadastros/SeletorRepresentante";
import { Label } from "@/components/ui/label";
import { SelectNativo } from "@/components/ui/select-nativo";
import { formatCNPJ } from "@/lib/s1/client-mapping";
import { nextClientCodeFn, searchClientsFn, type ClientRecord } from "@/lib/s1/clients.functions";
import { emptyClient, type ClientData } from "@/lib/s1/requests";
import { cn } from "@/lib/utils";

/**
 * Porte de S1 ClientForm: "Buscar Cliente Cadastrado" ou "Novo Cliente".
 * Campos que vieram preenchidos do cadastro ficam travados; os vazios podem ser
 * completados e vão para o cadastro ao salvar a S.O.D.
 */
type Modo = "busca" | "novo";

const UFS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
];

const vazio = (v: unknown) =>
  ["", "0", "nan", "null"].includes(
    String(v ?? "")
      .trim()
      .toLowerCase(),
  );

function Campo({
  rotulo,
  largo,
  children,
  id,
}: {
  rotulo: string;
  largo?: boolean;
  children: ReactNode;
  id: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1", largo && "sm:col-span-2")}>
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
    </div>
  );
}

export function ClientForm({
  value,
  onChange,
  disabled,
}: {
  value: ClientData;
  onChange: (next: ClientData) => void;
  disabled?: boolean;
}) {
  const base = useId();
  const [modo, setModo] = useState<Modo>(value.clienteId || !value.name ? "busca" : "novo");
  const [master, setMaster] = useState<ClientRecord | null>(null);
  const [busca, setBusca] = useState("");
  const [sugestoes, setSugestoes] = useState<ClientRecord[]>([]);
  const [aberto, setAberto] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [proximoCodigo, setProximoCodigo] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const searchFn = useServerFn(searchClientsFn);
  const nextCodeFn = useServerFn(nextClientCodeFn);

  const set = <K extends keyof ClientData>(k: K, v: ClientData[K]) =>
    onChange({ ...value, [k]: v });

  useEffect(() => {
    const q = busca.trim();
    if (modo !== "busca" || q.length < 2) {
      setSugestoes([]);
      return;
    }
    const t = setTimeout(() => {
      setBuscando(true);
      searchFn({ data: { query: q } })
        .then(setSugestoes)
        .catch(() => setSugestoes([]))
        .finally(() => setBuscando(false));
    }, 200);
    return () => clearTimeout(t);
  }, [busca, modo, searchFn]);

  useEffect(() => {
    if (modo !== "novo" || disabled) return;
    nextCodeFn()
      .then(setProximoCodigo)
      .catch(() => setProximoCodigo(""));
  }, [modo, disabled, nextCodeFn]);

  useEffect(() => {
    const fora = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  function trocarModo(m: Modo) {
    if (m === modo) return;
    setModo(m);
    setMaster(null);
    setBusca("");
    onChange(emptyClient());
  }

  function escolher(c: ClientRecord) {
    const { id, ...rest } = c;
    setMaster(c);
    const limpo = Object.fromEntries(
      Object.entries(rest).map(([k, v]) => [k, vazio(v) && k !== "comissao" ? "" : v]),
    );
    onChange({ ...emptyClient(), ...limpo, clienteId: id });
    setBusca("");
    setAberto(false);
  }

  const travado = (k: keyof ClientData) => modo === "busca" && !!master && !vazio(master[k]);

  const campo = (k: keyof ClientData, placeholder?: string, type = "text") => (
    <Input
      id={`${base}-${k}`}
      type={type}
      disabled={disabled}
      readOnly={travado(k)}
      className={travado(k) ? "bg-muted text-muted-foreground" : undefined}
      value={String(value[k] ?? "")}
      onChange={(e) => set(k, e.target.value as never)}
      placeholder={placeholder}
    />
  );

  const vinculado = modo === "busca" && !!value.clienteId;
  const mostrarCampos = modo === "novo" || vinculado || (disabled && !!value.name);

  return (
    <div className="flex flex-col gap-4">
      {!disabled ? (
        <div
          role="radiogroup"
          aria-label="Tipo de cliente"
          className="inline-flex w-fit rounded-md border border-border bg-muted p-1"
        >
          {(
            [
              ["busca", "Buscar cliente cadastrado"],
              ["novo", "Novo cliente"],
            ] as const
          ).map(([m, rotulo]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={modo === m}
              onClick={() => trocarModo(m)}
              className={cn(
                "flex min-h-8 items-center gap-2 rounded-sm px-3 texto-small fluido",
                modo === m
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-3.5 rounded-full border-2",
                  modo === m ? "border-primary bg-secondary" : "border-muted-foreground",
                )}
              />
              {rotulo}
            </button>
          ))}
        </div>
      ) : null}

      {modo === "busca" && !disabled ? (
        <div className="relative" ref={wrapRef}>
          <label className="relative block">
            <span className="sr-only">Buscar cliente</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
            />
            <Input
              className="pl-9"
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setAberto(true);
              }}
              onFocus={() => setAberto(true)}
              placeholder={
                vinculado
                  ? "Trocar cliente: código, nome fantasia, razão social ou CNPJ"
                  : "Buscar por código, nome fantasia, razão social ou CNPJ"
              }
              autoComplete="off"
            />
            {buscando ? (
              <LoaderCircle
                aria-hidden
                className="absolute top-1/2 right-3 size-icone-sm -translate-y-1/2 animate-spin text-muted-foreground"
              />
            ) : null}
          </label>
          {aberto && busca.trim().length >= 2 ? (
            <ul className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-md border border-border bg-popover shadow-lg">
              {sugestoes.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => escolher(c)}
                    className="block w-full px-3 py-2 text-left fluido hover:bg-muted"
                  >
                    {c.codigoCliente ? (
                      <span className="mr-2 rounded-sm bg-secondary px-1.5 py-0.5 texto-codigo text-secondary-foreground">
                        [{c.codigoCliente}]
                      </span>
                    ) : null}
                    <span className="peso-titulo uppercase">{c.nomeFantasia || c.name}</span>
                    <span className="block texto-small text-muted-foreground">
                      {[
                        c.nomeFantasia && c.name !== c.nomeFantasia ? c.name : "",
                        c.cnpj ? `CNPJ ${formatCNPJ(c.cnpj)}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
              {!buscando && sugestoes.length === 0 ? (
                <li className="px-3 py-3 texto-small text-muted-foreground">
                  Nenhum cliente encontrado. Use "Novo cliente" para cadastrar.
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}

      {mostrarCampos ? (
        <>
          {vinculado && master ? (
            <p className="texto-small text-muted-foreground">
              Campos em cinza vêm do cadastro. Os campos em branco podem ser completados e serão
              gravados no cadastro do cliente ao salvar.
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Código do cliente" id={`${base}-codigo`}>
              <Input
                id={`${base}-codigo`}
                readOnly
                className="bg-muted text-muted-foreground"
                value={
                  modo === "novo" && !value.clienteId
                    ? proximoCodigo
                      ? `${proximoCodigo} (previsto)`
                      : "Gerado ao salvar"
                    : (value.codigoCliente ?? "")
                }
              />
            </Campo>
            <Campo rotulo="Nome fantasia / cliente" id={`${base}-nomeFantasia`}>
              {campo("nomeFantasia", "Marca")}
            </Campo>
            <Campo rotulo="Razão social" id={`${base}-name`}>
              {campo("name", "Razão social")}
            </Campo>
            <Campo rotulo="CNPJ" id={`${base}-cnpj`}>
              <Input
                id={`${base}-cnpj`}
                disabled={disabled}
                readOnly={travado("cnpj")}
                className={travado("cnpj") ? "bg-muted text-muted-foreground" : undefined}
                inputMode="numeric"
                value={formatCNPJ(value.cnpj)}
                onChange={(e) => set("cnpj", formatCNPJ(e.target.value))}
                placeholder="00.000.000/0000-00"
              />
            </Campo>
            <Campo rotulo="Inscrição estadual" id={`${base}-inscricaoEstadual`}>
              {campo("inscricaoEstadual")}
            </Campo>
            <Campo rotulo="Representante" id={`${base}-representante`}>
              <SeletorRepresentante
                id={`${base}-representante`}
                valorId={value.representanteId}
                nome={value.representante}
                disabled={disabled || travado("representante")}
                aoMudar={(rep) =>
                  onChange({
                    ...value,
                    representante: rep.nome,
                    representanteId: rep.id ?? undefined,
                  })
                }
              />
            </Campo>
            <Campo rotulo="Condição de pagamento" id={`${base}-condicaoPagamento`}>
              {campo("condicaoPagamento", "Ex: 30/60/90 dias")}
            </Campo>
            <Campo rotulo="Faturamento" id={`${base}-faturamento`}>
              {campo("faturamento", "CNPJ/local de faturamento")}
            </Campo>
            <Campo rotulo="Estado de faturamento (UF)" id={`${base}-uf`}>
              <SelectNativo
                id={`${base}-uf`}
                disabled={disabled || travado("estadoFaturamento")}
                value={value.estadoFaturamento ?? ""}
                onChange={(e) => set("estadoFaturamento", e.target.value)}
              >
                <option value="">Selecione…</option>
                {UFS.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </SelectNativo>
            </Campo>
            <Campo rotulo="Comissão (%)" id={`${base}-comissao`}>
              {campo("comissao", "Ex: 5", "number")}
            </Campo>
            <Campo rotulo="Endereço fiscal" largo id={`${base}-address`}>
              {campo("address", "Rua, número, cidade/UF")}
            </Campo>
            <Campo rotulo="Endereço de entrega" largo id={`${base}-enderecoEntrega`}>
              {campo("enderecoEntrega", "Se diferente do fiscal")}
            </Campo>
            <Campo rotulo="E-mails (NFe / cobrança)" largo id={`${base}-email`}>
              {campo("email", "Um ou mais e-mails")}
            </Campo>
          </div>
        </>
      ) : null}
    </div>
  );
}
