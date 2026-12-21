/** Porte de S1 /estoque — no legado a tela só anunciava as duas áreas, sem dados. */
import { ArchiveX, Boxes } from "lucide-react";
import { Pagina } from "@/components/layout/Pagina";
import { Card } from "@/components/ds/Card";
import { Selo } from "@/components/ds/Selo";
import type { PropsTela } from "@/telas/registro";

export default function TelaEstoque({ modulo }: PropsTela) {
  return (
    <Pagina
      sobretitulo="Estoque"
      modulo={modulo}
      titulo="Produtos prontos"
      descricao="Consulte produtos acabados e organize o descarte de arquivos desatualizados."
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Card className="p-6">
          <Boxes className="size-7 text-primary" aria-hidden />
          <h2 className="mt-3 texto-h3">Produtos acabados</h2>
          <p className="text-muted-foreground">
            Área preparada para a consulta e movimentação do estoque disponível.
          </p>
          <Selo className="self-start">Em preparação</Selo>
        </Card>
        <Card className="p-6">
          <ArchiveX className="size-7 text-primary" aria-hidden />
          <h2 className="mt-3 texto-h3">Arquivos desatualizados</h2>
          <p className="text-muted-foreground">
            Área preparada para revisar e registrar os descartes necessários.
          </p>
          <Selo className="self-start">Em preparação</Selo>
        </Card>
      </div>
    </Pagina>
  );
}
