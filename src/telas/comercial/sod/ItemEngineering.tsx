import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ExternalLink, Plus, Trash2, Upload, Wrench } from "lucide-react";
import { toast } from "sonner";
import { DialogoConfirmar } from "@/components/ds/DialogoFormulario";
import { Selo } from "@/components/ds/Selo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNativo } from "@/components/ui/select-nativo";
import { Textarea } from "@/components/ui/textarea";
import {
  getEngineeringComponents,
  type EngineeringComponent,
  type ItemEngineeringData,
  type RequestItem,
} from "@/lib/s1/requests";
import {
  isPapelEspecial,
  substratoNomeOf,
  substratoPatch,
  substratosQuery,
} from "@/lib/s1/substratos";
import { deleteEngineeringFile, getSignedFileUrl, uploadEngineeringFile } from "@/lib/s1/uploads";
import { DrawingPreview } from "./DrawingPreview";
import { abrirArquivo } from "./arquivos";
import { StatusFicha } from "./StatusSod";

/**
 * Porte de S1 ItemEngineering: ficha técnica por embalagem (componentes com
 * substrato, aproveitamento, faca e desenho técnico; observações; foto do
 * protótipo) e "Concluir Ficha Técnica" com a mesma validação.
 *
 * Diferença: o S1 gravava a ficha inteira a cada tecla digitada; aqui os campos
 * de texto são gravados 600 ms depois da última tecla (e na conclusão).
 */
const novoIdComponente = () =>
  `cmp-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-3)}`;

function principalDoItem(item: RequestItem): EngineeringComponent {
  return {
    id: novoIdComponente(),
    nome: "Principal",
    faca_existente: false,
    ...(item.material ? substratoPatch(item.material) : {}),
    aproveitamento: item.aproveitamento ?? "",
  };
}

export function normalizarFicha(item: RequestItem): ItemEngineeringData {
  const atual = item.engineering;
  const comps = getEngineeringComponents(atual);
  return {
    ...(atual ?? {}),
    observacoesEngenharia: atual?.observacoesEngenharia ?? atual?.observacoesTecnicas ?? "",
    components: comps.length ? comps : [principalDoItem(item)],
  };
}

/** Componente sem substrato, faca ou desenho (ou papel especial sem modelo). */
export function componenteInvalido(
  comps: EngineeringComponent[],
): EngineeringComponent | undefined {
  return comps.find((c) => {
    if (!c.codigoFaca?.trim() || !c.desenhoTecnicoUrl || !substratoNomeOf(c)) return true;
    return isPapelEspecial(substratoNomeOf(c)) && !c.papelEspecialDetalhe?.trim();
  });
}

function Campo({ rotulo, children }: { rotulo: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{rotulo}</Label>
      {children(id)}
    </div>
  );
}

