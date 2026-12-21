import { useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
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
import { Progress } from "../ui";
import { formatCnpj, type FaturamentoNotaLista } from "@/lib/s2/faturamento";
import {
  agruparNotasDuplicadas,
  agruparNotasSemNome,
  executarManutencaoNotas,
  type ResultadoManutencao,
} from "@/lib/s2/faturamento-manutencao";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notas: FaturamentoNotaLista[];
  clientesPorCnpj: Map<string, string>;
  /** Called after the invoices changed, so the list reloads. */
  onConcluido: () => void;
};

/** Maintenance: fills missing client names by CNPJ and merges duplicated invoices. */
export function AtualizarNomesDialog({
  open,
  onOpenChange,
  notas,
  clientesPorCnpj,
  onConcluido,
}: Props) {
  const [rodando, setRodando] = useState(false);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [resultado, setResultado] = useState<ResultadoManutencao | null>(null);

  useEffect(() => {
    if (open) {
      setResultado(null);
      setProgresso(null);
    }
  }, [open]);

  const previa = useMemo(() => {
    const semNome = agruparNotasSemNome(notas);
    const duplicadas = agruparNotasDuplicadas(notas).reduce((n, g) => n + g.length - 1, 0);
    return { ...semNome, cnpjs: semNome.porCnpj.size, duplicadas };
  }, [notas]);

  const nadaAFazer = previa.cnpjs === 0 && previa.duplicadas === 0;

  const executar = async () => {
    setRodando(true);
    setProgresso({ feitos: 0, total: previa.cnpjs });
    try {
      const res = await executarManutencaoNotas({
        notas,
        clientesPorCnpj,
        onProgresso: (feitos, total) => setProgresso({ feitos, total }),
      });
      setResultado(res);
      toast.success(`${res.notasAtualizadas} nota(s) com o nome do cliente atualizado.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Não foi possível concluir a atualização dos nomes.",
      );
    } finally {
      setRodando(false);
      onConcluido();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!rodando) onOpenChange(next);
      }}
    >
      <DialogoConteudo className="w-[min(92vw,28rem)]">
        <DialogHeader>
          <DialogoTitulo>Atualizar Nomes (CNPJ)</DialogoTitulo>
          <DialogoDescricao>
            Busca a Razão Social pelo CNPJ das notas sem nome de cliente e unifica notas duplicadas.
          </DialogoDescricao>
        </DialogHeader>

        {resultado ? (
          <ul className="space-y-1.5 texto-body" data-testid="manutencao-resultado">
            <li>
              <strong>{resultado.notasAtualizadas}</strong> nota(s) com o nome atualizado.
            </li>
            <li>
              <strong>{resultado.duplicadasUnificadas}</strong> nota(s) duplicada(s) unificada(s).
            </li>
            {resultado.notasSemCnpj > 0 && (
              <li className="text-muted-foreground">
                {resultado.notasSemCnpj} nota(s) sem CNPJ do cliente — não é possível consultar.
              </li>
            )}
            {resultado.cnpjsNaoEncontrados.length > 0 && (
              <li className="text-muted-foreground">
                CNPJ(s) não encontrado(s):{" "}
                {resultado.cnpjsNaoEncontrados.map(formatCnpj).join(", ")}
              </li>
            )}
          </ul>
        ) : (
          <ul className="space-y-1.5 texto-body" data-testid="manutencao-previa">
            <li>
              <strong>{previa.total}</strong> nota(s) sem nome de cliente, em{" "}
              <strong>{previa.cnpjs}</strong> CNPJ(s) para consultar.
            </li>
            {previa.semCnpj > 0 && (
              <li className="text-muted-foreground">
                {previa.semCnpj} dela(s) não têm CNPJ do cliente e ficam como estão.
              </li>
            )}
            <li>
              <strong>{previa.duplicadas}</strong> nota(s) duplicada(s) para unificar.
            </li>
          </ul>
        )}

        {rodando && progresso && (
          <div className="space-y-1.5">
            <Progress value={progresso.total ? (progresso.feitos / progresso.total) * 100 : 100} />
            <p className="texto-small text-muted-foreground">
              Consultando CNPJ {Math.min(progresso.feitos + 1, progresso.total)} de{" "}
              {progresso.total}...
            </p>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={rodando}
            onClick={() => onOpenChange(false)}
          >
            {resultado ? "Fechar" : "Cancelar"}
          </Button>
          {!resultado && (
            <Button type="button" disabled={rodando || nadaAFazer} onClick={() => void executar()}>
              {rodando ? (
                <Loader2 className="size-icone-sm animate-spin" />
              ) : (
                <RefreshCw className="size-icone-sm" />
              )}
              {rodando ? "Atualizando..." : "Atualizar agora"}
            </Button>
          )}
        </DialogFooter>
      </DialogoConteudo>
    </Dialog>
  );
}
