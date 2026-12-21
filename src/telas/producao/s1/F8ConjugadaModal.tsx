/** Porte de S1 src/components/F8ConjugadaModal.tsx — nova F8 conjugada (várias peças numa faca). */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DialogFooter } from "./ui";
import { searchClientsFn, type ClientRecord } from "@/lib/s1/clients.functions";
import { saveRequestFn } from "@/lib/s1/requests.functions";
import { supabase } from "@/lib/supabase/client";
import { substratosQuery } from "@/lib/s1/substratos";
import {
  emptyClient,
  newF8ManualId,
  newItemId,
  type PackagingRequest,
  type RequestItem,
} from "@/lib/s1/requests";
import {
  instrucaoConjugada,
  nomeConjugacao,
  posesDistribuidas,
  validarConjugacao,
  type ItemConjugado,
} from "@/lib/s1/f8-conjugada";
import { uploadEngineeringFile, deleteEngineeringFile } from "@/lib/s1/uploads";

const control =
  "w-full rounded-md border border-input bg-background px-3 py-2 texto-body text-foreground";

export function F8ConjugadaModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const searchClients = useServerFn(searchClientsFn);
  const save = useServerFn(saveRequestFn);
  const [clientQuery, setClientQuery] = useState("");
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [client, setClient] = useState<ClientRecord | null>(null);
  const [clientLoading, setClientLoading] = useState(false);
  const [facaQuery, setFacaQuery] = useState("");
  const [facaId, setFacaId] = useState("");
  const [titulo, setTitulo] = useState("");
  const [items, setItems] = useState<ItemConjugado[]>([
    { produto_nome: "", poses: 1, tipo: "Produto" },
    { produto_nome: "", poses: 1, tipo: "Produto" },
  ]);
  const [papel, setPapel] = useState("");
  const [impressao, setImpressao] = useState("Offset");
  const [lados, setLados] = useState("Frente");
  const [maquina, setMaquina] = useState("");
  const [formatoX, setFormatoX] = useState("");
  const [formatoY, setFormatoY] = useState("");
  const [referencia, setReferencia] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const { data: substratos = [], isError: substrateError } = useQuery(substratosQuery());
  const {
    data: facas = [],
    isLoading: facasLoading,
    isError: facaError,
  } = useQuery({
    queryKey: ["facas-conjugacao", facaQuery],
    queryFn: async () => {
      let query = supabase()
        .from("facas")
        .select("id,numero,referencia,produto,total_poses")
        .eq("ativo", "Sim")
        .order("numero")
        .limit(100);
      const text = facaQuery.trim().replace(/[,()%]/g, "");
      if (text)
        query = query.or(
          `numero.ilike.%${text}%,referencia.ilike.%${text}%,produto.ilike.%${text}%`,
        );
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
  const faca = facas.find((f) => f.id === facaId);
  const total = faca?.total_poses ?? null;
  const invalid = validarConjugacao(items, total);
  const instruction = instrucaoConjugada(items);

  useEffect(() => {
    let active = true;
    if (clientQuery.trim().length < 2) {
      setClients([]);
      return;
    }
    const timer = setTimeout(() => {
      setClientLoading(true);
      searchClients({ data: { query: clientQuery } })
        .then((data) => {
          if (active) setClients(data);
        })
        .catch(() => {
          if (active) toast.error("Não foi possível buscar clientes.");
        })
        .finally(() => {
          if (active) setClientLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [clientQuery, searchClients]);

  async function create() {
    if (saving || invalid || !client || !faca || !titulo.trim() || !papel || !file) return;
    setSaving(true);
    let path: string | undefined;
    try {
      const id = newF8ManualId();
      const itemId = newItemId();
      const uploaded = await uploadEngineeringFile(file, id, "desenho", itemId);
      path = uploaded.path;
      const now = new Date().toISOString();
      const produto = nomeConjugacao(items);
      const color = {
        cromia: true,
        cmyk: { c: true, m: true, y: true, k: true },
        pantoneAtivo: false,
        pantoneList: [],
        tintaEspecialAtiva: false,
        tintaBrancaSilk: false,
        tintaEspecialOutra: "",
        swatchHex: {},
      };
      const technicalForm = {
        produto,
        substratoReal: papel,
        aproveitamento: `${total} poses`,
        codigoFaca: faca.numero || faca.referencia || "",
        tipoImpressao: impressao,
        ladosImpressao: lados,
        referenciaCor: referencia,
        maquinaImpressao: maquina,
        formatoAbertoX: formatoX,
        formatoAbertoY: formatoY,
        observacoesGerais: instruction,
        artAssetPath: path,
        frente: color,
        verso: color,
        acabamentos: [],
        hotstampingCores: [],
        revisoes: [],
        statusProducao: "Aguardando Fechamento",
      };
      const request: PackagingRequest = {
        id,
        createdAt: now,
        updatedAt: now,
        status: "Finalizado",
        semSod: true,
        origemRegistro: "F8_MANUAL",
        client: { ...emptyClient(), ...client, clienteId: client.id },
        items: [
          {
            itemId,
            modelId: "outros-tags",
            nomeProduto: produto,
            width: 0,
            height: 0,
            length: 0,
            material: "",
            gramatura: "",
            cores: lados,
            quantity: "",
            finishings: [],
            observations: instruction,
            attachments: [],
          } as unknown as RequestItem,
        ],
        isConjugada: true,
        tituloConjugacao: titulo.trim(),
        itensConjugados: items,
        facaConjugadaId: faca.id,
        previewMontagemUrl: path,
        f8: {
          componentes: ["Montagem Conjugada"],
          produtos: [{ itemId, nome: produto, comps: ["Montagem Conjugada"] }],
          forms: { [`${itemId}::Montagem Conjugada`]: technicalForm },
          statusF8: "Aguardando Fechamento",
          updatedAt: now,
        },
      };
      await save({ data: { request } });
      toast.success("F8 Conjugada criada.");
      onCreated(id);
    } catch (error) {
      if (path) await deleteEngineeringFile(path).catch(() => undefined);
      toast.error(error instanceof Error ? error.message : "Falha ao criar conjugação.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className="flex max-h-[90dvh] w-[min(94vw,48rem)] flex-col gap-4 overflow-y-auto p-6"
      >
        <DialogTitle className="texto-h3">Nova F8 Conjugada</DialogTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="texto-body peso-medio" htmlFor="conj-cliente">
              Cliente
            </label>
            {client ? (
              <div className="flex items-center justify-between gap-2 border-b border-border py-2">
                <span className="texto-body">
                  {client.codigoCliente} — {client.nomeFantasia || client.name}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setClient(null);
                    setClientQuery("");
                  }}
                >
                  Trocar
                </Button>
              </div>
            ) : (
              <>
                <input
                  id="conj-cliente"
                  className={control}
                  placeholder="Código, nome ou CNPJ"
                  value={clientQuery}
                  onChange={(e) => setClientQuery(e.target.value)}
                />
                {clientLoading && <LoaderCircle className="mt-2 size-4 animate-spin" />}
                {clientQuery.length >= 2 && (
                  <div className="max-h-40 overflow-y-auto">
                    {clients.map((c) => (
                      <Button
                        className="h-auto w-full justify-start whitespace-normal py-2 text-left"
                        key={c.id}
                        variant="ghost"
                        onClick={() => {
                          setClient(c);
                          setClientQuery("");
                        }}
                      >
                        {c.codigoCliente} — {c.nomeFantasia || c.name} / {c.name}
                      </Button>
                    ))}
                    {!clientLoading && clients.length === 0 && (
                      <p className="py-2 texto-body text-muted-foreground">
                        Nenhum cliente encontrado.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
          <label className="texto-body peso-medio sm:col-span-2">
            Título da conjugação
            <input
              className={control}
              placeholder="CONJUGAÇÃO - INTENSE SECRET / STANDART"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
            />
          </label>
          <div className="sm:col-span-2">
            <label htmlFor="conj-faca-search" className="texto-body peso-medio">
              Faca do Catálogo
            </label>
            <input
              id="conj-faca-search"
              className={control}
              placeholder="Buscar faca por código ou produto"
              value={facaQuery}
              onChange={(e) => {
                setFacaQuery(e.target.value);
                setFacaId("");
              }}
            />
            <select
              aria-label="Faca do Catálogo"
              className={`${control} mt-2`}
              value={facaId}
              onChange={(e) => setFacaId(e.target.value)}
            >
              <option value="">{facasLoading ? "Carregando facas…" : "Selecionar faca"}</option>
              {facas.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.numero || f.referencia || "Sem código"} —{" "}
                  {f.total_poses ? `${f.total_poses} poses` : "poses não cadastradas"} — {f.produto}
                </option>
              ))}
            </select>
            {facaError && (
              <p className="texto-body text-destructive">Não foi possível carregar as facas.</p>
            )}
          </div>
        </div>
        <section className="border-y border-border py-4">
          <h3 className="mb-3 peso-medio">Produtos e poses</h3>
          {items.map((item, i) => (
            <div
              className="mb-3 grid grid-cols-[minmax(0,1fr)_4.375rem_2.25rem] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_6.875rem_4.375rem_2.25rem]"
              key={i}
            >
              <label className="texto-small text-muted-foreground">
                Produto {i + 1}
                <input
                  aria-label={`Produto ${i + 1}`}
                  className={control}
                  value={item.produto_nome}
                  onChange={(e) =>
                    setItems((all) =>
                      all.map((it, n) => (n === i ? { ...it, produto_nome: e.target.value } : it)),
                    )
                  }
                />
              </label>
              <select
                aria-label={`Tipo do produto ${i + 1}`}
                className={`${control} col-start-1 row-start-2 sm:col-start-auto sm:row-start-auto`}
                value={item.tipo}
                onChange={(e) =>
                  setItems((all) =>
                    all.map((it, n) => (n === i ? { ...it, tipo: e.target.value } : it)),
                  )
                }
              >
                <option>Produto</option>
                <option>Berço</option>
                <option>Cartucho</option>
                <option>Caixa</option>
              </select>
              <label className="col-start-2 row-start-1 texto-small text-muted-foreground sm:col-start-auto sm:row-start-auto">
                Poses
                <input
                  aria-label={`Poses do produto ${i + 1}`}
                  className={control}
                  type="number"
                  min="1"
                  step="1"
                  value={item.poses}
                  onChange={(e) =>
                    setItems((all) =>
                      all.map((it, n) => (n === i ? { ...it, poses: Number(e.target.value) } : it)),
                    )
                  }
                />
              </label>
              <Button
                className="col-start-3 row-start-1 sm:col-start-auto sm:row-start-auto"
                variant="ghost"
                size="icon"
                aria-label={`Remover produto ${i + 1}`}
                disabled={items.length <= 2}
                onClick={() => setItems((all) => all.filter((_, n) => n !== i))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setItems((all) => [...all, { produto_nome: "", poses: 1, tipo: "Produto" }])
              }
            >
              <Plus />
              Adicionar produto
            </Button>
            <strong className={invalid ? "text-destructive" : "text-primary"}>
              Poses distribuídas: {posesDistribuidas(items)} / {total ?? "—"}
            </strong>
          </div>
          {invalid && (
            <p role="status" className="mt-2 texto-small text-destructive">
              {invalid}
            </p>
          )}
        </section>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="texto-body peso-medio sm:col-span-2">
            Substrato / Papel
            <select
              aria-label="Substrato / Papel"
              className={control}
              value={papel}
              onChange={(e) => setPapel(e.target.value)}
            >
              <option value="">Selecionar papel comum</option>
              {substratos.map((s) => (
                <option key={s.id} value={s.nome}>
                  {s.nome}
                </option>
              ))}
            </select>
            {substrateError && (
              <span className="text-destructive">Não foi possível carregar os substratos.</span>
            )}
          </label>
          <label className="texto-body peso-medio">
            Impressão
            <select
              className={control}
              value={impressao}
              onChange={(e) => setImpressao(e.target.value)}
            >
              <option>Offset</option>
              <option>Digital</option>
              <option>Flexografia</option>
              <option>Sem impressão</option>
            </select>
          </label>
          <label className="texto-body peso-medio">
            Lados de Impressão
            <select className={control} value={lados} onChange={(e) => setLados(e.target.value)}>
              <option>Frente</option>
              <option>Frente e Verso</option>
              <option>Sem Impressão</option>
            </select>
          </label>
          <label className="texto-body peso-medio">
            Máquina
            <input
              className={control}
              value={maquina}
              onChange={(e) => setMaquina(e.target.value)}
            />
          </label>
          <label className="texto-body peso-medio">
            Referência de Cor
            <input
              className={control}
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
            />
          </label>
          <label className="texto-body peso-medio">
            Largura da folha (mm)
            <input
              className={control}
              type="number"
              min="1"
              value={formatoX}
              onChange={(e) => setFormatoX(e.target.value)}
            />
          </label>
          <label className="texto-body peso-medio">
            Altura da folha (mm)
            <input
              className={control}
              type="number"
              min="1"
              value={formatoY}
              onChange={(e) => setFormatoY(e.target.value)}
            />
          </label>
          <label className="texto-body peso-medio sm:col-span-2">
            Preview da montagem (PNG/PDF)
            <input
              aria-label="Preview da montagem"
              className={`${control} mt-1`}
              type="file"
              accept=".png,.pdf,image/png,application/pdf"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f && !/\.(png|pdf)$/i.test(f.name)) {
                  toast.error("Selecione um PNG ou PDF.");
                  setFile(null);
                  e.target.value = "";
                } else setFile(f ?? null);
              }}
            />
          </label>
        </div>
        <div className="border-l-4 border-primary bg-muted p-3">
          <span className="texto-small peso-medio text-muted-foreground">
            Instruções de Produção
          </span>
          <p className="break-words texto-body peso-titulo">{instruction}</p>
        </div>
        <DialogFooter className="border-t-0 px-0 pb-0">
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={saving || !!invalid || !client || !titulo.trim() || !papel || !file}
            onClick={() => void create()}
          >
            {saving && <LoaderCircle className="animate-spin" />}
            {saving ? "Criando…" : "Criar e abrir F8 Conjugada"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
