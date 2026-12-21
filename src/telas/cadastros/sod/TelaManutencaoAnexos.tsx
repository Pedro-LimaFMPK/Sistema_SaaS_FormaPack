import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Search, X } from "lucide-react";
import { toast } from "sonner";
import { Card, CardKpi } from "@/components/ds/Card";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { reconcileStorageFn } from "@/lib/s1/storage-recovery.functions";
import type { PropsTela } from "@/telas/registro";

type Resultado = {
  checked: number;
  recovered: number;
  notFound: number;
  rowsUpdated: number;
  notFoundSamples: string[];
};
const LOTE = 10;

/**
 * Porte de S1 /cadastros, aba "Manutenção" (StorageMaintenanceTab): varre os
 * anexos das S.O.D./F8 e refaz o vínculo dos arquivos perdidos. Só administrador
 * (a função de servidor confere).
 */
export default function TelaManutencaoAnexos({ modulo }: PropsTela) {
  const rodar = useServerFn(reconcileStorageFn);
  const [ocupado, setOcupado] = useState(false);
  const [res, setRes] = useState<Resultado | null>(null);
  const [progresso, setProgresso] = useState<{ feito: number; total: number } | null>(null);
  const cancelar = useRef(false);

  async function verificar() {
    setOcupado(true);
    cancelar.current = false;
    setProgresso(null);
    const acc: Resultado = {
      checked: 0,
      recovered: 0,
      notFound: 0,
      rowsUpdated: 0,
      notFoundSamples: [],
    };
    setRes(null);
    try {
      let offset = 0;
      let total = 1;
      while (offset < total && !cancelar.current) {
        const r = await rodar({ data: { offset, limit: LOTE } });
        total = r.total;
        acc.checked += r.checked;
        acc.recovered += r.recovered;
        acc.notFound += r.notFound;
        acc.rowsUpdated += r.rowsUpdated;
        acc.notFoundSamples = [...acc.notFoundSamples, ...r.notFoundSamples].slice(0, 15);
        offset += r.processed || LOTE;
        if (!r.processed) break;
        setProgresso({ feito: Math.min(offset, total), total });
        setRes({ ...acc });
      }
      if (cancelar.current)
        toast.info(`Verificação cancelada. ${acc.recovered} anexo(s) reconectado(s).`);
      else
        toast.success(
          `Verificação concluída: ${acc.recovered} reconectado(s), ${acc.notFound} não encontrado(s).`,
        );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha na verificação.");
    } finally {
      setRes({ ...acc });
      setOcupado(false);
    }
  }

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo="Manutenção de anexos"
      descricao="Varre os desenhos e anexos de todas as S.O.D. e F8, procura arquivos perdidos em todas as pastas do armazenamento e refaz o vínculo. Só o administrador pode executar."
    >
      <Card className="gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="destaque" onClick={() => void verificar()} disabled={ocupado}>
            <Search aria-hidden />
            {ocupado
              ? progresso
                ? `Verificando ${progresso.feito} de ${progresso.total} registros…`
                : "Verificando…"
              : "Verificar e reconectar anexos"}
          </Button>
          {ocupado ? (
            <Button variant="ghost" onClick={() => (cancelar.current = true)}>
              <X aria-hidden />
              Cancelar
            </Button>
          ) : null}
        </div>
        {progresso ? (
          <div
            role="progressbar"
            aria-label="Progresso da verificação"
            aria-valuemin={0}
            aria-valuemax={progresso.total}
            aria-valuenow={progresso.feito}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <span
              className="block h-full rounded-full bg-primary fluido"
              style={{
                width: `${progresso.total ? (progresso.feito / progresso.total) * 100 : 0}%`,
              }}
            />
          </div>
        ) : null}
      </Card>

      {res ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <CardKpi rotulo="Anexos verificados" valor={String(res.checked)} />
            <CardKpi
              rotulo="Reconectados"
              valor={String(res.recovered)}
              apoio={`em ${res.rowsUpdated} S.O.D./F8`}
            />
            <CardKpi
              rotulo="Não encontrados"
              valor={String(res.notFound)}
              apoio="em nenhuma pasta do armazenamento"
            />
          </div>
          {res.notFoundSamples.length > 0 ? (
            <Card className="gap-2">
              <h2 className="texto-h3">Exemplos de arquivos não encontrados</h2>
              <ul className="list-disc pl-5 texto-small text-muted-foreground">
                {res.notFoundSamples.map((n) => (
                  <li key={n} className="break-all">
                    {n}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </>
      ) : null}
    </Pagina>
  );
}
