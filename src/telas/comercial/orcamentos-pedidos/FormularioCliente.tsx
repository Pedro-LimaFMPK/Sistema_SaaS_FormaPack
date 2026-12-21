import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Search } from "lucide-react";
import { SeletorRepresentante } from "@/components/cadastros/SeletorRepresentante";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { formatCNPJ } from "@/lib/s1/client-mapping";
import { nextClientCodeFn, searchClientsFn, type ClientRecord } from "@/lib/s1/clients.functions";
import { emptyClient, type ClientData } from "@/lib/s1/requests";
import { cn } from "@/lib/utils";
import { Rotulado } from "./comum";

/**
 * Porte de S1 ClientForm: "Buscar Cliente Cadastrado" ou "Novo Cliente".
 * Campos que vieram preenchidos do cadastro ficam travados; os vazios podem ser
 * completados e vão para o cadastro ao salvar (syncClientMasterFn).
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

export function FormularioCliente({
  value,
  onChange,
  disabled,
}: {
  value: ClientData;
  onChange: (c: ClientData) => void;
  disabled?: boolean;
}) {
  const [modo, setModo] = useState<Modo>(value.clienteId || !value.name ? "busca" : "novo");
  const [mestre, setMestre] = useState<ClientRecord | null>(null);
  const [busca, setBusca] = useState("");
  const [sugestoes, setSugestoes] = useState<ClientRecord[]>([]);
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [proximoCodigo, setProximoCodigo] = useState("");
  const caixa = useRef<HTMLDivElement>(null);

  const set = <K extends keyof ClientData>(k: K, v: ClientData[K]) =>
    onChange({ ...value, [k]: v });

  useEffect(() => {
    const q = busca.trim();
    if (modo !== "busca" || q.length < 2) {
      setSugestoes([]);
      return;
    }
    const t = setTimeout(() => {
      setCarregando(true);
      searchClientsFn({ data: { query: q } })
        .then(setSugestoes)
        .catch(() => setSugestoes([]))
        .finally(() => setCarregando(false));
    }, 200);
    return () => clearTimeout(t);
  }, [busca, modo]);

  useEffect(() => {
    if (modo !== "novo" || disabled) return;
    nextClientCodeFn()
      .then(setProximoCodigo)
      .catch(() => setProximoCodigo(""));
  }, [modo, disabled]);

  useEffect(() => {
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  const trocarModo = (m: Modo) => {
    if (m === modo) return;
    setModo(m);
    setMestre(null);
    setBusca("");
    onChange(emptyClient());
  };

  const escolher = (c: ClientRecord) => {
    const { id, ...resto } = c;
    setMestre(c);
    const limpo = Object.fromEntries(
      Object.entries(resto).map(([k, v]) => [k, vazio(v) && k !== "comissao" ? "" : v]),
    );
    onChange({ ...emptyClient(), ...limpo, clienteId: id });
    setBusca("");
    setAberto(false);
  };

  const travado = (k: keyof ClientData) => modo === "busca" && !!mestre && !vazio(mestre[k]);
  const campo = (k: keyof ClientData, placeholder?: string, type = "text") => (
    <Input
      type={type}
      disabled={disabled}
      readOnly={travado(k)}
      className={cn(travado(k) && "bg-muted text-muted-foreground")}
      value={String(value[k] ?? "")}
      onChange={(e) => set(k, e.target.value as never)}
      placeholder={placeholder}
    />
  );

  const vinculado = modo === "busca" && !!value.clienteId;
  const mostrar = modo === "novo" || vinculado || (disabled && !!value.name);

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
                "rounded-sm px-3 py-1.5 texto-small peso-medio fluido",
                modo === m
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {rotulo}
            </button>
          ))}
        </div>
      ) : null}

      {modo === "busca" && !disabled ? (
        <div className="relative" ref={caixa}>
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
            aria-label="Buscar cliente"
          />
          {carregando ? (
            <LoaderCircle
              aria-hidden
              className="absolute top-1/2 right-3 size-icone-sm -translate-y-1/2 animate-spin text-muted-foreground"
            />
          ) : null}
          {aberto && busca.trim().length >= 2 ? (
            <ul className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-md border border-border bg-popover shadow-lg">
              {sugestoes.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => escolher(c)}
                    className="block w-full px-3 py-2 text-left hover:bg-muted"
                  >
                    {c.codigoCliente ? (
                      <span className="mr-2 texto-codigo text-primary">[{c.codigoCliente}]</span>
                    ) : null}
                    <span className="peso-medio uppercase">{c.nomeFantasia || c.name}</span>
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
              {!carregando && sugestoes.length === 0 ? (
                <li className="px-3 py-3 texto-small text-muted-foreground">
                  Nenhum cliente encontrado. Use "Novo cliente" para cadastrar.
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}

      {mostrar ? (
        <>
          {vinculado && mestre ? (
            <p className="texto-small text-muted-foreground">
              Campos em cinza vêm do cadastro. Os campos em branco podem ser completados e serão
              gravados no cadastro do cliente ao salvar.
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Rotulado rotulo="Código do cliente">
              <Input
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
            </Rotulado>
            <Rotulado rotulo="Nome fantasia / cliente">{campo("nomeFantasia", "Marca")}</Rotulado>
            <Rotulado rotulo="Razão social">{campo("name", "Razão social")}</Rotulado>
            <Rotulado rotulo="CNPJ">
              <Input
                disabled={disabled}
                readOnly={travado("cnpj")}
                className={cn(travado("cnpj") && "bg-muted text-muted-foreground")}
                inputMode="numeric"
                value={formatCNPJ(value.cnpj)}
                onChange={(e) => set("cnpj", formatCNPJ(e.target.value))}
                placeholder="00.000.000/0000-00"
              />
            </Rotulado>
            <Rotulado rotulo="Inscrição estadual">{campo("inscricaoEstadual")}</Rotulado>
            <Rotulado rotulo="Representante">
              <SeletorRepresentante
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
            </Rotulado>
            <Rotulado rotulo="Condição de pagamento">
              {campo("condicaoPagamento", "Ex.: 30/60/90 dias")}
            </Rotulado>
            <Rotulado rotulo="Faturamento">
              {campo("faturamento", "Nota de venda ou romaneio")}
            </Rotulado>
            <Rotulado rotulo="Estado de faturamento (UF)">
              <SelectNativo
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
            </Rotulado>
            <Rotulado rotulo="Comissão (%)">{campo("comissao", "Ex.: 5", "number")}</Rotulado>
            <Rotulado rotulo="Endereço fiscal" className="sm:col-span-2">
              {campo("address", "Rua, número, cidade/UF")}
            </Rotulado>
            <Rotulado rotulo="Endereço de entrega" className="sm:col-span-2">
              {campo("enderecoEntrega", "Se diferente do fiscal")}
            </Rotulado>
            <Rotulado rotulo="E-mails (NF-e / cobrança)" className="sm:col-span-2">
              {campo("email", "Um ou mais e-mails")}
            </Rotulado>
          </div>
        </>
      ) : null}
    </div>
  );
}
