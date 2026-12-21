import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, Pencil, Plus, Search, Trash2, Truck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoConfirmar, DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Interruptor } from "@/components/ds/Interruptor";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { useAcesso } from "@/lib/acesso";
import { exigirBanco, mensagemErro, textoErro } from "@/lib/gravacao";
import { logAudit } from "@/lib/s2/auditoria";
import {
  useMotoristas,
  useRecarregarS2,
  useSolicitacoesEntrega,
  useVeiculos,
} from "@/lib/s2/dados";
import {
  STATUS_EM_ROTA,
  buscarParaRota,
  cidadeUf,
  enderecoCurto,
  formatDate,
  maskPhone,
  type Motorista,
  type SolicitacaoEntrega,
  type Veiculo,
} from "@/lib/s2/logistica";
import type { PropsTela } from "@/telas/registro";
import { cn } from "@/lib/utils";
import { BlocoNumerado, Info } from "./comum";

type Aba = "rota" | "motoristas" | "veiculos";

/**
 * Porte de S2 /logistica/nova-rota (Fazer rota de entrega), do FleetManager e
 * das abas Motoristas e Veículos de /configuracoes.
 */
export default function TelaRotas({ modulo, secao }: PropsTela) {
  const [aba, setAba] = useState<Aba>("rota");
  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao="Programe a rota vinculando a solicitação comercial e mantenha a frota."
    >
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-border">
        <BotaoAba ativo={aba === "rota"} onClick={() => setAba("rota")}>
          <Truck aria-hidden className="size-icone-sm" /> Fazer rota de entrega
        </BotaoAba>
        <BotaoAba ativo={aba === "motoristas"} onClick={() => setAba("motoristas")}>
          <UserRound aria-hidden className="size-icone-sm" /> Motoristas
        </BotaoAba>
        <BotaoAba ativo={aba === "veiculos"} onClick={() => setAba("veiculos")}>
          <Truck aria-hidden className="size-icone-sm" /> Veículos
        </BotaoAba>
      </div>
      {aba === "rota" ? <NovaRota aoGerenciarFrota={() => setAba("motoristas")} /> : null}
      {aba === "motoristas" ? <CadastroFrota tipo="drivers" /> : null}
      {aba === "veiculos" ? <CadastroFrota tipo="vehicles" /> : null}
    </Pagina>
  );
}

