import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Ban, Check, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Card, CardTitulo } from "@/components/ds/Card";
import { DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Field } from "@/components/ds/Field";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import {
  useOpcoesFornecedor,
  usePermissoesCompras,
  useRecarregarSolicitacoes,
  useSolicitacao,
} from "@/lib/compras/dados";
import {
  ORDEM_STATUS,
  ROTULO_STATUS,
  ROTULO_TIPO,
  dataHora,
  dataSimples,
  pedeFornecedor,
  FORNECEDOR_OUTRO,
  lerQuantidade,
  moeda,
  nomeFornecedor,
  nomeProduto,
  paraBanco,
  paraRascunho,
  podeAvancar,
  podeCancelar,
  podeEditar,
  proximoStatus,
  textoQuantidade,
  validar,
  type ErrosRascunho,
  type Rascunho,
  type Solicitacao,
} from "@/lib/compras/solicitacoes";
import { exigirBanco, textoErro } from "@/lib/gravacao";
import { cn } from "@/lib/utils";
import type { PropsDetalhe } from "@/telas/registro";
import { CamposSolicitacao, LinhaResumo, SeloPrioridade, SeloStatus } from "./componentes";

/** Erro do banco → texto para o usuário (as regras do gatilho já vêm em português). */
function erroBanco(e: { code?: string; message?: string }) {
  if (e.code === "42501" || e.code === "23514")
    return /row-level security|violates check/i.test(e.message ?? "")
      ? "Esta ação não é permitida para o seu usuário neste status."
      : (e.message ?? "Ação não permitida.");
  return "Não foi possível salvar. Tente de novo em instantes.";
}

