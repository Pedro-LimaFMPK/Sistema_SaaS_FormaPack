import { useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, History, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CardKpi } from "@/components/ds/Card";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { DialogoConfirmar, DialogoFormulario } from "@/components/ds/DialogoFormulario";
import { Field } from "@/components/ds/Field";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { useAcesso } from "@/lib/acesso";
import { exigirBanco, mensagemErro, textoErro } from "@/lib/gravacao";
import { logAudit } from "@/lib/s2/auditoria";
import { useProdutos, useRecarregarS2, useRomaneios } from "@/lib/s2/dados";
import {
  UNIDADES_MEDIDA,
  formatDate,
  kardexProduto,
  type MovimentoKardex,
  type Produto,
} from "@/lib/s2/logistica";
import type { PropsTela } from "@/telas/registro";

const n = (v: number) => v.toLocaleString("pt-BR");
type Rascunho = { id?: string; sku: string; name: string; unit: string };

/**
 * Porte de S2 ProdutosTab + ProductDialog: catálogo de produtos usado nos
 * romaneios e o extrato de movimentações (Kardex) por produto.
 */
export default function TelaItens({ modulo, secao }: PropsTela) {
  const produtosQ = useProdutos();
  const romaneiosQ = useRomaneios();
  const { eAdmin } = useAcesso();
  const recarregar = useRecarregarS2();
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const [excluindo, setExcluindo] = useState<Produto | null>(null);
  const [extrato, setExtrato] = useState<Produto | null>(null);
  const [salvando, setSalvando] = useState(false);

  const kardex = useMemo(
    () => (extrato ? kardexProduto(extrato, romaneiosQ.data ?? []) : null),
    [extrato, romaneiosQ.data],
  );

  async function salvar() {
    if (!editando) return;
    if (!editando.name.trim()) return void toast.error("Informe o nome do produto.");
    setSalvando(true);
    try {
      const payload = {
        sku: editando.sku.trim() || null,
        name: editando.name.trim(),
        unit: editando.unit,
      };
      const db = exigirBanco();
      const { error } = editando.id
        ? await db.from("products").update(payload).eq("id", editando.id)
        : await db.from("products").insert(payload);
      if (error)
        return void toast.error(mensagemErro(error, "Já existe um produto com este código/SKU."));
      await recarregar();
      await logAudit(editando.id ? "EDITOU" : "CRIOU", `Produto: ${payload.name}`, payload.sku);
      toast.success(editando.id ? "Produto atualizado." : "Produto cadastrado.");
      setEditando(null);
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    const p = excluindo;
    setExcluindo(null);
    if (!p) return;
    try {
      const { error } = await exigirBanco().from("products").delete().eq("id", p.id);
      if (error) return void toast.error(mensagemErro(error));
      await recarregar();
      await logAudit("EXCLUIU", `Produto: ${p.name}`, "Cadastro removido.");
      toast.success("Produto excluído.");
    } catch (e) {
      toast.error(textoErro(e));
    }
  }

  const colunas: Coluna<Produto>[] = [
    { chave: "sku", titulo: "Código/SKU", codigo: true, valor: (p) => p.sku, busca: (p) => p.sku },
    { chave: "nome", titulo: "Nome do produto", valor: (p) => p.name, busca: (p) => p.name },
    { chave: "un", titulo: "Unidade", valor: (p) => p.unit },
    {
      chave: "acoes",
      titulo: "Ações",
      acoes: true,
      valor: (p) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="outline" onClick={() => setExtrato(p)}>
            <History aria-hidden /> Ver histórico / extrato
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setEditando({ id: p.id, sku: p.sku ?? "", name: p.name, unit: p.unit })}
          >
            <Pencil aria-hidden /> Editar
          </Button>
          {eAdmin ? (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => setExcluindo(p)}
            >
              <Trash2 aria-hidden /> Excluir
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const colunasKardex: Coluna<MovimentoKardex>[] = [
    { chave: "data", titulo: "Data", valor: (m) => formatDate(m.data) },
    {
      chave: "tipo",
      titulo: "Tipo",
      valor: (m) =>
        m.tipo === "entrada" ? (
          <Selo tom="verde" className="gap-1">
            <ArrowDownToLine aria-hidden className="size-icone-sm" /> Faturamento / Entrada NF
          </Selo>
        ) : (
          <Selo tom="marinho" className="gap-1">
            <ArrowUpFromLine aria-hidden className="size-icone-sm" /> Retirada / Romaneio
          </Selo>
        ),
    },
    {
      chave: "doc",
      titulo: "Nº documento",
      valor: (m) => (
        <span className="flex flex-col">
          {m.documento}
          {m.tipo === "retirada" && m.nf ? (
            <span className="texto-small text-muted-foreground">NF {m.nf}</span>
          ) : null}
        </span>
      ),
    },
    { chave: "cli", titulo: "Cliente / destinatário", valor: (m) => m.cliente },
    {
      chave: "qtd",
      titulo: "Qtd. movimentada",
      numero: true,
      valor: (m) => `${m.quantidade >= 0 ? "+" : ""}${n(m.quantidade)}`,
    },
    {
      chave: "saldo",
      titulo: "Saldo da NF",
      numero: true,
      valor: (m) => (m.nf ? n(m.saldo) : "—"),
    },
  ];

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao={secao.descricao}
    >
      <DataTable
        colunas={colunas}
        linhas={produtosQ.data ?? []}
        carregando={produtosQ.isLoading}
        erro={produtosQ.error ? "Não foi possível carregar os produtos." : null}
        chaveLinha={(p) => p.id}
        placeholderBusca="Buscar por nome ou SKU"
        vazio="Nenhum produto cadastrado."
        barra={
          <Button variant="destaque" onClick={() => setEditando({ sku: "", name: "", unit: "un" })}>
            <Plus aria-hidden /> Novo produto
          </Button>
        }
      />

      <DialogoFormulario
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando?.id ? "Editar produto" : "Novo produto"}
        descricao="Catálogo usado nos itens dos romaneios."
        rotuloSalvar="Salvar produto"
        salvando={salvando}
        aoSalvar={salvar}
      >
        {editando ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="prod-sku" rotulo="Código / SKU">
              <Input
                value={editando.sku}
                onChange={(e) => setEditando({ ...editando, sku: e.target.value })}
              />
            </Field>
            <Field id="prod-un" rotulo="Unidade de medida">
              <SelectNativo
                value={editando.unit}
                onChange={(e) => setEditando({ ...editando, unit: e.target.value })}
              >
                {UNIDADES_MEDIDA.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </SelectNativo>
            </Field>
            <Field id="prod-nome" rotulo="Nome do produto *" className="sm:col-span-2">
              <Input
                value={editando.name}
                onChange={(e) => setEditando({ ...editando, name: e.target.value })}
              />
            </Field>
          </div>
        ) : null}
      </DialogoFormulario>

      <DialogoConfirmar
        aberto={!!excluindo}
        aoFechar={() => setExcluindo(null)}
        titulo="Excluir produto?"
        texto={excluindo ? `Produto: ${excluindo.name}` : ""}
        rotulo="Excluir"
        aoConfirmar={excluir}
      />

      <Dialog open={!!extrato} onOpenChange={(o) => !o && setExtrato(null)}>
        <DialogContent className="flex max-h-[90vh] w-[min(94vw,64rem)] flex-col gap-4 overflow-y-auto p-6">
          <DialogTitle className="texto-h3">Extrato de movimentações — {extrato?.name}</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Entradas por nota fiscal e retiradas por romaneio.
          </DialogDescription>
          {romaneiosQ.error ? (
            <p role="alert" className="text-destructive">
              Os romaneios ainda não estão disponíveis para montar o extrato.
            </p>
          ) : null}
          {kardex ? (
            <>
              <div className="grid gap-2 sm:grid-cols-3">
                <CardKpi
                  rotulo="Total faturado acumulado"
                  valor={`${n(kardex.totalFaturado)} ${extrato?.unit ?? ""}`}
                />
                <CardKpi
                  rotulo="Total retirado"
                  valor={`${n(kardex.totalRetirado)} ${extrato?.unit ?? ""}`}
                />
                <CardKpi
                  rotulo="Saldo atual em estoque"
                  valor={`${n(kardex.saldo)} ${extrato?.unit ?? ""}`}
                />
              </div>
              <DataTable
                comBusca={false}
                colunas={colunasKardex}
                linhas={kardex.movimentos}
                carregando={romaneiosQ.isLoading}
                chaveLinha={(m) => m.key}
                vazio="Nenhuma movimentação registrada para este produto."
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </Pagina>
  );
}