export function ItemEngineering({
  requestId,
  item,
  onChange,
  onConclude,
}: {
  requestId: string;
  item: RequestItem;
  onChange: (next: RequestItem) => Promise<void> | void;
  onConclude?: (next: RequestItem) => Promise<void> | void;
}) {
  const [aberto, setAberto] = useState(true);
  const [ficha, setFicha] = useState<ItemEngineeringData>(() => normalizarFicha(item));
  const [ocupado, setOcupado] = useState(false);
  const [enviandoId, setEnviandoId] = useState<string | null>(null);
  const [removendoId, setRemovendoId] = useState<string | null>(null);
  const { data: substratos = [] } = useQuery(substratosQuery(true));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendente = useRef<ItemEngineeringData | null>(null);
  const itemRef = useRef(item);
  itemRef.current = item;

  const gravarAgora = async (next: ItemEngineeringData) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pendente.current = null;
    await onChange({ ...itemRef.current, engineering: next });
  };

  const persistir = (next: ItemEngineeringData, adiar = false) => {
    setFicha(next);
    if (!adiar) return void gravarAgora(next);
    pendente.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (pendente.current) void gravarAgora(pendente.current);
    }, 600);
  };

  // Ao sair da tela com digitação pendente, grava.
  useEffect(
    () => () => {
      if (timer.current && pendente.current) {
        clearTimeout(timer.current);
        void onChange({ ...itemRef.current, engineering: pendente.current });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const comps = ficha.components ?? [];

  const atualizarComp = (id: string, patch: Partial<EngineeringComponent>, adiar = false) =>
    persistir(
      { ...ficha, components: comps.map((c) => (c.id === id ? { ...c, ...patch } : c)) },
      adiar,
    );

  async function removerComp(id: string) {
    const c = comps.find((x) => x.id === id);
    if (c?.desenhoTecnicoPath)
      await deleteEngineeringFile(c.desenhoTecnicoPath).catch(() => undefined);
    const resto = comps.filter((x) => x.id !== id);
    await gravarAgora({
      ...ficha,
      components: resto.length
        ? resto
        : [{ id: novoIdComponente(), nome: "Principal", faca_existente: false }],
    });
    setFicha((f) => ({ ...f, components: resto.length ? resto : f.components }));
  }

  async function enviarDesenho(id: string, file: File) {
    setEnviandoId(id);
    try {
      const c = comps.find((x) => x.id === id);
      if (c?.desenhoTecnicoPath)
        await deleteEngineeringFile(c.desenhoTecnicoPath).catch(() => undefined);
      const { url, path, name } = await uploadEngineeringFile(
        file,
        requestId,
        "desenho",
        `${item.itemId}-${id}`,
      );
      atualizarComp(id, {
        desenhoTecnicoUrl: url,
        desenhoTecnicoPath: path,
        desenhoTecnicoName: name,
      });
      toast.success("Desenho enviado.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no upload");
    } finally {
      setEnviandoId(null);
    }
  }

  async function enviarPrototipo(file: File) {
    setEnviandoId("__prototipo");
    try {
      if (ficha.fotoPrototipoPath)
        await deleteEngineeringFile(ficha.fotoPrototipoPath).catch(() => undefined);
      const { url, path, name } = await uploadEngineeringFile(
        file,
        requestId,
        "prototipo",
        item.itemId,
      );
      persistir({
        ...ficha,
        fotoPrototipoUrl: url,
        fotoPrototipoPath: path,
        fotoPrototipoName: name,
      });
      toast.success("Foto enviada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no upload");
    } finally {
      setEnviandoId(null);
    }
  }

  async function removerPrototipo() {
    try {
      if (ficha.fotoPrototipoPath)
        await deleteEngineeringFile(ficha.fotoPrototipoPath).catch(() => undefined);
      persistir({
        ...ficha,
        fotoPrototipoUrl: undefined,
        fotoPrototipoPath: undefined,
        fotoPrototipoName: undefined,
      });
      toast.success("Foto removida.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao remover foto");
    }
  }

  async function concluir() {
    if (!comps.length) return void toast.error("Adicione ao menos um componente técnico.");
    const invalido = componenteInvalido(comps);
    if (invalido) {
      return void toast.error(
        `Componente "${invalido.nome || "sem nome"}": preencha Substrato (incl. modelo, se Papel Especial), Código da Faca e envie o Desenho Técnico.`,
      );
    }
    setOcupado(true);
    try {
      if (timer.current) clearTimeout(timer.current);
      pendente.current = null;
      const final: ItemEngineeringData = {
        ...ficha,
        concluida: true,
        concluidaAt: new Date().toISOString(),
      };
      setFicha(final);
      await onConclude?.({ ...itemRef.current, engineering: final });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao concluir");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mt-3 rounded-md border border-border bg-muted">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2 text-left texto-small peso-titulo fluido hover:text-primary"
      >
        <span className="flex flex-wrap items-center gap-2">
          <Wrench aria-hidden className="size-icone-sm" />
          Preencher ficha técnica
          {ficha.concluida ? <StatusFicha concluida iniciada /> : null}
          <Selo tom="verde">
            {comps.length} componente{comps.length === 1 ? "" : "s"}
          </Selo>
        </span>
        <ChevronDown aria-hidden className={`size-icone-sm fluido ${aberto ? "rotate-180" : ""}`} />
      </button>

      {aberto ? (
        <div className="flex flex-col gap-4 border-t border-border p-4">
          {comps.map((c, idx) => {
            const subNome = substratoNomeOf(c);
            const especial = isPapelEspecial(subNome);
            const subRotulo = subNome
              ? especial && c.papelEspecialDetalhe?.trim()
                ? `${subNome} — ${c.papelEspecialDetalhe.trim()}`
                : subNome
              : undefined;
            return (
              <div key={c.id} className="rounded-md border border-border bg-card p-3">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="texto-rotulo text-primary">Componente #{idx + 1}</span>
                    <span className="break-words texto-small text-muted-foreground">
                      {c.nome?.trim() || `Componente ${idx + 1}`} · {subRotulo ?? "—"} ·{" "}
                      {c.aproveitamento?.trim() || "—"}
                    </span>
                  </div>
                  {comps.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={() => setRemovendoId(c.id)}
                    >
                      <Trash2 aria-hidden />
                      Remover
                    </Button>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo rotulo="Nome do componente">
                    {(id) => (
                      <Input
                        id={id}
                        value={c.nome ?? ""}
                        onChange={(e) => atualizarComp(c.id, { nome: e.target.value }, true)}
                        placeholder="Ex: Berço, Luva, Tampa, Miolo"
                      />
                    )}
                  </Campo>
                  <Campo rotulo="Substrato / papel *">
                    {(id) => (
                      <SelectNativo
                        id={id}
                        value={subNome ?? ""}
                        onChange={(e) => atualizarComp(c.id, substratoPatch(e.target.value))}
                      >
                        <option value="">Selecione o papel…</option>
                        {subNome && !substratos.some((s) => s.nome === subNome) ? (
                          <option value={subNome}>{subNome}</option>
                        ) : null}
                        {substratos.map((s) => (
                          <option key={s.id} value={s.nome}>
                            {s.categoria ? `${s.nome} (${s.categoria})` : s.nome}
                          </option>
                        ))}
                      </SelectNativo>
                    )}
                  </Campo>
                  {especial ? (
                    <Campo rotulo="Descreva o modelo do papel *">
                      {(id) => (
                        <Input
                          id={id}
                          value={c.papelEspecialDetalhe ?? ""}
                          onChange={(e) =>
                            atualizarComp(c.id, { papelEspecialDetalhe: e.target.value }, true)
                          }
                          placeholder="Ex: Color Plus Los Angeles, Markato, Splendorgel…"
                        />
                      )}
                    </Campo>
                  ) : null}
                  <Campo rotulo="Aproveitamento">
                    {(id) => (
                      <Input
                        id={id}
                        value={c.aproveitamento ?? ""}
                        onChange={(e) =>
                          atualizarComp(c.id, { aproveitamento: e.target.value }, true)
                        }
                        placeholder="Ex: 6 em 1/2 de 770x1130"
                      />
                    )}
                  </Campo>
                  <Campo rotulo="Código da faca *">
                    {(id) => (
                      <>
                        <Input
                          id={id}
                          value={c.codigoFaca ?? ""}
                          onChange={(e) =>
                            atualizarComp(c.id, { codigoFaca: e.target.value }, true)
                          }
                          placeholder="Ex: 0917"
                        />
                        <label className="mt-1 flex items-start gap-2 texto-small">
                          <input
                            type="checkbox"
                            className="mt-0.5 size-4 accent-primary"
                            checked={c.faca_existente === true}
                            onChange={(e) =>
                              atualizarComp(c.id, { faca_existente: e.target.checked })
                            }
                          />
                          Faca existente (não orçar ferramental novo)
                        </label>
                      </>
                    )}
                  </Campo>
                </div>
                <div className="mt-3">
                  <CampoArquivo
                    rotulo="Desenho técnico / faca *"
                    accept="image/png,image/jpeg,application/pdf"
                    nome={c.desenhoTecnicoName}
                    ref_={c.desenhoTecnicoUrl}
                    enviando={enviandoId === c.id}
                    aoEscolher={(f) => void enviarDesenho(c.id, f)}
                  />
                  <DrawingPreview fileUrl={c.desenhoTecnicoUrl} fileName={c.desenhoTecnicoName} />
                </div>
              </div>
            );
          })}

          <Button
            type="button"
            variant="outline"
            className="border-dashed"
            onClick={() =>
              persistir({
                ...ficha,
                components: [...comps, { id: novoIdComponente(), nome: "", faca_existente: false }],
              })
            }
          >
            <Plus aria-hidden />
            Adicionar componente / substrato técnico
          </Button>

          <Campo rotulo="Observações da engenharia">
            {(id) => (
              <Textarea
                id={id}
                rows={3}
                value={ficha.observacoesEngenharia ?? ""}
                onChange={(e) =>
                  persistir({ ...ficha, observacoesEngenharia: e.target.value }, true)
                }
                placeholder="Notas internas da engenharia sobre este item..."
              />
            )}
          </Campo>

          <CampoArquivo
            rotulo="Foto do protótipo / amostra (opcional)"
            accept="image/png,image/jpeg"
            nome={ficha.fotoPrototipoName}
            ref_={ficha.fotoPrototipoUrl}
            enviando={enviandoId === "__prototipo"}
            aoEscolher={(f) => void enviarPrototipo(f)}
            aoRemover={removerPrototipo}
            comMiniatura
            rotuloRemover="Remover foto"
          />

          <div className="flex justify-end">
            <Button type="button" onClick={() => void concluir()} disabled={ocupado}>
              {ocupado ? "Processando..." : "Concluir ficha técnica"}
            </Button>
          </div>
        </div>
      ) : null}
      <DialogoConfirmar
        aberto={removendoId !== null}
        aoFechar={() => setRemovendoId(null)}
        titulo="Remover componente"
        texto="Tem certeza que deseja remover este componente? Esta ação não poderá ser desfeita."
        rotulo="Remover"
        aoConfirmar={() => {
          const id = removendoId;
          setRemovendoId(null);
          if (id) void removerComp(id).then(() => toast.success("Componente removido."));
        }}
      />
    </div>
  );
}

function CampoArquivo({
  rotulo,
  accept,
  nome,
  ref_,
  enviando,
  aoEscolher,
  aoRemover,
  comMiniatura,
  rotuloRemover = "Remover arquivo",
}: {
  rotulo: string;
  accept: string;
  nome?: string;
  ref_?: string;
  enviando: boolean;
  aoEscolher: (f: File) => void;
  aoRemover?: () => void | Promise<void>;
  comMiniatura?: boolean;
  rotuloRemover?: string;
}) {
  const id = useId();
  const [miniatura, setMiniatura] = useState<string | null>(null);
  useEffect(() => {
    let ativo = true;
    if (!comMiniatura || !ref_) {
      setMiniatura(null);
      return;
    }
    void getSignedFileUrl(ref_).then((u) => ativo && setMiniatura(u ?? null));
    return () => {
      ativo = false;
    };
  }, [ref_, comMiniatura]);

  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{rotulo}</Label>
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border-2 border-dashed border-border bg-card px-3 py-2 texto-small fluido hover:border-primary">
        <span className="min-w-0 flex-1 break-words">
          {enviando ? "Enviando..." : nome || "Selecionar arquivo"}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-secondary px-2 py-1 texto-small text-secondary-foreground">
          <Upload aria-hidden className="size-3.5" />
          {nome ? "Trocar" : "Enviar"}
        </span>
        <input
          id={id}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) aoEscolher(f);
            e.currentTarget.value = "";
          }}
        />
      </label>
      {ref_ ? (
        <div className="mt-1 flex flex-wrap items-center gap-3">
          {comMiniatura && miniatura ? (
            <img
              src={miniatura}
              alt={nome ? `Miniatura de ${nome}` : "Miniatura do arquivo enviado"}
              className="size-14 rounded-sm border border-border object-cover"
            />
          ) : null}
          <Button type="button" variant="ghost" size="sm" onClick={() => void abrirArquivo(ref_)}>
            <ExternalLink aria-hidden />
            Abrir arquivo enviado
          </Button>
          {aoRemover ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive"
              onClick={() => void aoRemover()}
            >
              <Trash2 aria-hidden />
              {rotuloRemover}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
