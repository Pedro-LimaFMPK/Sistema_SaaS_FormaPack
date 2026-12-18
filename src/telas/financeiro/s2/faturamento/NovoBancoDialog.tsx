import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogoConteudo,
  DialogoDescricao,
  DialogFooter,
  DialogHeader,
  DialogoTitulo,
} from "../ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BANCOS_QUERY_KEY, BancoInvalidoError, cadastrarBanco, type Banco } from "@/lib/s2/bancos";

type Props = {
  /** Invoice number the new bank will be linked to; null keeps the dialog closed. */
  numeroNf: string | null;
  bancos: Banco[];
  onClose: () => void;
  /** Called with the saved bank so the page links it to the invoice. */
  onCreated: (banco: Banco) => void;
};

/** Quick bank registration opened from an invoice row. */
export function NovoBancoDialog({ numeroNf, bancos, onClose, onCreated }: Props) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = numeroNf !== null;

  useEffect(() => {
    if (open) {
      setNome("");
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const banco = await cadastrarBanco(nome, bancos);
      queryClient.setQueryData<Banco[]>(BANCOS_QUERY_KEY, (prev) =>
        prev && !prev.some((b) => b.id === banco.id) ? [...prev, banco] : prev,
      );
      void queryClient.invalidateQueries({ queryKey: BANCOS_QUERY_KEY });
      onCreated(banco);
      onClose();
    } catch (err) {
      if (err instanceof BancoInvalidoError) setError(err.message);
      else toast.error(err instanceof Error ? err.message : "Erro ao salvar o banco.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !saving) onClose();
      }}
    >
      <DialogoConteudo className="w-[min(92vw,28rem)]">
        <DialogHeader>
          <DialogoTitulo>Cadastrar novo banco</DialogoTitulo>
          <DialogoDescricao>
            O banco é salvo na lista e já fica vinculado à NF {numeroNf ?? ""}.
          </DialogoDescricao>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="novo-banco-nome">Nome do banco</Label>
            <Input
              id="novo-banco-nome"
              autoFocus
              value={nome}
              maxLength={60}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Santander"
            />
            {error && (
              <p role="alert" className="texto-body text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="size-icone-sm animate-spin" />
              ) : (
                <Save className="size-icone-sm" />
              )}
              Salvar e vincular
            </Button>
          </DialogFooter>
        </form>
      </DialogoConteudo>
    </Dialog>
  );
}
