import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/ds/Field";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import { exigirBanco, mensagemErro, textoErro } from "@/lib/gravacao";
import { logAudit } from "@/lib/s2/auditoria";
import { useRecarregarS2, useSolicitacoesEntrega } from "@/lib/s2/dados";
import {
  DELIVERY_WINDOWS,
  FORM_VAZIO,
  LOGISTICA_STATUSES,
  TRANSPORT_TYPES,
  clientesDasSolicitacoes,
  detalheAuditoriaSolicitacao,
  formDaSolicitacao,
  maskCnpj,
  maskPhone,
  payloadSolicitacao,
  segmentosDisponiveis,
  statusLabel,
  type FormSolicitacao,
} from "@/lib/s2/logistica";
import type { PropsDetalhe } from "@/telas/registro";
import { BlocoNumerado, Pilula } from "./comum";

/**
 * Porte de S2 /logistica/nova-solicitacao: nova solicitação (id "nova") ou
 * edição. Usada pela Expedição e pelo Comercial (Previsões de entrega).
 */
export default function TelaSolicitacao({ modulo, secao, id }: PropsDetalhe) {
  const navigate = useNavigate();
  const editingId = id === "nova" ? null : id;
  const { data: solicitacoes = [], isLoading } = useSolicitacoesEntrega();
  const recarregar = useRecarregarS2();

  const [form, setForm] = useState<FormSolicitacao>(FORM_VAZIO);
  const [cepLoading, setCepLoading] = useState(false);
  const [nfEmitida, setNfEmitida] = useState(false);
  const [horaFixa, setHoraFixa] = useState("");
  const [carregado, setCarregado] = useState(!editingId);
  const [salvando, setSalvando] = useState(false);
  const numeroRef = useRef<HTMLInputElement>(null);
  const [novaCategoriaAberta, setNovaCategoriaAberta] = useState(false);
  const [novaCategoria, setNovaCategoria] = useState("");
  const [extraSegmentos, setExtraSegmentos] = useState<string[]>([]);

  const segmentos = useMemo(
    () => segmentosDisponiveis(solicitacoes, extraSegmentos, form.cargo_segment),
    [solicitacoes, extraSegmentos, form.cargo_segment],
  );
  const clientes = useMemo(() => clientesDasSolicitacoes(solicitacoes), [solicitacoes]);

  useEffect(() => {
    if (!editingId || carregado) return;
    const found = solicitacoes.find((s) => s.id === editingId);
    if (!found) return;
    const r = formDaSolicitacao(found);
    setForm(r.form);
    setNfEmitida(r.nfEmitida);
    setHoraFixa(r.horaFixa);
    setCarregado(true);
  }, [editingId, solicitacoes, carregado]);

  const set = <K extends keyof FormSolicitacao>(k: K, v: FormSolicitacao[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  function confirmarCategoria() {
    const nome = novaCategoria.trim();
    if (!nome) return;
    setExtraSegmentos((prev) => (prev.includes(nome) ? prev : [...prev, nome]));
    set("cargo_segment", nome);
    setNovaCategoria("");
    setNovaCategoriaAberta(false);
  }

  /** Busca endereço no ViaCEP e preenche os campos de entrega. */
  async function buscarCep(raw: string) {
    const d = raw.replace(/\D/g, "").slice(0, 8);
    set("cep", d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5, 8)}` : d);
    if (d.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${d}/json/`);
      const json = (await res.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (json.erro) return void toast.error("CEP não encontrado.");
      setForm((f) => ({
        ...f,
        address: json.logradouro ?? f.address,
        neighborhood: json.bairro ?? f.neighborhood,
        city: json.localidade ?? f.city,
        state: json.uf ?? f.state,
      }));
      toast.success("Endereço preenchido pelo CEP.");
      setTimeout(() => numeroRef.current?.focus(), 50);
    } catch {
      toast.error("Não foi possível consultar o CEP.");
    } finally {
      setCepLoading(false);
    }
  }

  function onClientChange(value: string) {
    const found = clientes.find((c) => c.client_name === value);
    if (!found) return set("client_name", value);
    setForm((f) => ({
      ...f,
      client_name: value,
      trade_name: f.trade_name || (found.trade_name ?? ""),
      requester_name: f.requester_name || (found.requester_name ?? ""),
      cep: f.cep || (found.cep ?? ""),
      address: f.address || (found.address ?? ""),
      address_number: f.address_number || (found.address_number ?? ""),
      complement: f.complement || (found.complement ?? ""),
      neighborhood: f.neighborhood || (found.neighborhood ?? ""),
      city: f.city || (found.city ?? ""),
      state: f.state || (found.state ?? ""),
      contact: f.contact || (found.contact ?? ""),
      phone: f.phone || (found.phone ?? ""),
    }));
  }

  function voltar() {
    void navigate({ to: "/$modulo/$secao", params: { modulo: modulo.slug, secao: secao.slug } });
  }

  async function salvar() {
    const r = payloadSolicitacao(form);
    if (!r.ok) return void toast.error(r.erro);
    setSalvando(true);
    try {
      const db = exigirBanco();
      const { error } = editingId
        ? await db.from("delivery_requests").update(r.payload).eq("id", editingId)
        : await db.from("delivery_requests").insert(r.payload);
      if (error) return void toast.error(mensagemErro(error));
      await recarregar();
      await logAudit(
        editingId ? "EDITOU" : "CRIOU",
        `Entrega: ${r.payload.client_name}`,
        detalheAuditoriaSolicitacao(r.payload),
      );
      toast.success("Solicitação salva.");
      voltar();
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  const titulo = editingId ? "Editar Solicitação de Entrega" : "Nova Solicitação de Entrega";
  const transportadora = form.transport_type === "Transportadora";
  const horarioEspecifico = form.delivery_window.startsWith("Horário Específico");

  if (editingId && !carregado) {
    return (
      <Pagina modulo={modulo} sobretitulo={modulo.nome} titulo="Solicitação de Entrega">
        <p className="text-muted-foreground">
          {isLoading ? "Carregando solicitação…" : "Solicitação não encontrada."}
        </p>
      </Pagina>
    );
  }

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={titulo}
      descricao="Preencha os dados da carga e endereço para agendamento."
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <Link
          to="/$modulo/$secao"
          params={{ modulo: modulo.slug, secao: secao.slug }}
          className="inline-flex items-center gap-1.5 texto-small text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-icone-sm" /> Voltar para {secao.nome}
        </Link>

        <BlocoNumerado
          passo={1}
          titulo="Dados do Cliente"
          dica="Identificação do cliente e do solicitante."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              id="sol-cliente"
              rotulo="Cliente (Razão Social) *"
              className="md:col-span-2"
              ajuda="Ao escolher um cliente já cadastrado, os dados são preenchidos automaticamente e continuam editáveis."
            >
              <Input
                list="clientes-cadastrados"
                placeholder="Buscar ou digitar o cliente"
                value={form.client_name}
                onChange={(e) => onClientChange(e.target.value)}
              />
            </Field>
            <datalist id="clientes-cadastrados">
              {clientes.map((c) => (
                <option key={c.client_name} value={c.client_name} />
              ))}
            </datalist>
            <Field id="sol-fantasia" rotulo="Nome Fantasia">
              <Input value={form.trade_name} onChange={(e) => set("trade_name", e.target.value)} />
            </Field>
            <Field id="sol-solicitante" rotulo="Nome do solicitante">
              <Input
                value={form.requester_name}
                onChange={(e) => set("requester_name", e.target.value)}
              />
            </Field>
            <Field id="sol-contato" rotulo="Nome do contato no cliente">
              <Input value={form.contact} onChange={(e) => set("contact", e.target.value)} />
            </Field>
            <Field id="sol-telefone" rotulo="Telefone de contato">
              <Input
                inputMode="tel"
                placeholder="(00) 00000-0000"
                value={form.phone}
                onChange={(e) => set("phone", maskPhone(e.target.value))}
              />
            </Field>
            <div className="flex flex-col gap-2 md:col-span-2">
              <span className="texto-small peso-medio">Segmento da carga *</span>
              <div className="flex flex-wrap items-center gap-2">
                {segmentos.map((seg) => (
                  <Pilula
                    key={seg}
                    ativo={form.cargo_segment === seg}
                    onClick={() => set("cargo_segment", seg)}
                  >
                    {seg}
                  </Pilula>
                ))}
                {novaCategoriaAberta ? (
                  <span className="flex flex-wrap items-center gap-1">
                    <label>
                      <span className="sr-only">Nome da categoria</span>
                      <Input
                        autoFocus
                        className="w-48"
                        placeholder="Nome da categoria"
                        value={novaCategoria}
                        onChange={(e) => setNovaCategoria(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            confirmarCategoria();
                          }
                          if (e.key === "Escape") {
                            setNovaCategoriaAberta(false);
                            setNovaCategoria("");
                          }
                        }}
                      />
                    </label>
                    <Button type="button" size="sm" onClick={confirmarCategoria}>
                      Confirmar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setNovaCategoriaAberta(false);
                        setNovaCategoria("");
                      }}
                    >
                      Cancelar
                    </Button>
                  </span>
                ) : (
                  <Pilula tracejada onClick={() => setNovaCategoriaAberta(true)}>
                    <Plus aria-hidden className="size-icone-sm" /> Adicionar categoria
                  </Pilula>
                )}
              </div>
            </div>
          </div>
        </BlocoNumerado>

        <BlocoNumerado
          passo={2}
          titulo="Endereço de Entrega"
          dica="Informe o CEP para preencher o endereço automaticamente."
        >
          <div className="grid gap-4 md:grid-cols-6">
            <Field
              id="sol-cep"
              rotulo="CEP"
              className="md:col-span-2"
              ajuda={cepLoading ? "Consultando CEP…" : "Busca automática via ViaCEP."}
            >
              <Input
                inputMode="numeric"
                placeholder="00000-000"
                value={form.cep}
                onChange={(e) => void buscarCep(e.target.value)}
              />
            </Field>
            <Field id="sol-endereco" rotulo="Endereço (Rua / Avenida)" className="md:col-span-3">
              <Input value={form.address} onChange={(e) => set("address", e.target.value)} />
            </Field>
            <Field id="sol-numero" rotulo="Número">
              <Input
                ref={numeroRef}
                value={form.address_number}
                onChange={(e) => set("address_number", e.target.value)}
              />
            </Field>
            <Field id="sol-complemento" rotulo="Complemento" className="md:col-span-3">
              <Input value={form.complement} onChange={(e) => set("complement", e.target.value)} />
            </Field>
            <Field id="sol-bairro" rotulo="Bairro" className="md:col-span-3">
              <Input
                value={form.neighborhood}
                onChange={(e) => set("neighborhood", e.target.value)}
              />
            </Field>
            <Field id="sol-cidade" rotulo="Cidade" className="md:col-span-4">
              <Input value={form.city} onChange={(e) => set("city", e.target.value)} />
            </Field>
            <Field id="sol-uf" rotulo="UF" className="md:col-span-2">
              <Input
                maxLength={2}
                value={form.state}
                onChange={(e) => set("state", e.target.value.toUpperCase())}
              />
            </Field>
          </div>
        </BlocoNumerado>

        <BlocoNumerado
          passo={3}
          titulo="Agendamento Logístico"
          dica="Data, turno, pedido e instruções."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="sol-entrega" rotulo="Data de Entrega">
              <Input
                type="date"
                value={form.delivery_date}
                onChange={(e) => set("delivery_date", e.target.value)}
              />
            </Field>
            <Field id="sol-turno" rotulo="Horário / turno de entrega">
              <SelectNativo
                value={horarioEspecifico ? "Horário Específico" : form.delivery_window}
                onChange={(e) => {
                  setHoraFixa("");
                  set("delivery_window", e.target.value);
                }}
              >
                <option value="">Selecione o turno</option>
                {DELIVERY_WINDOWS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </SelectNativo>
            </Field>
            {horarioEspecifico ? (
              <Field id="sol-hora" rotulo="Horário exato">
                <Input
                  type="time"
                  value={horaFixa}
                  onChange={(e) => {
                    const v = e.target.value;
                    setHoraFixa(v);
                    set("delivery_window", v ? `Horário Específico (${v})` : "Horário Específico");
                  }}
                />
              </Field>
            ) : null}
            <Field id="sol-pedido" rotulo="Nº do Pedido">
              <Input value={form.order_code} onChange={(e) => set("order_code", e.target.value)} />
            </Field>
            <div className="flex flex-col gap-2">
              <span className="texto-small peso-medio">Nota fiscal já emitida?</span>
              <div className="flex gap-2">
                {[
                  { v: false, l: "Ainda não" },
                  { v: true, l: "Sim" },
                ].map((o) => (
                  <Pilula
                    key={o.l}
                    ativo={nfEmitida === o.v}
                    onClick={() => {
                      setNfEmitida(o.v);
                      if (!o.v) set("invoice_number", "");
                    }}
                  >
                    {o.l}
                  </Pilula>
                ))}
              </div>
            </div>
            {nfEmitida ? (
              <Field id="sol-nf" rotulo="Nº da Nota Fiscal">
                <Input
                  value={form.invoice_number}
                  onChange={(e) => set("invoice_number", e.target.value)}
                />
              </Field>
            ) : null}
            <Field id="sol-status" rotulo="Status">
              <SelectNativo value={form.status} onChange={(e) => set("status", e.target.value)}>
                {LOGISTICA_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
                {!LOGISTICA_STATUSES.includes(form.status as never) ? (
                  <option value={form.status}>{statusLabel(form.status)}</option>
                ) : null}
              </SelectNativo>
            </Field>
            <Field
              id="sol-obs"
              rotulo="Observações logísticas (opcional)"
              className="md:col-span-2"
            >
              <Textarea
                placeholder="Instruções específicas de descarregamento"
                value={form.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </Field>
          </div>
        </BlocoNumerado>

        <BlocoNumerado
          passo={4}
          titulo="Modalidade de Transporte"
          dica="Defina quem fará a entrega."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2 md:col-span-2">
              <span className="texto-small peso-medio">Tipo de Transporte</span>
              <div className="flex flex-wrap gap-2">
                {TRANSPORT_TYPES.map((t) => (
                  <Pilula
                    key={t}
                    ativo={form.transport_type === t}
                    onClick={() => set("transport_type", t)}
                  >
                    {t}
                  </Pilula>
                ))}
              </div>
            </div>
            {transportadora ? (
              <>
                <Field id="sol-cnpj-transp" rotulo="CNPJ da Transportadora *">
                  <Input
                    inputMode="numeric"
                    placeholder="00.000.000/0000-00"
                    value={form.carrier_cnpj}
                    onChange={(e) => set("carrier_cnpj", maskCnpj(e.target.value))}
                  />
                </Field>
                <Field id="sol-transp" rotulo="Nome da Transportadora *">
                  <Input value={form.carrier} onChange={(e) => set("carrier", e.target.value)} />
                </Field>
                <Field id="sol-volumes" rotulo="Quantidade de Volumes *">
                  <Input
                    type="number"
                    min={0}
                    value={form.volumes}
                    onChange={(e) => set("volumes", e.target.value)}
                  />
                </Field>
              </>
            ) : null}
          </div>
        </BlocoNumerado>

        <div className="sticky bottom-0 flex items-center justify-between gap-3 rounded-md border border-border bg-card px-6 py-4">
          <p className="hidden texto-small text-muted-foreground sm:block">
            Os campos mês e semana do ano são calculados pela data de entrega.
          </p>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" onClick={voltar}>
              Cancelar
            </Button>
            <Button onClick={() => void salvar()} disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar Solicitação"}
            </Button>
          </div>
        </div>
      </div>
    </Pagina>
  );
}
