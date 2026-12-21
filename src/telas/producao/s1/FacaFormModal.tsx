/** Porte de S1 src/components/FacaFormModal.tsx — cadastro/edição de ferramental. */
import { useState } from "react";
import { toast } from "sonner";
import { CATEGORIES } from "@/lib/s1/pricing";
import {
  atualizarFaca,
  criarFaca,
  linkPlantaTecnica,
  uploadPlantaTecnica,
  TIPOS_COMPONENTE,
  type FacaInput,
  type FacaRow,
} from "@/lib/s1/facas";

interface Props {
  faca: FacaRow | null;
  onClose: () => void;
  onSaved: () => void;
}

const emptyForm: FacaInput = {
  produto: "",
  cliente: "",
  referencia: "",
  numero: "",
  categoria: CATEGORIES[0]?.label ?? "",
  tipo_componente: "Único",
  l: null,
  a: null,
  p: null,
  ativo: "Sim",
  pdf: null,
};

export function FacaFormModal({ faca, onClose, onSaved }: Props) {
  const editando = !!faca;
  const [form, setForm] = useState<FacaInput>(
    faca
      ? {
          produto: faca.produto ?? "",
          total_poses: faca.total_poses ?? null,
          cliente: faca.cliente ?? "",
          referencia: faca.referencia ?? "",
          numero: faca.numero ?? "",
          categoria: faca.categoria ?? CATEGORIES[0]?.label ?? "",
          tipo_componente: faca.tipo_componente ?? "Único",
          l: faca.l ?? null,
          a: faca.a ?? null,
          p: faca.p ?? null,
          ativo: faca.ativo ?? "Sim",
          pdf: faca.pdf ?? null,
        }
      : emptyForm,
  );
  const [salvando, setSalvando] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const set = <K extends keyof FacaInput>(k: K, v: FacaInput[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const salvar = async () => {
    if (!form.produto.trim()) {
      toast.error("Informe o Nome do Produto.");
      return;
    }
    setSalvando(true);
    if (form.total_poses != null && (!Number.isInteger(form.total_poses) || form.total_poses < 1)) {
      toast.error("O total de poses deve ser inteiro e positivo.");
      setSalvando(false);
      return;
    }
    try {
      if (faca) await atualizarFaca(faca.id, form);
      else await criarFaca(form);
      toast.success(editando ? "Ferramental atualizado com sucesso." : "Ferramental cadastrado.");
      onSaved();
    } catch {
      toast.error("Não foi possível salvar o ferramental.");
    } finally {
      setSalvando(false);
    }
  };

  const enviarPlanta = async (file: File) => {
    if (!faca) {
      toast.error("Salve o cadastro antes de anexar a planta técnica.");
      return;
    }
    setEnviando(true);
    try {
      const path = await uploadPlantaTecnica(faca.id, file);
      set("pdf", path);
      toast.success("Planta técnica enviada.");
    } catch {
      toast.error("Falha ao enviar a planta técnica.");
    } finally {
      setEnviando(false);
    }
  };

  const copiarLink = async () => {
    if (!form.pdf) return;
    try {
      const url = await linkPlantaTecnica(form.pdf);
      await navigator.clipboard.writeText(url);
      toast.success("Link da planta copiado (válido por 7 dias).");
    } catch {
      toast.error("Não foi possível gerar o link da planta.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4">
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-card p-5 shadow-lg">
        <h3 className="texto-body peso-medio text-foreground">
          {editando ? "Editar Ferramental" : "+ Cadastrar Novo Ferramental"}
        </h3>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Nome do Produto">
            <input
              value={form.produto}
              onChange={(e) => set("produto", e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Cliente">
            <input
              value={form.cliente ?? ""}
              onChange={(e) => set("cliente", e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Referência">
            <input
              value={form.referencia ?? ""}
              onChange={(e) => set("referencia", e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Número da Faca">
            <input
              value={form.numero ?? ""}
              onChange={(e) => set("numero", e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Categoria">
            <select
              value={form.categoria ?? ""}
              onChange={(e) => set("categoria", e.target.value)}
              className={inputCls}
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.label}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tipo do Componente">
            <select
              value={form.tipo_componente ?? "Único"}
              onChange={(e) => set("tipo_componente", e.target.value)}
              className={inputCls}
            >
              {TIPOS_COMPONENTE.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Total de poses da faca">
            <input
              type="number"
              min="1"
              step="1"
              value={form.total_poses ?? ""}
              onChange={(e) =>
                set("total_poses", e.target.value === "" ? null : Number(e.target.value))
              }
              className={inputCls}
            />
          </Field>
          <Field label="Largura (mm)">
            <input
              type="number"
              value={form.l ?? ""}
              onChange={(e) => set("l", e.target.value === "" ? null : Number(e.target.value))}
              className={inputCls}
            />
          </Field>
          <Field label="Altura (mm)">
            <input
              type="number"
              value={form.a ?? ""}
              onChange={(e) => set("a", e.target.value === "" ? null : Number(e.target.value))}
              className={inputCls}
            />
          </Field>
          <Field label="Profundidade (mm)">
            <input
              type="number"
              value={form.p ?? ""}
              onChange={(e) => set("p", e.target.value === "" ? null : Number(e.target.value))}
              className={inputCls}
            />
          </Field>
          <Field label="Status">
            <select
              value={form.ativo ?? "Sim"}
              onChange={(e) => set("ativo", e.target.value)}
              className={inputCls}
            >
              <option value="Sim">Ativo</option>
              <option value="Não">Inativo</option>
            </select>
          </Field>
        </div>

        <div className="mt-5 rounded-lg border border-dashed border-border p-4">
          <p className="texto-small peso-titulo uppercase tracking-[0.1em] text-primary">
            Planta Técnica (PDF Vetor)
          </p>
          {editando ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="cursor-pointer rounded-lg border border-border px-3 py-2 texto-small peso-medio text-foreground transition hover:bg-muted">
                {enviando ? "Enviando…" : "Upload de Planta Técnica (PDF Vetor)"}
                <input
                  type="file"
                  accept=".pdf,.ai,application/pdf,application/postscript"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void enviarPlanta(f);
                    e.target.value = "";
                  }}
                />
              </label>
              {form.pdf && (
                <button
                  type="button"
                  onClick={copiarLink}
                  className="rounded-lg bg-primary px-3 py-2 texto-small peso-medio text-primary-foreground"
                >
                  Copiar Link da Planta Vetor
                </button>
              )}
            </div>
          ) : (
            <p className="mt-2 texto-small text-muted-foreground">
              Salve o cadastro para anexar a planta técnica.
            </p>
          )}
          {form.pdf && (
            <p className="mt-2 break-all texto-small text-muted-foreground">{form.pdf}</p>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3 py-2 texto-small peso-medio text-muted-foreground hover:bg-muted"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={salvando}
            onClick={salvar}
            className="rounded-lg bg-primary px-4 py-2 texto-small peso-medio text-primary-foreground disabled:opacity-50"
          >
            {salvando ? "Salvando…" : "Salvar Alterações"}
          </button>
        </div>
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded-md border border-border bg-card px-2.5 py-2 texto-body text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block texto-small peso-titulo uppercase tracking-[0.1em] text-primary">
        {label}
      </span>
      {children}
    </label>
  );
}