/** Solicitação aberta: todos os dados, as datas e as ações de quem pode agir (D-031). */
export default function TelaSolicitacao({ modulo, secao, id }: PropsDetalhe) {
  const q = useSolicitacao(id);
  const perm = usePermissoesCompras();
  const recarregar = useRecarregarSolicitacoes();
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const [erros, setErros] = useState<ErrosRascunho>({});
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [avancando, setAvancando] = useState(false);
  const [fornecedor, setFornecedor] = useState("");
  const [outroNome, setOutroNome] = useState("");
  const [valor, setValor] = useState("");
  const [salvando, setSalvando] = useState(false);
  const s = q.data;

  const voltar = (
    <Button asChild variant="ghost" size="sm">
      <Link to="/$modulo/$secao" params={{ modulo: modulo.slug, secao: secao.slug }}>
        <ArrowLeft aria-hidden />
        Solicitações
      </Link>
    </Button>
  );

  if (!s) {
    return (
      <Pagina modulo={modulo} sobretitulo={secao.nome} titulo="Solicitação" acoes={voltar}>
        {q.isLoading ? (
          <p className="text-muted-foreground">Carregando a solicitação…</p>
        ) : (
          <EstadoVazio
            titulo="Solicitação não encontrada"
            texto="Ela pode ser de outra pessoa ou o link estar incompleto. Volte à lista e abra de lá."
          />
        )}
      </Pagina>
    );
  }

  async function gravar(mudanca: Record<string, unknown>, ok: string): Promise<boolean> {
    setSalvando(true);
    try {
      const { error } = await exigirBanco()
        .from("solicitacoes_compra")
        .update(mudanca)
        .eq("id", id);
      if (error) {
        toast.error(erroBanco(error));
        return false;
      }
      toast.success(ok);
      await recarregar();
      return true;
    } catch (e) {
      toast.error(textoErro(e));
      return false;
    } finally {
      setSalvando(false);
    }
  }

  async function salvarEdicao() {
    if (!editando || !s) return;
    const e = validar(editando, s.tipo);
    setErros(e);
    if (Object.keys(e).length) return void toast.error("Confira os campos marcados.");
    // O tipo não muda depois de aberta: grava só os campos editáveis.
    const dados: Record<string, unknown> = { ...paraBanco(editando, s.tipo) };
    delete dados.tipo;
    if (await gravar(dados, "Solicitação atualizada.")) setEditando(null);
  }

  const proximo = proximoStatus(s.status);
  const precisaFornecedor = pedeFornecedor(proximo);

  async function avancar() {
    if (!proximo) return;
    if (precisaFornecedor && fornecedor === FORNECEDOR_OUTRO && !outroNome.trim())
      return void toast.error("Digite onde a compra foi feita (ex.: Mercado Livre).");
    const valorNum = lerQuantidade(valor);
    if (precisaFornecedor && valorNum === null)
      return void toast.error("Informe o valor total da compra.");
    if (precisaFornecedor && !fornecedor)
      return void toast.error("Escolha o fornecedor da compra.");
    const mudanca: Record<string, unknown> = { status: proximo };
    if (precisaFornecedor) mudanca.valor_total = valorNum;
    if (precisaFornecedor && fornecedor === FORNECEDOR_OUTRO)
      mudanca.fornecedor_outro = outroNome.trim();
    else if (precisaFornecedor) mudanca.fornecedor_id = fornecedor;
    if (await gravar(mudanca, `Status: ${ROTULO_STATUS[proximo]}.`)) setAvancando(false);
  }

  async function cancelar() {
    const mudanca = { status: "cancelado", motivo_cancelamento: motivo.trim() || null };
    if (await gravar(mudanca, "Solicitação cancelada.")) setCancelando(false);
  }

  const acoes = (
    <>
      {voltar}
      {podeEditar(s, perm.data) ? (
        <Button
          variant="outline"
          onClick={() => {
            setErros({});
            setEditando(paraRascunho(s));
          }}
        >
          <Pencil aria-hidden />
          Editar
        </Button>
      ) : null}
      {podeCancelar(s, perm.data) ? (
        <Button
          variant="outline"
          className="text-destructive"
          onClick={() => {
            setMotivo("");
            setCancelando(true);
          }}
        >
          <Ban aria-hidden />
          Cancelar solicitação
        </Button>
      ) : null}
      {podeAvancar(s, perm.data) && proximo ? (
        <Button
          variant="destaque"
          onClick={() => {
            setFornecedor("");
            setOutroNome("");
            setValor("");
            setAvancando(true);
          }}
        >
          <ArrowRight aria-hidden />
          Mover para {ROTULO_STATUS[proximo]}
        </Button>
      ) : null}
    </>
  );

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={`${secao.nome} · ${ROTULO_TIPO[s.tipo]}`}
      titulo={`Solicitação nº ${s.numero}`}
      acoes={acoes}
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="gap-5 p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            <SeloStatus status={s.status} grande />
            <SeloPrioridade prioridade={s.prioridade} />
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            <LinhaResumo rotulo="Produto">{nomeProduto(s)}</LinhaResumo>
            <LinhaResumo rotulo="Quantidade">
              {textoQuantidade(s.quantidade, s.unidade, s.medida)}
            </LinhaResumo>
            <LinhaResumo rotulo="Ordem de serviço">
              {s.tem_os ? `Sim · O.S. ${s.numero_os}` : "Não"}
            </LinhaResumo>
            <LinhaResumo rotulo="Fornecedor">
              {nomeFornecedor(s) ?? "Ainda não definido"}
            </LinhaResumo>
            {perm.data?.ver_valores ? (
              <LinhaResumo rotulo="Valor total da compra">
                {moeda(s.valor_total) ?? "Ainda não definido"}
              </LinhaResumo>
            ) : null}
            <LinhaResumo rotulo="Solicitante">{s.solicitante_nome}</LinhaResumo>
            <LinhaResumo rotulo="Tipo">{ROTULO_TIPO[s.tipo]}</LinhaResumo>
            <div className="sm:col-span-2">
              <LinhaResumo rotulo="Observação">
                {s.observacao ? <span className="whitespace-pre-wrap">{s.observacao}</span> : null}
              </LinhaResumo>
            </div>
            {s.status === "cancelado" ? (
              <div className="sm:col-span-2">
                <LinhaResumo rotulo="Motivo do cancelamento">{s.motivo_cancelamento}</LinhaResumo>
              </div>
            ) : null}
          </dl>
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="gap-4 p-6">
            <CardTitulo>Datas</CardTitulo>
            <dl className="grid gap-3">
              <LinhaResumo rotulo="Aberta em">{dataHora(s.created_at)}</LinhaResumo>
              <LinhaResumo rotulo="Aprovação (início do andamento)">
                {dataHora(s.aprovado_em)}
              </LinhaResumo>
              <LinhaResumo rotulo="Data ideal na fábrica">{dataSimples(s.data_ideal)}</LinhaResumo>
              <LinhaResumo rotulo="Finalização">{dataHora(s.finalizado_em)}</LinhaResumo>
              {s.cancelado_em ? (
                <LinhaResumo rotulo="Cancelada em">{dataHora(s.cancelado_em)}</LinhaResumo>
              ) : null}
            </dl>
          </Card>
          <Card className="gap-4 p-6">
            <CardTitulo>Andamento</CardTitulo>
            <Etapas s={s} />
          </Card>
        </div>
      </div>

      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={`Editar solicitação nº ${s.numero}`}
        descricao="Dá para editar enquanto a solicitação aguarda aprovação."
        salvando={salvando}
        aoSalvar={() => void salvarEdicao()}
        largo
      >
        {editando ? (
          <CamposSolicitacao tipo={s.tipo} valor={editando} erros={erros} aoMudar={setEditando} />
        ) : null}
      </DialogoFormulario>

      <DialogoFormulario
        aberto={cancelando}
        aoFechar={() => setCancelando(false)}
        titulo={`Cancelar solicitação nº ${s.numero}?`}
        descricao="A solicitação fica no histórico como cancelada e não pode mais ser alterada."
        rotuloSalvar="Sim, cancelar"
        salvando={salvando}
        aoSalvar={() => void cancelar()}
      >
        <Field
          id="sol-motivo"
          rotulo="Motivo"
          ajuda="Opcional. Ajuda quem pediu ou Compras a entender."
        >
          <Textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </Field>
      </DialogoFormulario>

      {proximo ? (
        <DialogoFormulario
          aberto={avancando}
          aoFechar={() => setAvancando(false)}
          titulo={`Mover para ${ROTULO_STATUS[proximo]}?`}
          descricao={
            proximo === "em_andamento"
              ? "A data de aprovação será registrada agora. Depois disso, quem pediu não pode mais editar."
              : proximo === "finalizado"
                ? "A data de finalização será registrada agora e a solicitação será encerrada."
                : undefined
          }
          rotuloSalvar="Confirmar"
          salvando={salvando}
          aoSalvar={() => void avancar()}
        >
          {precisaFornecedor ? (
            <div className="flex flex-col gap-2">
              <SeletorFornecedor s={s} valor={fornecedor} aoMudar={setFornecedor} />
              {fornecedor === FORNECEDOR_OUTRO ? (
                <Field
                  id="sol-fornecedor-outro"
                  rotulo="Onde foi comprado *"
                  ajuda="Ex.: Mercado Livre, Amazon, loja do bairro."
                >
                  <Input
                    autoFocus
                    value={outroNome}
                    onChange={(e) => setOutroNome(e.target.value)}
                  />
                </Field>
              ) : null}
              <Field
                id="sol-valor"
                rotulo="Valor total da compra (R$) *"
                ajuda="O valor cotado. O Financeiro usa para o pagamento."
              >
                <Input
                  inputMode="decimal"
                  placeholder="0,00"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                />
              </Field>
              <p className="texto-small text-muted-foreground">
                Confira antes de confirmar: depois desta etapa fornecedor e valor não podem ser
                trocados.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-1 text-muted-foreground">
              <p>
                {ROTULO_STATUS[s.status]} → {ROTULO_STATUS[proximo]}
              </p>
              {nomeFornecedor(s) ? <p>Fornecedor: {nomeFornecedor(s)}</p> : null}
              {s.valor_total !== null ? <p>Valor: {moeda(s.valor_total)}</p> : null}
            </div>
          )}
        </DialogoFormulario>
      ) : null}
    </Pagina>
  );
}

