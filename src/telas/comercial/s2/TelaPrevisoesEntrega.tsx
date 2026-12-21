import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Pencil, Plus, Search } from "lucide-react";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSolicitacoesEntrega } from "@/lib/s2/dados";
import { cidadeUf, formatDate, previsoesComercial, urgencyLabel } from "@/lib/s2/logistica";
import type { PropsTela } from "@/telas/registro";
import { SeloStatusEntrega } from "@/telas/expedicao/s2/comum";

/**
 * Porte de S2 /comercial: solicitações de entrega criadas pelo Comercial antes
 * do faturamento (Entrega Programada e NF Emitida / Pronto). No S2 a tela
 * ficava vazia para quem não era admin (defeito §5.6): o acesso agora é pelo
 * módulo Comercial.
 */
export default function TelaPrevisoesEntrega({ modulo, secao }: PropsTela) {
  const { data: solicitacoes = [], isLoading } = useSolicitacoesEntrega();
  const navigate = useNavigate();
  const [busca, setBusca] = useState("");
  const previsoes = useMemo(() => previsoesComercial(solicitacoes, busca), [solicitacoes, busca]);

  const abrir = (id: string) =>
    void navigate({
      to: "/$modulo/$secao/$id",
      params: { modulo: modulo.slug, secao: secao.slug, id },
    });

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao="Solicitações de entrega criadas antes do faturamento"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative w-full max-w-md">
          <span className="sr-only">Buscar</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-icone-sm -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por cliente, pedido, NF ou cidade"
            className="pl-9"
          />
        </label>
        <Button variant="destaque" onClick={() => abrir("nova")}>
          <Plus aria-hidden /> Nova solicitação
        </Button>
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : previsoes.length === 0 ? (
        <div className="rounded-md border border-dashed border-border">
          <EstadoVazio titulo="Nenhuma solicitação cadastrada pelo Comercial." />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {previsoes.map((s) => {
            const urg = urgencyLabel(s.delivery_date);
            return (
              <article
                key={s.id}
                className="flex flex-col gap-2 rounded-md border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="peso-titulo">{s.client_name}</p>
                  <SeloStatusEntrega status={s.status} />
                </div>
                {s.trade_name ? (
                  <p className="texto-small text-muted-foreground">{s.trade_name}</p>
                ) : null}
                <ul className="flex flex-col gap-1 texto-small">
                  <li>
                    Pedido: <strong className="peso-medio">{s.order_code ?? "—"}</strong>
                  </li>
                  {s.invoice_number ? (
                    <li>
                      NF: <strong className="peso-medio">{s.invoice_number}</strong>
                    </li>
                  ) : null}
                  <li>Previsão: {formatDate(s.delivery_date)}</li>
                  <li>Cidade: {cidadeUf(s) ?? "—"}</li>
                  {s.volumes != null ? <li>{s.volumes} volume(s)</li> : null}
                </ul>
                {urg ? (
                  <div>
                    <Selo tom="laranja">{urg}</Selo>
                  </div>
                ) : null}
                {s.notes ? <p className="texto-small">{s.notes}</p> : null}
                <div>
                  <Button variant="outline" size="sm" onClick={() => abrir(s.id)}>
                    <Pencil aria-hidden /> Editar
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </Pagina>
  );
}
