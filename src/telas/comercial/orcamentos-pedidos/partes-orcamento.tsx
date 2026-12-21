import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import {
  BOPP_TYPE_LABELS,
  CLICHE_MATERIAL_LABELS,
  HOT_FOIL_LABELS,
  INK_TYPE_LABELS,
  PROCESS_LABELS,
  type BudgetBoppType,
  type BudgetClicheMaterial,
  type BudgetHotFoilType,
  type BudgetInkType,
  type BudgetParameters,
  type ProcessKey,
} from "@/lib/s1/budget-parameters";
import { parsePercent } from "@/lib/s1/markup-divisor";
import {
  BUDGET_SUBSTRATES,
  brl,
  findSubstrateForMaterial,
  parseCores,
  type CalcResult,
} from "@/lib/s1/orcamento-calc";
import { cn } from "@/lib/utils";
import { Marcar, Rotulado } from "./comum";
import type { ComponenteOrcamento } from "./orcamento-salvo";

/** Seção recolhível (S1: Accordion). */
export function Recolhivel({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details className="group border-t border-border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-3 peso-medio">
        {titulo}
        <ChevronDown aria-hidden className="size-icone-sm fluido group-open:rotate-180" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

export interface LinhaCusto {
  rotulo: string;
  valor: (r: CalcResult) => string;
  forte?: boolean;
  destaque?: boolean;
}

/** Bloco de custo com uma coluna por tiragem (S1: CostBlock). */
export function BlocoCusto({
  etiqueta,
  titulo,
  descricao,
  resultados,
  linhas,
}: {
  etiqueta: string;
  titulo: string;
  descricao: string;
  resultados: CalcResult[];
  linhas: LinhaCusto[];
}) {
  return (
    <section className="rounded-md border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <span className="rounded-sm bg-secondary px-2 py-0.5 texto-rotulo text-secondary-foreground">
          {etiqueta}
        </span>
        <h3 className="texto-h3">{titulo}</h3>
      </div>
      <p className="mt-1 texto-small text-muted-foreground">{descricao}</p>
      {resultados.length === 0 ? (
        <p className="mt-3 rounded-md border border-dashed border-border bg-muted p-4 text-center texto-small text-muted-foreground">
          Sem quantidades para calcular.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full texto-small">
            <thead>
              <tr className="border-b border-border">
                <th className="py-2 text-left font-normal text-muted-foreground">Item</th>
                {resultados.map((r) => (
                  <th key={r.quantidade} className="py-2 text-right peso-titulo num">
                    {r.quantidade.toLocaleString("pt-BR")} un
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.rotulo} className="border-b border-border last:border-0">
                  <td
                    className={cn(
                      "py-2 text-left",
                      l.forte ? "peso-titulo" : "text-muted-foreground",
                    )}
                  >
                    {l.rotulo}
                  </td>
                  {resultados.map((r) => (
                    <td
                      key={r.quantidade}
                      className={cn(
                        "py-2 text-right num",
                        l.destaque ? "peso-titulo text-primary" : l.forte && "peso-titulo",
                      )}
                    >
                      {l.valor(r)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

type CampoParametro = [keyof BudgetParameters, string];
export const CAMPOS_IMPRESSAO: CampoParametro[] = [
  ["chapa", "Valor por chapa (R$/cor)"],
  ["acertoImpressao", "Acerto de impressão (R$/cor)"],
  ["velocidadeImpressora", "Velocidade impressora (fl/h)"],
  ["horaImpressora", "Hora-máquina impressora (R$/h)"],
  ["coberturaTinta", "% cobertura de tinta"],
  ["tintaCmykKg", "Tinta CMYK (R$/kg)"],
  ["tintaPantoneKg", "Tinta Pantone / especial (R$/kg)"],
  ["tintaMetalicaKg", "Tinta metálica / ouro (R$/kg)"],
  ["tintaSerigrafiaKg", "Tinta serigrafia / silk (R$/kg)"],
];
export const CAMPOS_SUBSTRATO: CampoParametro[] = [
  ["quebraMinimaFolhas", "Quebra mínima acerto (folhas)"],
];
export const CAMPOS_ACABAMENTO: CampoParametro[] = [
  ["boppM2", "BOPP brilho / outros (R$/m²)"],
  ["boppFoscoM2", "BOPP fosco (R$/m²)"],
  ["boppPrataM2", "BOPP prata (R$/m²)"],
  ["boppPretoBrilhoM2", "BOPP preto brilho (R$/m²)"],
  ["minimoBopp", "Mínimo BOPP (R$)"],
  ["vernizAguaM2", "Verniz água / offset (R$/m²)"],
  ["uvTotalM2", "UV total (R$/m²)"],
  ["telaUv", "Tela UV localizado (R$)"],
  ["acertoUv", "Acerto UV localizado (R$)"],
  ["uvMilheiro", "UV localizado (R$/milheiro)"],
  ["acertoCorte", "Acerto corte/vinco (R$)"],
  ["corteMilheiro", "Corte/vinco (R$/milheiro)"],
  ["clicheZinco", "Clichê zinco (R$/un)"],
  ["clicheLatao", "Clichê latão (R$/un)"],
  ["clicheAluminio", "Clichê alumínio (R$/un)"],
  ["acertoRelevo", "Acerto relevo (R$)"],
  ["relevoMilheiro", "Relevo (R$/milheiro)"],
  ["hotMilheiro", "Hotstamping (R$/milheiro)"],
  ["clicheLarguraCm", "Largura do clichê (cm)"],
  ["clicheAlturaCm", "Altura do clichê (cm)"],
  ["fitaHotOuroM2", "Fita hot ouro (R$/m²)"],
  ["fitaHotOuroPetM2", "Fita ouro para PET (R$/m²)"],
  ["fitaHotRoseM2", "Fita hot rose (R$/m²)"],
  ["fitaHotPinkM2", "Fita hot pink (R$/m²)"],
  ["colagemMo", "Colagem MO (R$/milheiro)"],
  ["colagemCola", "Cola (R$/milheiro)"],
  ["acertoColagem", "Acerto colagem (R$)"],
];
export const CAMPOS_EMBALAGEM: CampoParametro[] = [
  ["unidadesCaixa", "Unidades por caixa"],
  ["caixaEmbarque", "Caixa de embarque (R$)"],
  ["montagemUnidade", "Montagem manual (R$/un.)"],
];

/** Campo decimal que aceita vírgula (S1: DecimalCostInput). */
export function CampoDecimal({
  rotulo,
  valor,
  aoMudar,
}: {
  rotulo: string;
  valor: number;
  aoMudar: (n: number) => void;
}) {
  const [texto, setTexto] = useState(String(valor).replace(".", ","));
  return (
    <Input
      type="text"
      inputMode="decimal"
      aria-label={rotulo}
      value={texto}
      aria-invalid={!Number.isFinite(valor) || valor < 0}
      onChange={(e) => {
        setTexto(e.target.value);
        aoMudar(parsePercent(e.target.value));
      }}
    />
  );
}

export function GradeParametros({
  titulo,
  campos,
  parametros,
  aoMudar,
}: {
  titulo: string;
  campos: CampoParametro[];
  parametros: BudgetParameters;
  aoMudar: (p: BudgetParameters) => void;
}) {
  return (
    <div className="border-t border-border pt-4">
      <h4 className="mb-3 texto-rotulo text-muted-foreground">{titulo}</h4>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {campos.map(([k, rotulo]) => (
          <Rotulado key={k} rotulo={rotulo}>
            <CampoDecimal
              rotulo={rotulo}
              valor={parametros[k]}
              aoMudar={(v) => aoMudar({ ...parametros, [k]: v })}
            />
          </Rotulado>
        ))}
      </div>
    </div>
  );
}

const numeroOuVazio = (v: string) => (v === "" ? undefined : Math.max(0, Number(v) || 0));

/** Linha de componente técnico editável (S1: card de cada override). */
export function EditorComponente({
  c,
  aoMudar,
  aoTrocarSubstrato,
}: {
  c: ComponenteOrcamento;
  aoMudar: (patch: Partial<ComponenteOrcamento>) => void;
  aoTrocarSubstrato: (id: string) => void;
}) {
  const folhaFixa = findSubstrateForMaterial(c.substrateId).unidadeCobranca === "folha";
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-muted/40 p-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Rotulado rotulo="Nome" className="xl:col-span-2">
          <Input
            value={c.nome}
            onChange={(e) => aoMudar({ nome: e.target.value })}
            placeholder="Principal, miolo, berço…"
          />
        </Rotulado>
        <Rotulado rotulo="Substrato" className="xl:col-span-2">
          <SelectNativo
            value={c.substrateId}
            onChange={(e) => aoTrocarSubstrato(e.target.value)}
            aria-label={`Substrato de ${c.nome}`}
          >
            {BUDGET_SUBSTRATES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
                {s.unidadeCobranca === "folha" ? " 800×1000 mm" : ""} — {brl(s.valorKg)}/
                {s.unidadeCobranca === "folha" ? "folha" : "kg"}
              </option>
            ))}
            {!BUDGET_SUBSTRATES.some((s) => s.id === c.substrateId) ? (
              <option value={c.substrateId}>{c.substrateId}</option>
            ) : null}
          </SelectNativo>
        </Rotulado>
        <Rotulado rotulo="Bocas / poses">
          <Input
            type="number"
            min="1"
            value={c.poses}
            onChange={(e) => aoMudar({ poses: Math.max(1, Number(e.target.value) || 1) })}
          />
        </Rotulado>
        <Rotulado rotulo="Cores" ajuda="0x0 = sem impressão">
          <Input
            value={c.cores}
            onChange={(e) => aoMudar({ cores: e.target.value })}
            placeholder="4x0"
          />
        </Rotulado>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Rotulado rotulo="Gramatura (g/m²)">
          <Input
            type="number"
            min="1"
            step="1"
            disabled={folhaFixa}
            value={c.gramatura ?? ""}
            onChange={(e) => aoMudar({ gramatura: numeroOuVazio(e.target.value) })}
          />
        </Rotulado>
        <Rotulado rotulo="Largura da folha (mm)">
          <Input
            type="number"
            min="1"
            step="1"
            disabled={folhaFixa}
            value={c.folhaLarguraMm ?? ""}
            onChange={(e) => aoMudar({ folhaLarguraMm: numeroOuVazio(e.target.value) })}
          />
        </Rotulado>
        <Rotulado rotulo="Altura da folha (mm)">
          <Input
            type="number"
            min="1"
            step="1"
            disabled={folhaFixa}
            value={c.folhaAlturaMm ?? ""}
            onChange={(e) => aoMudar({ folhaAlturaMm: numeroOuVazio(e.target.value) })}
          />
        </Rotulado>
      </div>
      <p className="texto-small text-muted-foreground">
        {folhaFixa
          ? "Paraná 1,6 mm: formato fixo 800×1000 mm; preço multiplicado pelas folhas com quebra, sem conversão por gramatura."
          : "A marca define apenas preço/kg e prazo. Gramatura e formato vêm da ficha técnica e podem ser ajustados neste componente."}
      </p>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <Marcar marcado={c.hasFaca} aoMudar={(v) => aoMudar({ hasFaca: v })}>
          Faca
        </Marcar>
        <Marcar marcado={c.facaExistente} aoMudar={(v) => aoMudar({ facaExistente: v })}>
          Faca existente (não orçar ferramental novo)
        </Marcar>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.entries(PROCESS_LABELS) as [ProcessKey, string][]).map(([k, rotulo]) => (
          <Marcar
            key={k}
            marcado={c.processes[k]}
            aoMudar={(v) => aoMudar({ processes: { ...c.processes, [k]: v } })}
          >
            {rotulo}
          </Marcar>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {parseCores(c.cores) > 0 ? (
          <Rotulado rotulo="Tipo de tinta">
            <SelectNativo
              value={c.tintaTipo}
              onChange={(e) => aoMudar({ tintaTipo: e.target.value as BudgetInkType })}
            >
              {Object.entries(INK_TYPE_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </SelectNativo>
          </Rotulado>
        ) : null}
        {c.processes.bopp ? (
          <Rotulado rotulo="Tipo de BOPP">
            <SelectNativo
              value={c.boppTipo}
              onChange={(e) => aoMudar({ boppTipo: e.target.value as BudgetBoppType })}
            >
              {Object.entries(BOPP_TYPE_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </SelectNativo>
          </Rotulado>
        ) : null}
        {c.processes.relevo || c.processes.hot ? (
          <Rotulado rotulo="Material do clichê">
            <SelectNativo
              value={c.clicheMaterial}
              onChange={(e) => aoMudar({ clicheMaterial: e.target.value as BudgetClicheMaterial })}
            >
              {Object.entries(CLICHE_MATERIAL_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </SelectNativo>
          </Rotulado>
        ) : null}
        {c.processes.hot ? (
          <Rotulado rotulo="Fita de hotstamping">
            <SelectNativo
              value={c.fitaHotTipo}
              onChange={(e) => aoMudar({ fitaHotTipo: e.target.value as BudgetHotFoilType })}
            >
              {Object.entries(HOT_FOIL_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </SelectNativo>
          </Rotulado>
        ) : null}
      </div>
      {c.aproveitamentoRaw ? (
        <p className="flex flex-wrap items-center gap-2 texto-small text-muted-foreground">
          Aproveitamento: <span className="texto-codigo">{c.aproveitamentoRaw}</span>
          {c.folhaLarguraMm && c.folhaAlturaMm ? (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">
              Formato real de compra: {c.folhaLarguraMm}×{c.folhaAlturaMm} mm
            </span>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