function SeletorFornecedor({
  s,
  valor,
  aoMudar,
}: {
  s: Solicitacao;
  valor: string;
  aoMudar: (v: string) => void;
}) {
  const q = useOpcoesFornecedor(s.insumo_id);
  const lista = q.data ?? [];
  const fornecem = lista.filter((f) => f.forneceInsumo);
  const outros = lista.filter((f) => !f.forneceInsumo);
  return (
    <Field
      id="sol-fornecedor"
      rotulo="Fornecedor da compra *"
      ajuda={fornecem.length ? "Primeiro, os que fornecem este insumo." : undefined}
    >
      <SelectNativo value={valor} onChange={(e) => aoMudar(e.target.value)}>
        <option value="">{q.isLoading ? "Carregando…" : "Escolha o fornecedor"}</option>
        <option value={FORNECEDOR_OUTRO}>Outros (digitar onde comprou)</option>
        {fornecem.length ? (
          <optgroup label="Fornecem este insumo">
            {fornecem.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
          </optgroup>
        ) : null}
        <optgroup label={fornecem.length ? "Outros fornecedores" : "Fornecedores"}>
          {outros.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </optgroup>
      </SelectNativo>
    </Field>
  );
}

/** Linha do tempo dos status: feito, atual e a seguir (cancelada para onde parou). */
function Etapas({ s }: { s: Solicitacao }) {
  const atual = s.status === "cancelado" ? -1 : ORDEM_STATUS.indexOf(s.status);
  return (
    <ol className="flex flex-col gap-2">
      {ORDEM_STATUS.map((st, i) => {
        const feito = atual > i || s.status === "finalizado";
        const agora = atual === i && s.status !== "finalizado";
        return (
          <li key={st} className="flex items-center gap-3">
            <span
              aria-hidden
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full border texto-small",
                feito && "border-primary bg-primary text-primary-foreground",
                agora && "border-destaque bg-destaque text-destaque-foreground",
                !feito && !agora && "border-border text-muted-foreground",
              )}
            >
              {feito ? <Check className="size-icone-sm" /> : i + 1}
            </span>
            <span className={cn(agora ? "peso-titulo text-foreground" : "text-muted-foreground")}>
              {ROTULO_STATUS[st]}
              {agora ? " (atual)" : ""}
            </span>
          </li>
        );
      })}
      {s.status === "cancelado" ? (
        <li className="mt-1">
          <SeloStatus status="cancelado" />
        </li>
      ) : null}
    </ol>
  );
}
