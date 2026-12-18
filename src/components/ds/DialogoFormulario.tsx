import type { FormEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Diálogo de cadastro: título, corpo rolável e rodapé com Cancelar / ação principal. */
export function DialogoFormulario({
  aberto,
  aoFechar,
  titulo,
  descricao,
  rotuloSalvar = "Salvar",
  salvando,
  aoSalvar,
  largo,
  children,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  descricao?: string;
  rotuloSalvar?: string;
  salvando?: boolean;
  aoSalvar: () => void;
  largo?: boolean;
  children: ReactNode;
}) {
  function enviar(e: FormEvent) {
    e.preventDefault();
    aoSalvar();
  }
  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent
        className={cn("flex max-h-[90vh] flex-col p-0", largo ? "w-[min(94vw,56rem)]" : undefined)}
      >
        <form onSubmit={enviar} noValidate className="flex min-h-0 flex-1 flex-col">
          <header className="flex flex-col gap-1 border-b border-border px-6 py-5">
            <DialogTitle className="texto-h3">{titulo}</DialogTitle>
            {descricao ? (
              <DialogDescription className="texto-small text-muted-foreground">
                {descricao}
              </DialogDescription>
            ) : (
              <DialogDescription className="sr-only">{titulo}</DialogDescription>
            )}
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          <footer className="flex justify-end gap-2 border-t border-border px-6 py-4">
            <Button type="button" variant="outline" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando ? "Salvando…" : rotuloSalvar}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Confirmação de ação destrutiva (arquivar, excluir). */
export function DialogoConfirmar({
  aberto,
  aoFechar,
  titulo,
  texto,
  rotulo,
  aoConfirmar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  texto: string;
  rotulo: string;
  aoConfirmar: () => void;
}) {
  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent className="w-[min(92vw,28rem)] p-6">
        <DialogTitle className="texto-h3">{titulo}</DialogTitle>
        <DialogDescription className="mt-2 text-muted-foreground">{texto}</DialogDescription>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button variant="destructive" onClick={aoConfirmar}>
            {rotulo}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
