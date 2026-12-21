import { useMemo, useState } from "react";
import { FileCheck2, FileText, Search } from "lucide-react";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  BUCKET_DOCUMENTOS,
  abrirArquivo,
  useRomaneios,
  useSolicitacoesEntrega,
} from "@/lib/s2/dados";
import { formatDate, notasAssinadas, type RomaneioKardex } from "@/lib/s2/logistica";
import type { PropsTela } from "@/telas/registro";
import { SeloStatusEntrega, abrirOuAvisar } from "./comum";

/**
 * Porte de S2 /assinados: notas fiscais assinadas (canhoto, PDF, XML) e
 * romaneios concluídos (comprovante assinado). Arquivos por link assinado.
 */
export default function TelaAssinados({ modulo }: PropsTela) {
  const { data: solicitacoes = [] } = useSolicitacoesEntrega();
  const romaneiosQ = useRomaneios();
  const [busca, setBusca] = useState("");
  const q = busca.trim().toLowerCase();

  const notas = useMemo(() => notasAssinadas(solicitacoes, busca), [solicitacoes, busca]);
  const concluidos = useMemo(
    () =>
      (romaneiosQ.data ?? [])
        .filter((r) => r.status === "Concluído")
        .filter(
          (r) =>
            !q ||
            [r.number, r.receiver_name, r.invoice_number]
              .filter(Boolean)
              .some((v) => (v as string).toLowerCase().includes(q)),
        ),
    [romaneiosQ.data, q],
  );

  const colunas: Coluna<RomaneioKardex>[] = [
    { chave: "n", titulo: "Nº Romaneio", codigo: true, valor: (r) => r.number },
    { chave: "d", titulo: "Data", valor: (r) => formatDate(r.issue_date) },
    { chave: "dest", titulo: "Destinatário", valor: (r) => r.receiver_name },
    { chave: "nf", titulo: "NF", valor: (r) => r.invoice_number },
    {
      chave: "comp",
      titulo: "Comprovante",
      acoes: true,
      valor: (r) =>
        r.signed_file_url ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void abrirArquivo(r.signed_file_url ?? null, BUCKET_DOCUMENTOS)}
          >
            <FileCheck2 aria-hidden /> Ver assinado
          </Button>
        ) : null,
    },
  ];

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo="Notas e Romaneios Assinados"
      descricao="Arquivo de consulta dos comprovantes de entrega"
    >
      <label className="relative w-full max-w-md">
        <span className="sr-only">Buscar</span>
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
        />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por cliente, NF, pedido ou romaneio"
          className="pl-9"
        />
      </label>

      <section className="flex flex-col gap-3">
        <h2 className="texto-rotulo text-muted-foreground">
          Notas fiscais assinadas ({notas.length})
        </h2>
        {notas.length === 0 ? (
          <div className="rounded-md border border-dashed border-border">
            <EstadoVazio titulo="Nenhuma nota assinada até o momento." />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {notas.map((s) => (
              <article
                key={s.id}
                className="flex flex-col gap-3 rounded-md border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="peso-titulo">{s.client_name}</p>
                  <SeloStatusEntrega status={s.status} />
                </div>
                <dl className="flex flex-col gap-1 texto-small">
                  <Linha rotulo="NF" valor={s.invoice_number ?? "—"} />
                  <Linha rotulo="Pedido" valor={s.order_code ?? "—"} />
                  <Linha
                    rotulo="Cidade"
                    valor={[s.city, s.state].filter(Boolean).join(" / ") || "—"}
                  />
                  <Linha rotulo="Assinada em" valor={s.signed_at ? formatDate(s.signed_at) : "—"} />
                </dl>
                <div className="flex flex-wrap gap-2">
                  {s.signature_photo_url ? (
                    <Button
                      size="sm"
                      onClick={() =>
                        void abrirOuAvisar(
                          s.signature_photo_url,
                          "Não foi possível abrir o comprovante.",
                        )
                      }
                    >
                      <FileCheck2 aria-hidden /> Ver canhoto
                    </Button>
                  ) : null}
                  {s.pdf_url ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void abrirOuAvisar(s.pdf_url, "Não foi possível abrir a nota.")
                      }
                    >
                      <FileText aria-hidden /> Ver PDF
                    </Button>
                  ) : null}
                  {s.xml_url ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void abrirOuAvisar(s.xml_url, "Não foi possível abrir o XML.")}
                    >
                      <FileText aria-hidden /> Ver XML
                    </Button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="texto-rotulo text-muted-foreground">
          Romaneios concluídos ({concluidos.length})
        </h2>
        <DataTable
          comBusca={false}
          colunas={colunas}
          linhas={concluidos}
          carregando={romaneiosQ.isLoading}
          erro={romaneiosQ.error ? "Os romaneios ainda não estão disponíveis." : null}
          chaveLinha={(r) => r.id}
          vazio="Nenhum romaneio concluído até o momento."
        />
      </section>
    </Pagina>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex gap-1">
      <dt className="text-muted-foreground">{rotulo}:</dt>
      <dd>{valor}</dd>
    </div>
  );
}
