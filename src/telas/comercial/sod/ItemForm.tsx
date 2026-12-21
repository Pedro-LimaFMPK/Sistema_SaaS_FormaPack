import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ArrowRight, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import {
  acabamentoFinishingId,
  acabamentosDaCategoria,
  acabamentosQuery,
  type Acabamento,
} from "@/lib/s1/acabamentos";
import { designerOptions } from "@/lib/s1/designers";
import {
  ACOPLAMENTO_OPTIONS,
  applyRules,
  CATEGORIES,
  FINISHINGS,
  MODELS,
  type AcoplamentoOption,
  type CategoryId,
  type Config,
  type FinishingId,
  type RuleNotice,
} from "@/lib/s1/pricing";
import { isPapelEspecial, substratosDaCategoria, substratosQuery } from "@/lib/s1/substratos";
import { cn } from "@/lib/utils";
import { FileUploader } from "./FileUploader";
import { FinishingGrid } from "./FinishingGrid";
import { MeasurementGuide } from "./MeasurementGuide";
import { ModelIcon } from "./ModelIcon";
import { formatCores, parseCores, type LadoImpressao } from "./regras";

/**
 * Porte de S1 ItemForm: assistente em 3 passos (categoria → modelo → detalhes)
 * com as mesmas regras de acabamentos (applyRules), cores, papel especial,
 * hotstamping/relevo/cordão, anexos e o aviso de configuração incompleta.
 */
const LADOS: { value: LadoImpressao; title: string; sub: string }[] = [
  { value: "frente", title: "Impressão frente", sub: "Apenas um lado (NxN → Nx0)" },
  { value: "frente-verso", title: "Impressão frente e verso", sub: "Ambos os lados (NxN)" },
  { value: "sem", title: "Sem impressão", sub: "Substrato sem cores" },
];

const ACOPLAMENTO_ROTULO: Record<string, string> = {
  "1.2mm": "Paraná 1.2mm",
  "1.6mm": "Paraná 1.6mm (Padrão)",
  "2.0mm": "Paraná 2.0mm",
};

type Passo = "category" | "model" | "details";

function Campo({
  rotulo,
  children,
  className,
  icone,
}: {
  rotulo: string;
  children: (id: string) => ReactNode;
  className?: string;
  icone?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <Label htmlFor={id} className="flex items-center gap-1.5">
        {icone}
        {rotulo}
      </Label>
      {children(id)}
    </div>
  );
}

function CabecalhoSecao({ n, titulo, dica }: { n: number; titulo: string; dica?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-2 border-b border-border pb-2">
      <span className="texto-rotulo text-primary">Seção {n}</span>
      <h4 className="texto-h3">{titulo}</h4>
      {dica ? <span className="ml-auto texto-small text-muted-foreground">{dica}</span> : null}
    </div>
  );
}