export function BotaoAba({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={ativo}
      onClick={onClick}
      className={cn(
        "-mb-px inline-flex min-h-alvo-toque items-center gap-2 border-b-2 px-4 texto-body fluido",
        ativo
          ? "border-primary peso-titulo text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function NovaRota({ aoGerenciarFrota }: { aoGerenciarFrota: () => void }) {
  const navigate = useNavigate();
  const { data: solicitacoes = [] } = useSolicitacoesEntrega();
  const { data: motoristas = [] } = useMotoristas();
  const { data: veiculos = [] } = useVeiculos();
  const recarregar = useRecarregarS2();
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<SolicitacaoEntrega | null>(null);
  const [nf, setNf] = useState("");
  const [veiculo, setVeiculo] = useState("");
  const [motorista, setMotorista] = useState("");
  const [salvando, setSalvando] = useState(false);

  const resultados = useMemo(() => buscarParaRota(solicitacoes, busca), [solicitacoes, busca]);

  function selecionar(s: SolicitacaoEntrega) {
    setSelecionada(s);
    setBusca("");
    setNf(s.invoice_number ?? "");
    setVeiculo(s.vehicle_name ?? "");
    setMotorista(s.driver_name ?? "");
  }

  async function salvar() {
    if (!selecionada) return void toast.error("Selecione a solicitação comercial.");
    if (!veiculo || !motorista) return void toast.error("Informe o veículo e o motorista.");
    setSalvando(true);
    try {
      const { error } = await exigirBanco()
        .from("delivery_requests")
        .update({
          invoice_number: nf.trim() || null,
          vehicle_name: veiculo,
          driver_name: motorista,
          route_created_at: new Date().toISOString(),
          // Defeito 5.5: o S2 gravava "Em Trânsito" aqui; agora é o status único.
          status: STATUS_EM_ROTA,
        })
        .eq("id", selecionada.id);
      if (error) return void toast.error(mensagemErro(error));
      await recarregar();
      await logAudit(
        "EDITOU",
        `Rota de entrega: ${selecionada.client_name}`,
        [
          nf.trim() && `NF ${nf.trim()}`,
          `Veículo ${veiculo}`,
          `Motorista ${motorista}`,
          STATUS_EM_ROTA,
        ]
          .filter(Boolean)
          .join(" · "),
      );
      toast.success("Rota de entrega criada.");
      void navigate({ to: "/$modulo/$secao", params: { modulo: "expedicao", secao: "entregas" } });
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  // Veículos e motoristas como no S2 desta tela (todos, ativos ou não).
  // Mantém na lista o valor já gravado na solicitação, mesmo se não estiver no cadastro.
  const opcoesVeiculo = veiculos.map((v) => ({
    valor: v.name,
    rotulo: v.plate ? `${v.name} — ${v.plate}` : v.name,
  }));
  if (veiculo && !opcoesVeiculo.some((o) => o.valor === veiculo))
    opcoesVeiculo.unshift({ valor: veiculo, rotulo: veiculo });
  const opcoesMotorista = motoristas.map((m) => m.name);
  if (motorista && !opcoesMotorista.includes(motorista)) opcoesMotorista.unshift(motorista);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <BlocoNumerado
        passo={1}
        titulo="Vincular Solicitação Comercial"
        dica="Busque por cliente ou número do pedido comercial."
      >
        <div className="relative">
          <label className="relative block">
            <span className="sr-only">Buscar solicitação</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por Cliente ou Número do Pedido comercial"
              className="pl-9"
            />
          </label>
          {resultados.length > 0 ? (
            <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-md">
              {resultados.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => selecionar(s)}
                    className="w-full rounded-sm px-2 py-1.5 text-left hover:bg-muted"
                  >
                    <span className="peso-medio">{s.client_name}</span>
                    <span className="ml-2 texto-small text-muted-foreground">
                      {s.order_code ? `Pedido ${s.order_code}` : "Sem pedido"}
                      {s.city ? ` · ${s.city}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {selecionada ? (
          <div className="grid gap-3 rounded-md border border-border bg-muted p-4 sm:grid-cols-2">
            <Info rotulo="Cliente / Razão Social" valor={selecionada.client_name} />
            <Info rotulo="Nome Fantasia" valor={selecionada.trade_name} />
            <Info rotulo="Endereço de entrega" valor={enderecoCurto(selecionada)} />
            <Info rotulo="Cidade / UF" valor={cidadeUf(selecionada)} />
            <Info rotulo="Contato" valor={selecionada.contact} />
            <Info rotulo="Telefone" valor={selecionada.phone} />
            <Info rotulo="Data prevista de entrega" valor={formatDate(selecionada.delivery_date)} />
            <Info rotulo="Turno previsto" valor={selecionada.delivery_window} />
          </div>
        ) : null}
      </BlocoNumerado>

      <BlocoNumerado
        passo={2}
        titulo="Dados da Logística"
        dica="Informe nota fiscal, veículo e motorista da rota."
      >
        <div className="grid gap-4 md:grid-cols-3">
          <Field id="rota-nf" rotulo="Número da Nota Fiscal (NF)">
            <Input value={nf} onChange={(e) => setNf(e.target.value)} placeholder="000000" />
          </Field>
          <Field id="rota-veiculo2" rotulo="Veículo / Caminhão *">
            <SelectNativo value={veiculo} onChange={(e) => setVeiculo(e.target.value)}>
              <option value="">Selecione o veículo</option>
              {opcoesVeiculo.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </SelectNativo>
          </Field>
          <div className="flex items-end gap-2">
            <Field id="rota-motorista2" rotulo="Motorista *" className="flex-1">
              <SelectNativo value={motorista} onChange={(e) => setMotorista(e.target.value)}>
                <option value="">Selecione o motorista</option>
                {opcoesMotorista.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </SelectNativo>
            </Field>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Gerenciar motoristas e veículos"
              title="Gerenciar motoristas e veículos"
              onClick={aoGerenciarFrota}
            >
              <UserRound aria-hidden />
            </Button>
          </div>
        </div>
      </BlocoNumerado>

      <div className="sticky bottom-0 flex justify-end gap-2 rounded-md border border-border bg-card px-4 py-3">
        <Button
          variant="outline"
          onClick={() =>
            void navigate({
              to: "/$modulo/$secao",
              params: { modulo: "expedicao", secao: "entregas" },
            })
          }
        >
          Cancelar
        </Button>
        <Button onClick={() => void salvar()} disabled={salvando}>
          <Check aria-hidden /> {salvando ? "Salvando…" : "Salvar rota"}
        </Button>
      </div>
    </div>
  );
}

type RegistroFrota = (Motorista | Veiculo) & Record<string, unknown>;

const CONFIG = {
  drivers: {
    titulo: "Motoristas",
    descricao: "Equipe disponível para as rotas de entrega.",
    novo: "Novo motorista",
    singular: "Motorista",
    vazio: "Nenhum motorista cadastrado.",
    campos: [
      { chave: "cnh", rotulo: "CNH" },
      { chave: "phone", rotulo: "Telefone", mascara: maskPhone },
    ],
  },
  vehicles: {
    titulo: "Veículos",
    descricao: "Frota usada nas rotas de entrega.",
    novo: "Novo veículo",
    singular: "Veículo",
    vazio: "Nenhum veículo cadastrado.",
    campos: [
      { chave: "plate", rotulo: "Placa" },
      { chave: "capacity", rotulo: "Capacidade" },
    ],
  },
} as const;

/** Abas Motoristas e Veículos do S2 (/configuracoes) e o FleetManager. */
function CadastroFrota({ tipo }: { tipo: "drivers" | "vehicles" }) {
  const cfg = CONFIG[tipo];
  const motoristas = useMotoristas();
  const veiculos = useVeiculos();
  const q = tipo === "drivers" ? motoristas : veiculos;
  const recarregar = useRecarregarS2();
  const { eAdmin } = useAcesso();
  const [editando, setEditando] = useState<Record<string, string | boolean> | null>(null);
  const [excluindo, setExcluindo] = useState<RegistroFrota | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    if (!editando) return;
    const nome = String(editando.name ?? "").trim();
    if (!nome) return void toast.error(`Informe o nome do ${cfg.singular.toLowerCase()}.`);
    const payload: Record<string, unknown> = { name: nome, active: editando.active !== false };
    for (const c of cfg.campos) payload[c.chave] = String(editando[c.chave] ?? "").trim() || null;
    setSalvando(true);
    try {
      const db = exigirBanco();
      const id = editando.id as string | undefined;
      const { error } = id
        ? await db.from(tipo).update(payload).eq("id", id)
        : await db.from(tipo).insert(payload);
      if (error) return void toast.error(mensagemErro(error));
      setEditando(null);
      await recarregar();
      await logAudit(
        id ? "EDITOU" : "CRIOU",
        `${cfg.singular}: ${nome}`,
        [
          tipo === "drivers" && payload.cnh && `CNH ${payload.cnh}`,
          payload.active ? "Ativo" : "Inativo",
        ]
          .filter(Boolean)
          .join(" · "),
      );
      toast.success(id ? `${cfg.singular} atualizado.` : `${cfg.singular} cadastrado.`);
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    const alvo = excluindo;
    setExcluindo(null);
    if (!alvo) return;
    try {
      const { error } = await exigirBanco().from(tipo).delete().eq("id", alvo.id);
      if (error) return void toast.error(mensagemErro(error));
      await recarregar();
      await logAudit("EXCLUIU", `${cfg.singular}: ${alvo.name}`, "Cadastro removido.");
      toast.success(`${cfg.singular} excluído.`);
    } catch (e) {
      toast.error(textoErro(e));
    }
  }

  const colunas: Coluna<RegistroFrota>[] = [
    { chave: "name", titulo: "Nome", valor: (r) => r.name, busca: (r) => r.name },
    ...cfg.campos.map((c) => ({
      chave: c.chave,
      titulo: c.rotulo,
      valor: (r: RegistroFrota) => (r[c.chave] as string | null) ?? null,
      busca: (r: RegistroFrota) => (r[c.chave] as string | null) ?? null,
    })),
    {
      chave: "active",
      titulo: "Status",
      valor: (r) => (
        <Selo tom={r.active ? "verde" : "neutro"}>{r.active ? "Ativo" : "Inativo"}</Selo>
      ),
    },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const base: Record<string, string | boolean> = {
                id: r.id,
                name: r.name,
                active: r.active,
              };
              for (const c of cfg.campos) base[c.chave] = (r[c.chave] as string | null) ?? "";
              setEditando(base);
            }}
          >
            <Pencil aria-hidden /> Editar
          </Button>
          {eAdmin ? (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              onClick={() => setExcluindo(r)}
            >
              <Trash2 aria-hidden /> Excluir
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="texto-h3">{cfg.titulo}</h2>
        <p className="texto-small text-muted-foreground">{cfg.descricao}</p>
      </div>
      <DataTable
        colunas={colunas}
        linhas={(q.data ?? []) as RegistroFrota[]}
        carregando={q.isLoading}
        erro={q.error ? "Não foi possível carregar o cadastro." : null}
        chaveLinha={(r) => r.id}
        vazio={cfg.vazio}
        barra={
          <Button variant="destaque" onClick={() => setEditando({ name: "", active: true })}>
            <Plus aria-hidden /> {cfg.novo}
          </Button>
        }
      />
      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando?.id ? `Editar ${cfg.singular.toLowerCase()}` : cfg.novo}
        descricao="Dados usados na programação de rotas."
        salvando={salvando}
        aoSalvar={salvar}
      >
        {editando ? (
          <div className="grid gap-4">
            <Field id={`${tipo}-nome`} rotulo="Nome *">
              <Input
                value={String(editando.name ?? "")}
                onChange={(e) => setEditando({ ...editando, name: e.target.value })}
              />
            </Field>
            {cfg.campos.map((c) => (
              <Field key={c.chave} id={`${tipo}-${c.chave}`} rotulo={c.rotulo}>
                <Input
                  value={String(editando[c.chave] ?? "")}
                  onChange={(e) =>
                    setEditando({
                      ...editando,
                      [c.chave]: "mascara" in c ? c.mascara(e.target.value) : e.target.value,
                    })
                  }
                />
              </Field>
            ))}
            <Interruptor
              rotulo={editando.active !== false ? "Ativo" : "Inativo"}
              ligado={editando.active !== false}
              aoMudar={(v) => setEditando({ ...editando, active: v })}
            />
          </div>
        ) : null}
      </DialogoFormulario>
      <DialogoConfirmar
        aberto={!!excluindo}
        aoFechar={() => setExcluindo(null)}
        titulo={`Excluir ${cfg.singular.toLowerCase()}?`}
        texto={excluindo ? `${cfg.singular}: ${excluindo.name}` : ""}
        rotulo="Excluir"
        aoConfirmar={excluir}
      />
    </section>
  );
}
