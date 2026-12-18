import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/s2/db";
import { Button } from "@/components/ui/button";
import { Dialog, DialogoConteudo, DialogoDescricao, DialogHeader, DialogoTitulo } from "../ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "../ui";
import { logAudit } from "@/lib/s2/auditoria";
import { BANCOS_QUERY_KEY, BancoInvalidoError, cadastrarBanco, type Banco } from "@/lib/s2/bancos";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bancos: Banco[];
  /** Number of invoices linked to each bank id. */
  usoPorBanco: Record<string, number>;
};

const FOREIGN_KEY_VIOLATION = "23503";

export function BancosDialog({ open, onOpenChange, bancos, usoPorBanco }: Props) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: BANCOS_QUERY_KEY });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const banco = await cadastrarBanco(nome, bancos);
      await refresh();
      setNome("");
      toast.success(`Banco ${banco.nome} cadastrado.`);
    } catch (err) {
      if (err instanceof BancoInvalidoError) setError(err.message);
      else toast.error(err instanceof Error ? err.message : "Erro ao salvar o banco.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (banco: Banco, ativo: boolean) => {
    setBusyId(banco.id);
    try {
      const { error: updateError } = await db()
        .from("bancos_faturamento")
        .update({ ativo })
        .eq("id", banco.id);
      if (updateError) throw updateError;
      await refresh();
      toast.success(`Banco ${banco.nome} ${ativo ? "ativado" : "desativado"}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar o banco.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (banco: Banco) => {
    setBusyId(banco.id);
    try {
      const { error: deleteError } = await db()
        .from("bancos_faturamento")
        .delete()
        .eq("id", banco.id);
      if (deleteError?.code === FOREIGN_KEY_VIOLATION) {
        toast.error(`O banco ${banco.nome} está vinculado a notas e não pode ser excluído.`);
        return;
      }
      if (deleteError) throw deleteError;
      await logAudit(
        "EXCLUIU",
        `bancos_faturamento:${banco.nome}`,
        `Exclusão do banco ${banco.nome}.`,
      );
      await refresh();
      toast.success(`Banco ${banco.nome} excluído.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao excluir o banco.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogoConteudo className="max-h-[90vh] w-[min(92vw,32rem)] overflow-y-auto">
        <DialogHeader>
          <DialogoTitulo>Cadastrar Banco</DialogoTitulo>
          <DialogoDescricao>
            Bancos disponíveis para vincular às notas fiscais do faturamento.
          </DialogoDescricao>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-2">
          <Label htmlFor="banco-nome">Nome do Banco</Label>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Input
              id="banco-nome"
              value={nome}
              onChange={(e) => {
                setNome(e.target.value);
                setError(null);
              }}
              placeholder="Ex.: Bradesco"
              maxLength={80}
            />
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="size-icone-sm animate-spin" />
              ) : (
                <Save className="size-icone-sm" />
              )}
              Salvar Banco
            </Button>
          </div>
          {error && (
            <p role="alert" className="texto-body peso-medio text-destructive">
              {error}
            </p>
          )}
        </form>

        <div>
          <p className="mb-2 texto-small peso-medio uppercase text-muted-foreground">
            Bancos cadastrados ({bancos.length})
          </p>
          {bancos.length === 0 ? (
            <p className="rounded-lg border border-border p-4 text-center texto-body text-muted-foreground">
              Nenhum banco cadastrado.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {bancos.map((banco) => {
                const uso = usoPorBanco[banco.id] ?? 0;
                const busy = busyId === banco.id;
                return (
                  <li
                    key={banco.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p
                        className={`truncate texto-body peso-medio ${banco.ativo ? "" : "text-muted-foreground line-through"}`}
                      >
                        {banco.nome}
                      </p>
                      <p className="texto-small text-muted-foreground">
                        {uso === 0
                          ? "Sem notas vinculadas"
                          : `${uso} ${uso === 1 ? "nota vinculada" : "notas vinculadas"}`}
                        {banco.ativo ? "" : " · Inativo"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Switch
                        checked={banco.ativo}
                        disabled={busy}
                        onCheckedChange={(v) => void handleToggle(banco, v)}
                        aria-label={`${banco.ativo ? "Desativar" : "Ativar"} banco ${banco.nome}`}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busy || uso > 0}
                        onClick={() => void handleDelete(banco)}
                        aria-label={`Excluir banco ${banco.nome}`}
                        title={
                          uso > 0
                            ? "Banco vinculado a notas: desative em vez de excluir"
                            : "Excluir banco"
                        }
                        className="h-8 w-8 text-destructive hover:bg-status-parada-bg hover:text-destructive"
                      >
                        <Trash2 className="size-icone-sm" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogoConteudo>
    </Dialog>
  );
}
