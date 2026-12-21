import { Check, Clock3, Save, TriangleAlert } from "lucide-react";
import { Selo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import {
  allocationHours,
  checkEquipmentDimensions,
  compatibleEquipment,
  createEquipmentAllocation,
  eligibleEquipment,
  equipmentAllocationKey,
  formatDemandDimensions,
  formatHours,
  type EquipmentAllocation,
  type EquipmentDemand,
} from "@/lib/s1/equipamento-alocacao";
import { formatLimitesEquipamento, type Equipamento } from "@/lib/s1/equipamentos";
import type { CalcResult } from "@/lib/s1/orcamento-calc";
import { Aviso, Bloco, Marcar, Rotulado } from "./comum";

/** Porte de S1 EquipmentAllocationSection: roteiro de produção e alocação de máquinas. */
export function EquipamentosOrcamento({
  demandas,
  equipamentos,
  alocacoes,
  resultados,
  carregando,
  erro,
  salvando,
  aoMudar,
  aoSalvar,
}: {
  demandas: EquipmentDemand[];
  equipamentos: Equipamento[];
  alocacoes: EquipmentAllocation[];
  resultados: CalcResult[];
  carregando: boolean;
  erro: boolean;
  salvando: boolean;
  aoMudar: (a: EquipmentAllocation[]) => void;
  aoSalvar: () => void;
}) {
  const chave = (d: Pick<EquipmentDemand, "itemId" | "componentId" | "etapa">) =>
    equipmentAllocationKey(d.itemId, d.componentId, d.etapa);
  const alocacaoDe = (d: EquipmentDemand) => alocacoes.find((a) => chave(a) === chave(d));

  const escolher = (d: EquipmentDemand, equipamentoId: string) => {
    const anterior = alocacaoDe(d);
    const eq = equipamentos.find((e) => e.id === equipamentoId && e.ativo);
    const next = alocacoes.filter((a) => chave(a) !== chave(d));
    if (eq) next.push(createEquipmentAllocation(d, eq, anterior));
    aoMudar(next);
  };
  const ajustar = (d: EquipmentDemand, patch: Partial<EquipmentAllocation>) =>
    aoMudar(alocacoes.map((a) => (chave(a) === chave(d) ? { ...a, ...patch } : a)));

  const horas = (d: EquipmentDemand, r: CalcResult): number | null => {
    const comp = r.components.find((c) => c.id === d.componentId);
    const calculado = comp?.horasEquipamentos[d.etapa];
    if (calculado != null) return calculado;
    const qtd = d.unidadeBase === "pecas" ? r.quantidade : (comp?.folhasComQuebra ?? 0);
    return allocationHours(alocacaoDe(d), qtd);
  };

  const selecionadas = demandas.map(alocacaoDe).filter((a): a is EquipmentAllocation => Boolean(a));

  return (
    <Bloco
      titulo="Alocação de equipamentos"
      descricao="Roteiro de produção. A sugestão prioriza máquinas ativas compatíveis e de maior produtividade. Confirme a seleção e os limites de cada componente."
      acoes={
        <Button variant="outline" onClick={aoSalvar} disabled={salvando || carregando || erro}>
          <Save aria-hidden />
          {salvando ? "Salvando…" : "Salvar alocações"}
        </Button>
      }
    >
      {carregando ? <p className="text-muted-foreground">Carregando equipamentos ativos…</p> : null}
      {erro ? (
        <Aviso tom="erro">
          Não foi possível carregar os equipamentos. Recarregue a página para tentar novamente.
        </Aviso>
      ) : null}
      {!carregando && !erro && demandas.length === 0 ? (
        <p className="text-muted-foreground">Nenhuma etapa produtiva ativa para este item.</p>
      ) : null}

      <div className="flex flex-col gap-3">
        {demandas.map((d) => {
          const aloc = alocacaoDe(d);
          const sel = equipamentos.find((e) => e.id === aloc?.equipamentoId);
          const elegiveis = eligibleEquipment(equipamentos, d);
          const compativeis = compatibleEquipment(equipamentos, d);
          const conf = sel ? checkEquipmentDimensions(sel, d.formato) : null;
          const sugestoes = compativeis.filter((e) => e.id !== sel?.id).slice(0, 2);
          return (
            <article key={chave(d)} className="rounded-md border border-border bg-muted/40 p-4">
              <div className="grid gap-3 xl:grid-cols-4">
                <div>
                  <p className="peso-titulo">{d.etapaLabel}</p>
                  <p className="texto-small text-muted-foreground">
                    {d.componenteNome} · {d.setor}
                  </p>
                  <p className="texto-codigo texto-small text-muted-foreground">
                    {formatDemandDimensions(d.formato)} · base: {d.unidadeBase}
                  </p>
                </div>
                <Rotulado
                  rotulo="Equipamento selecionado"
                  className="xl:col-span-2"
                  ajuda={sel ? `Limite: ${formatLimitesEquipamento(sel)}` : undefined}
                >
                  <SelectNativo
                    aria-label={`Equipamento para ${d.etapaLabel} de ${d.componenteNome}`}
                    value={aloc?.equipamentoId ?? ""}
                    onChange={(e) => escolher(d, e.target.value)}
                  >
                    <option value="">Selecione uma máquina ativa</option>
                    {elegiveis.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nome}
                        {e.produtividade_hora
                          ? ` — ${e.produtividade_hora.toLocaleString("pt-BR")}/h`
                          : ""}
                      </option>
                    ))}
                  </SelectNativo>
                </Rotulado>
                <div className="flex flex-col gap-2">
                  <Rotulado rotulo="Custo/hora (R$)">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={!aloc}
                      value={aloc?.custoHora ?? 0}
                      onChange={(e) =>
                        ajustar(d, { custoHora: Math.max(0, Number(e.target.value) || 0) })
                      }
                    />
                  </Rotulado>
                  <Marcar
                    marcado={aloc?.aplicarCustoHora ?? false}
                    desabilitado={!aloc || aloc.produtividadeHora == null}
                    aoMudar={(v) => ajustar(d, { aplicarCustoHora: v })}
                  >
                    Usar custo/hora no cálculo
                  </Marcar>
                </div>
              </div>

              {conf?.status === "incompatible" ? (
                <div className="mt-3">
                  <Aviso tom="erro">
                    <p className="flex items-center gap-1.5 peso-titulo">
                      <TriangleAlert aria-hidden className="size-icone-sm" />
                      {conf.message}
                    </p>
                    {sugestoes.length > 0 ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span>Sugestão compatível:</span>
                        {sugestoes.map((e) => (
                          <Button
                            key={e.id}
                            size="sm"
                            variant="outline"
                            onClick={() => escolher(d, e.id)}
                          >
                            {e.nome}
                          </Button>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1">
                        Nenhuma outra máquina ativa deste setor comporta o formato informado.
                      </p>
                    )}
                  </Aviso>
                </div>
              ) : null}
              {conf?.status === "missing" ? (
                <div className="mt-3">
                  <Aviso tom="atencao">{conf.message}</Aviso>
                </div>
              ) : null}
              {conf?.status === "compatible" ? (
                <p className="mt-3 flex items-center gap-1.5 texto-small text-primary">
                  <Check aria-hidden className="size-icone-sm" />
                  Formato compatível{conf.rotated ? " usando rotação de 90°" : ""}.
                </p>
              ) : null}
              {conf?.status === "unbounded" ? (
                <p className="mt-3 texto-small text-muted-foreground">
                  Equipamento sem limites dimensionais cadastrados; confirme a operação com a
                  produção.
                </p>
              ) : null}

              {aloc && resultados.length > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-2 texto-small text-muted-foreground">
                  <Clock3 aria-hidden className="size-icone-sm" />
                  {resultados.map((r) => (
                    <span key={r.quantidade}>
                      <strong className="peso-medio text-foreground">
                        {r.quantidade.toLocaleString("pt-BR")} un:
                      </strong>{" "}
                      {formatHours(horas(d, r))}
                    </span>
                  ))}
                  {aloc.produtividadeHora == null ? (
                    <span>Cadastre a produtividade para estimar o tempo.</span>
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      {selecionadas.length > 0 ? (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="texto-rotulo text-muted-foreground">Recursos e equipamentos alocados</h3>
          <div className="mt-2 overflow-x-auto rounded-md border border-border">
            <table className="w-full texto-small">
              <thead>
                <tr className="bg-muted text-left text-muted-foreground">
                  <th className="px-3 py-2 font-normal">Setor</th>
                  <th className="px-3 py-2 font-normal">Equipamento selecionado</th>
                  <th className="px-3 py-2 text-right font-normal">Produtividade (un/h)</th>
                  <th className="px-3 py-2 font-normal">Tempo estimado (h)</th>
                  <th className="px-3 py-2 font-normal">Limite de formato</th>
                </tr>
              </thead>
              <tbody>
                {selecionadas.map((a) => {
                  const d = demandas.find((x) => chave(x) === chave(a))!;
                  const eq = equipamentos.find((e) => e.id === a.equipamentoId);
                  return (
                    <tr key={chave(a)} className="border-t border-border">
                      <td className="px-3 py-2 text-muted-foreground">
                        {a.setor}
                        <span className="block">
                          {a.componenteNome} · {a.etapaLabel}
                        </span>
                      </td>
                      <td className="px-3 py-2 peso-medio">{a.equipamentoNome}</td>
                      <td className="px-3 py-2 text-right num">
                        {a.produtividadeHora?.toLocaleString("pt-BR") ?? "—"}
                      </td>
                      <td className="px-3 py-2 num">
                        {resultados.map((r) => (
                          <span key={r.quantidade} className="block">
                            {r.quantidade.toLocaleString("pt-BR")} un: {formatHours(horas(d, r))}
                          </span>
                        ))}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {eq ? formatLimitesEquipamento(eq) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
      {selecionadas.length === 0 && demandas.length > 0 && !carregando ? (
        <div className="mt-3">
          <Selo>Nenhuma máquina alocada</Selo>
        </div>
      ) : null}
    </Bloco>
  );
}