export function ItemForm({
  config,
  onChange,
  onNotices,
  itemId,
  mode = "edit",
  onSave,
  onCancel,
  showInternalFields = false,
}: {
  config: Config;
  onChange: (c: Config) => void;
  onNotices?: (n: RuleNotice[]) => void;
  itemId: string;
  mode?: "new" | "edit";
  onSave?: () => void;
  onCancel?: () => void;
  /** Campos de uso interno (Aproveitamento, Designer). */
  showInternalFields?: boolean;
}) {
  const model = MODELS.find((m) => m.id === config.modelId) ?? MODELS[0]!;
  const { data: substratosAtivos = [], isLoading: carregandoSubstratos } = useQuery(
    substratosQuery(true),
  );
  const { data: acabamentosAtivos = [] } = useQuery(acabamentosQuery(true));
  const acabamentosLinha = useMemo(
    () => acabamentosDaCategoria(acabamentosAtivos, model.category),
    [acabamentosAtivos, model.category],
  );
  const materiais = useMemo(
    () => substratosDaCategoria(substratosAtivos, model.category).map((s) => s.nome),
    [substratosAtivos, model.category],
  );
  const categoriaAnterior = useRef(model.category);
  const [passo, setPasso] = useState<Passo>(mode === "new" ? "category" : "details");
  const [categoriaAtiva, setCategoriaAtiva] = useState<CategoryId>(model.category);
  const detalhesRef = useRef<HTMLDivElement>(null);
  const [confirmarIncompleto, setConfirmarIncompleto] = useState(false);

  // Trocou de categoria: o substrato que não pertence à nova linha é limpo (S1).
  useEffect(() => {
    if (categoriaAnterior.current === model.category) return;
    categoriaAnterior.current = model.category;
    if (carregandoSubstratos) return;
    if (!materiais.includes(config.material)) onChange({ ...config, material: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.category, carregandoSubstratos]);

  const set = <K extends keyof Config>(k: K, v: Config[K]) => {
    const next = { ...config, [k]: v };
    const nextModel = MODELS.find((m) => m.id === next.modelId) ?? model;
    const allowedFinishingIds =
      acabamentosAtivos.length > 0
        ? acabamentosDaCategoria(acabamentosAtivos, nextModel.category).map(acabamentoFinishingId)
        : undefined;
    const { config: limpo, notices } = applyRules(next, { allowedFinishingIds });
    onChange(limpo);
    onNotices?.(notices);
    setConfirmarIncompleto(false);
  };

  const alternarAcabamento = (id: FinishingId) =>
    set(
      "finishings",
      config.finishings.includes(id)
        ? config.finishings.filter((x) => x !== id)
        : [...config.finishings, id],
    );
  const alternarVerso = (id: FinishingId) => {
    const lista = config.finishingsVerso ?? [];
    set("finishingsVerso", lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);
  };

  if (passo === "category") {
    return (
      <div className="flex flex-col gap-4">
        <header>
          <p className="texto-rotulo text-primary">Passo 1 de 3</p>
          <h3 className="texto-h3">Escolha a categoria da embalagem</h3>
        </header>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategoriaAtiva(cat.id);
                setPasso("model");
              }}
              className="group flex flex-col items-start gap-1 rounded-md border border-border bg-card px-5 py-5 text-left fluido hover:-translate-y-px hover:border-primary"
            >
              <span className="peso-titulo group-hover:text-primary">{cat.label}</span>
              <span className="texto-small text-muted-foreground">{cat.sub}</span>
            </button>
          ))}
        </div>
        {onCancel ? (
          <div className="flex justify-end">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancelar
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  if (passo === "model") {
    const lista = MODELS.filter((m) => m.category === categoriaAtiva);
    const rotuloCat = CATEGORIES.find((c) => c.id === categoriaAtiva)?.label;
    return (
      <div className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-fit"
            onClick={() => setPasso("category")}
          >
            <ArrowLeft aria-hidden />
            Categorias
          </Button>
          <h3 className="texto-h3">
            Passo 2 · Escolha o modelo <span className="text-muted-foreground">— {rotuloCat}</span>
          </h3>
        </header>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {lista.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                set("modelId", m.id);
                setPasso("details");
                setTimeout(
                  () => detalhesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
                  50,
                );
              }}
              className="group flex items-center gap-3 rounded-md border border-border bg-card px-4 py-3 text-left fluido hover:border-primary hover:bg-muted"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-sm bg-muted">
                <ModelIcon
                  id={m.id}
                  className="size-7 text-muted-foreground group-hover:text-primary"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate peso-titulo">{m.name}</span>
                <span className="block truncate texto-small text-muted-foreground">
                  {m.description}
                </span>
              </span>
              <ArrowRight
                aria-hidden
                className="size-icone-sm text-muted-foreground group-hover:text-primary"
              />
            </button>
          ))}
        </div>
      </div>
    );
  }

  const temAnexos = config.attachments.length > 0;
  const extras = config.finishings.filter((id) => {
    const f = FINISHINGS.find((x) => x.id === id);
    // Acabamentos do cadastro ("novo:…") também contam como extras.
    return (f && f.group !== "printing") || (!f && id.startsWith("novo:"));
  });
  const temExtras = extras.length > 0;
  const incompleto = !temAnexos || !temExtras;
  const { side, n1, n2 } = parseCores(config.cores);
  const papelEspecial = isPapelEspecial(config.material);

  const selecionados = config.finishings
    .map((id) => acabamentosLinha.find((a) => acabamentoFinishingId(a) === id))
    .filter((a): a is Acabamento => !!a);
  const temHot =
    config.finishings.some((id) => ["hot-dourado", "hot-prata", "hot-outros"].includes(id)) ||
    selecionados.some((a) => a.grupo === "Estampagem / Hotstamping");
  const temRelevo =
    config.finishings.some((id) => ["relevo", "alto-relevo", "baixo-relevo"].includes(id)) ||
    selecionados.some((a) => a.grupo === "Relevos");
  const temCordaoOutros = config.finishings.includes("cordao-outros");

  function clicarSalvar() {
    if (!onSave) return;
    if (incompleto && !confirmarIncompleto) return void setConfirmarIncompleto(true);
    onSave();
  }

  return (
    <div ref={detalhesRef} className="flex flex-col gap-6">
      <div className="flex items-center gap-3 rounded-md border border-border bg-muted p-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-sm bg-card">
          <ModelIcon id={model.id} className="size-7 text-primary" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="texto-rotulo text-muted-foreground">
            {CATEGORIES.find((c) => c.id === model.category)?.label}
          </p>
          <p className="truncate peso-titulo">{model.name}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setPasso("model")}>
          Trocar modelo
        </Button>
      </div>

      <section>
        <CabecalhoSecao n={1} titulo="Identificação e dimensões" />
        <MeasurementGuide
          width={config.width}
          depth={config.length}
          height={config.height}
          onChange={(k, v) =>
            k === "width" ? set("width", v) : k === "depth" ? set("length", v) : set("height", v)
          }
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-6">
          <Campo
            rotulo="Nome do produto *"
            className="sm:col-span-2"
            icone={<Tag aria-hidden className="size-3.5 text-primary" />}
          >
            {(id) => (
              <Input
                id={id}
                value={config.nomeProduto ?? ""}
                onChange={(e) => set("nomeProduto", e.target.value)}
                placeholder="Ex: Caixa Kit Natal, Sacola Institucional P"
                required
              />
            )}
          </Campo>
          <Campo rotulo="Substrato / papel" className="sm:col-span-2">
            {(id) => (
              <SelectNativo
                id={id}
                value={config.material}
                onChange={(e) => set("material", e.target.value)}
              >
                <option value="">
                  {carregandoSubstratos
                    ? "Carregando..."
                    : materiais.length
                      ? "Selecione o substrato"
                      : "Nenhum substrato cadastrado para esta categoria"}
                </option>
                {config.material && !materiais.includes(config.material) ? (
                  <option value={config.material}>{config.material} (atual)</option>
                ) : null}
                {materiais.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </SelectNativo>
            )}
          </Campo>
          <Campo rotulo="Quantidade" className="sm:col-span-2">
            {(id) => (
              <Input
                id={id}
                value={config.quantity ?? ""}
                placeholder="Ex: 500 ou 1.000 / 2.000 / 3.000"
                onChange={(e) => set("quantity", e.target.value)}
              />
            )}
          </Campo>
          <label className="flex min-h-alvo-toque cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3 texto-small fluido hover:border-input sm:col-span-3">
            <input
              type="checkbox"
              checked={!!config.necessitaMockup}
              onChange={(e) => set("necessitaMockup", e.target.checked)}
              className="size-4 accent-primary"
            />
            Necessita mockup
            <span className="text-muted-foreground">(mockup em branco antes da produção)</span>
          </label>
          {model.category === "caixa-rigida" ? (
            <Campo rotulo="Acoplamento (papel Paraná) *" className="sm:col-span-2">
              {(id) => (
                <SelectNativo
                  id={id}
                  value={config.acoplamento ?? "1.6mm"}
                  onChange={(e) => set("acoplamento", e.target.value as AcoplamentoOption)}
                >
                  {ACOPLAMENTO_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {ACOPLAMENTO_ROTULO[o]}
                    </option>
                  ))}
                </SelectNativo>
              )}
            </Campo>
          ) : null}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <span className="texto-rotulo text-foreground">Impressão</span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {LADOS.map((o) => {
              const on = side === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    if (o.value === "sem") set("cores", formatCores("sem", 0, 0));
                    else if (o.value === "frente") set("cores", formatCores("frente", n1 || 4, 0));
                    else set("cores", formatCores("frente-verso", n1 || 4, n2 || 4));
                  }}
                  className={cn(
                    "flex flex-col items-start rounded-md border px-3 py-2.5 text-left fluido",
                    on ? "border-primary bg-secondary" : "border-border bg-card hover:border-input",
                  )}
                >
                  <span className="peso-titulo">{o.title}</span>
                  <span className="texto-small text-muted-foreground">{o.sub}</span>
                </button>
              );
            })}
          </div>
          {side !== "sem" ? (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <SelectNativo
                aria-label="Cores frente"
                className="w-32"
                value={n1}
                onChange={(e) =>
                  set(
                    "cores",
                    formatCores(side, Number(e.target.value), side === "frente" ? 0 : n2),
                  )
                }
              >
                {Array.from({ length: 10 }, (_, i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </SelectNativo>
              <span aria-hidden className="texto-h3 text-muted-foreground">
                ×
              </span>
              <SelectNativo
                aria-label="Cores verso"
                className="w-32"
                value={n2}
                disabled={side === "frente"}
                onChange={(e) => set("cores", formatCores(side, n1, Number(e.target.value)))}
              >
                {Array.from({ length: 10 }, (_, i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </SelectNativo>
              <span className="ml-2 texto-small text-muted-foreground">
                Resultado:{" "}
                <span className="peso-titulo text-foreground">
                  {formatCores(side, n1, side === "frente" ? 0 : n2)}
                </span>
              </span>
            </div>
          ) : null}
        </div>

        {papelEspecial ? (
          <div className="mt-3 flex flex-col gap-2">
            <Campo rotulo="Especifique o tipo de papel *">
              {(id) => (
                <Input
                  id={id}
                  value={config.papelEspecialDetalhe ?? ""}
                  onChange={(e) => set("papelEspecialDetalhe", e.target.value)}
                  placeholder="Ex: Color Plus Los Angeles, Markato, etc."
                  required
                />
              )}
            </Campo>
            <p className="flex items-center gap-1.5 texto-small text-destaque">
              <AlertTriangle aria-hidden className="size-icone-sm" />
              Papéis especiais não permitem laminação.
            </p>
          </div>
        ) : null}
      </section>

      {showInternalFields ? (
        <section>
          <CabecalhoSecao
            n={2}
            titulo="Desenvolvimento técnico"
            dica="Preenchido pelo time interno"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Aproveitamento">
              {(id) => (
                <Input
                  id={id}
                  value={config.aproveitamento ?? ""}
                  onChange={(e) => set("aproveitamento", e.target.value)}
                  placeholder="Ex: 6 up — folha 66×96 cm"
                />
              )}
            </Campo>
            <Campo rotulo="Designer responsável">
              {(id) => (
                <SelectNativo
                  id={id}
                  value={config.designerResponsavel ?? ""}
                  onChange={(e) => set("designerResponsavel", e.target.value)}
                >
                  <option value="">Selecione o designer…</option>
                  {designerOptions(config.designerResponsavel).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </SelectNativo>
              )}
            </Campo>
          </div>
        </section>
      ) : null}

      <section>
        <CabecalhoSecao
          n={3}
          titulo="Acabamentos e acessórios"
          dica={`${extras.length} extra(s) selecionado(s)`}
        />
        <FinishingGrid
          config={config}
          onToggle={alternarAcabamento}
          onToggleVerso={alternarVerso}
          acabamentos={acabamentosLinha}
        />
        {temHot || temRelevo || temCordaoOutros ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {temHot ? (
              <Campo rotulo="Cor do hotstamping *">
                {(id) => (
                  <Input
                    id={id}
                    value={config.hotstampingCor ?? ""}
                    onChange={(e) => set("hotstampingCor", e.target.value)}
                    placeholder="Ex: Rose Gold, Ouro Velho, Prata, etc."
                  />
                )}
              </Campo>
            ) : null}
            {temHot || temRelevo ? (
              <Campo rotulo="Formato do clichê (opcional)">
                {(id) => (
                  <Input
                    id={id}
                    value={config.hotRelevoFormato ?? ""}
                    onChange={(e) => set("hotRelevoFormato", e.target.value)}
                    placeholder="Ex: 10x5cm, apenas na logo, etc."
                  />
                )}
              </Campo>
            ) : null}
            {temCordaoOutros ? (
              <Campo rotulo="Descreva o tipo de cordão *" className="sm:col-span-2">
                {(id) => (
                  <Input
                    id={id}
                    value={config.cordaoOutrosDetalhe ?? ""}
                    onChange={(e) => set("cordaoOutrosDetalhe", e.target.value)}
                    placeholder="Ex: cordão de algodão trançado 5mm, cor preta"
                    required
                  />
                )}
              </Campo>
            ) : null}
          </div>
        ) : null}
      </section>

      <section>
        <CabecalhoSecao
          n={4}
          titulo="Arquivos de apoio e observações"
          dica={`${config.attachments.length} arquivo(s)`}
        />
        <FileUploader
          itemId={itemId}
          attachments={config.attachments}
          onChange={(attachments) => onChange({ ...config, attachments })}
        />
        <Campo rotulo="Observações técnicas" className="mt-4">
          {(id) => (
            <Textarea
              id={id}
              rows={3}
              value={config.observations}
              onChange={(e) => set("observations", e.target.value)}
              placeholder="Notas para desenvolvimento: tolerâncias, tintas especiais, amostras, prazos..."
              className="resize-none"
            />
          )}
        </Campo>
      </section>

      {onSave ? (
        <div className="sticky bottom-0 -mx-5 border-t border-border bg-card px-5 py-4">
          {confirmarIncompleto ? (
            <div role="alert" className="mb-3 rounded-md border border-destructive bg-card p-3">
              <p className="peso-titulo text-destructive">Atenção — configuração incompleta</p>
              <p className="mt-1 texto-small">
                Você {!temAnexos && "não anexou arquivos de apoio"}
                {!temAnexos && !temExtras && " e "}
                {!temExtras && "não selecionou nenhum acabamento extra"}. Tem certeza que deseja
                salvar esta embalagem assim?
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmarIncompleto(false)}
                >
                  Revisar
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setConfirmarIncompleto(false);
                    onSave();
                  }}
                >
                  Sim, salvar mesmo assim
                </Button>
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="texto-small text-muted-foreground">
              {temAnexos ? "Arquivos anexados" : "Sem arquivos"} ·{" "}
              {temExtras ? `${extras.length} acabamento(s)` : "Sem acabamentos extras"}
            </p>
            <div className="flex gap-2">
              {onCancel ? (
                <Button type="button" variant="outline" onClick={onCancel}>
                  Cancelar
                </Button>
              ) : null}
              <Button type="button" onClick={clicarSalvar}>
                Salvar embalagem
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
