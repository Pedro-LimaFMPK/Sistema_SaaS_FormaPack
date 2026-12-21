/** Porte de S1 src/components/AprovacaoArteButton.tsx — link de aprovação digital da arte. */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { createAprovacaoFn, type Aprovacao } from "@/lib/s1/aprovacoes.functions";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { DialogHeader } from "./ui";

type Aprov = Pick<
  Aprovacao,
  | "id"
  | "token"
  | "status"
  | "revisao"
  | "produto"
  | "validador_nome"
  | "validado_em"
  | "justificativa"
  | "form_key"
  | "created_at"
  | "request_id"
  | "origem"
>;

export function aprovacaoUrl(token: string) {
  return `${window.location.origin}/aprovar-arte/${token}`;
}

/** Aprovações de uma ficha (mais recente primeiro), em tempo real. */
export function useAprovacoes(requestId: string | undefined) {
  const [rows, setRows] = useState<Aprov[]>([]);
  useEffect(() => {
    if (!requestId) return;
    const sb = supabase();
    let alive = true;
    const load = () =>
      sb
        .from("aprovacoes_arte")
        .select("*")
        .eq("request_id", requestId)
        .order("created_at", { ascending: false })
        .then(({ data }) => {
          if (alive) setRows((data ?? []) as Aprov[]);
        });
    void load();
    const ch = sb
      .channel(`aprov-${requestId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "aprovacoes_arte",
          filter: `request_id=eq.${requestId}`,
        },
        () => void load(),
      )
      .subscribe();
    return () => {
      alive = false;
      void sb.removeChannel(ch);
    };
  }, [requestId]);
  return rows;
}

export function AprovacaoStatusBadge({
  a,
}: {
  a: Pick<Aprov, "status" | "validador_nome"> | undefined;
}) {
  if (!a) return null;
  const cls =
    a.status === "aprovado"
      ? "bg-status-concluida-bg text-status-concluida-fg border-status-concluida"
      : a.status === "reprovado"
        ? "bg-status-parada-bg text-status-parada-fg border-status-parada"
        : "bg-status-setup-bg text-status-setup-fg border-status-setup";
  const label =
    a.status === "aprovado"
      ? `Arte aprovada${a.validador_nome ? ` por ${a.validador_nome}` : ""}`
      : a.status === "reprovado"
        ? `Arte reprovada${a.validador_nome ? ` por ${a.validador_nome}` : ""}`
        : "Aprovação pendente";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 texto-small peso-medio",
        cls,
      )}
    >
      {label}
    </span>
  );
}

export function AprovacaoArteButton({
  requestId,
  formKey,
  produto,
  revisao,
}: {
  requestId: string;
  formKey: string;
  produto: string;
  revisao: string;
}) {
  const create = useServerFn(createAprovacaoFn);
  const rows = useAprovacoes(requestId);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [atualId, setAtualId] = useState<string | null>(null);
  const daComp = rows.filter((r) => r.form_key === formKey);
  const doPortal = daComp.filter((r) => r.origem !== "interna");
  const atual = daComp.find((r) => r.id === atualId) ?? doPortal[0] ?? daComp[0];

  async function gerar() {
    setBusy(true);
    try {
      const r = await create({ data: { requestId, formKey, produto, revisao } });
      setAtualId(r.id);
      setOpen(true);
      toast.success("Link de aprovação gerado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar link.");
    } finally {
      setBusy(false);
    }
  }

  function copiar(text: string, msg: string) {
    void navigator.clipboard.writeText(text).then(() => toast.success(msg));
  }
  const msg = atual
    ? `Olá! Segue o link para conferência e aprovação digital da arte do produto *${produto}* (${revisao}):\n\n${aprovacaoUrl(atual.token)}\n\nPor favor, confira textos, cores, dimensões e acabamentos. Você pode deixar comentários diretamente na arte e, ao final, aprovar ou reprovar.\n\nAtenciosamente,\nEquipe Formapack`
    : "";

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => (daComp.length ? setOpen(true) : void gerar())}
        disabled={busy}
        className="internal-only"
      >
        <Link2 aria-hidden />
        {daComp.length ? "Aprovação do Cliente" : "Gerar Link de Aprovação do Cliente"}
        {daComp[0] && <AprovacaoStatusBadge a={daComp[0]} />}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] w-[min(92vw,32rem)] flex-col">
          <DialogHeader>
            <DialogTitle className="texto-h3">Aprovação digital de arte</DialogTitle>
            <DialogDescription className="texto-small text-muted-foreground">
              {produto} · {revisao}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 overflow-y-auto px-6 py-5">
            {atual && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Status:</span>
                  <AprovacaoStatusBadge a={atual} />
                </div>
                {atual.validado_em && (
                  <p className="texto-small text-muted-foreground">
                    Em {new Date(atual.validado_em).toLocaleString("pt-BR")}
                    {atual.origem === "interna" ? " (registrada na ficha F8)" : ""}
                    {atual.justificativa ? ` — ${atual.justificativa}` : ""}
                  </p>
                )}
                {atual.origem !== "interna" && (
                  <>
                    <input
                      readOnly
                      aria-label="Link de conferência"
                      value={aprovacaoUrl(atual.token)}
                      className="w-full rounded-md border border-input bg-muted px-2 py-1.5 texto-small"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onClick={() => copiar(aprovacaoUrl(atual.token), "Link copiado")}
                      >
                        Copiar Link de Conferência
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => copiar(msg, "Mensagem copiada")}
                      >
                        Copiar Mensagem Pronta (WhatsApp / E-mail)
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}
            {daComp.length > 1 && (
              <div className="flex max-h-40 flex-col gap-1 overflow-auto border-t border-border pt-2 texto-small">
                <p className="peso-medio">Histórico de links</p>
                {daComp.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setAtualId(r.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-1 py-0.5 text-left hover:bg-muted"
                  >
                    <span>
                      {r.revisao || "—"} · {new Date(r.created_at).toLocaleDateString("pt-BR")}
                    </span>
                    <AprovacaoStatusBadge a={r} />
                  </button>
                ))}
              </div>
            )}
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void gerar()}>
              <Plus aria-hidden />
              Gerar novo link (nova revisão)
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Última aprovação por ficha, para o Dashboard F8, em tempo real. */
export function useUltimasAprovacoes() {
  const [map, setMap] = useState<Record<string, Aprov>>({});
  useEffect(() => {
    const sb = supabase();
    let alive = true;
    const load = () =>
      sb
        .from("aprovacoes_arte")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1000)
        .then(({ data }) => {
          if (!alive) return;
          const m: Record<string, Aprov> = {};
          for (const r of (data ?? []) as Aprov[]) if (!m[r.request_id]) m[r.request_id] = r;
          setMap(m);
        });
    void load();
    const ch = sb
      .channel(`aprov-all-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "aprovacoes_arte" },
        () => void load(),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "aprovacoes_arte" },
        () => void load(),
      )
      .subscribe();
    return () => {
      alive = false;
      void sb.removeChannel(ch);
    };
  }, []);
  return map;
}
