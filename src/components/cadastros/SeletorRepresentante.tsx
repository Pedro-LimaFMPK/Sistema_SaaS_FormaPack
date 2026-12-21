import { SelectNativo } from "@/components/ui/select-nativo";
import { useTabela } from "@/lib/cadastros/dados";
import {
  COLUNAS_REPRESENTANTE,
  acharPorNome,
  type Representante,
} from "@/lib/cadastros/representantes";

/** Representantes do cadastro (D-028), em ordem alfabética. */
export function useRepresentantes() {
  return useTabela<Representante>("representantes", {
    ordem: ["nome"],
    select: COLUNAS_REPRESENTANTE,
  });
}

/**
 * Escolha do representante comercial do cliente. Lista os ativos e mantém o
 * atual mesmo se estiver inativo. Um nome antigo sem cadastro (texto da S.O.D.)
 * aparece como opção "sem cadastro" até alguém escolher um representante.
 */
export function SeletorRepresentante({
  id,
  valorId,
  nome,
  aoMudar,
  disabled,
  className,
}: {
  id?: string;
  valorId: string | null | undefined;
  /** Nome gravado (usado quando não há id). */
  nome?: string | null;
  aoMudar: (rep: { id: string | null; nome: string }) => void;
  disabled?: boolean;
  className?: string;
}) {
  const q = useRepresentantes();
  const lista = q.data ?? [];
  const atual =
    (valorId ? lista.find((r) => r.id === valorId) : undefined) ?? acharPorNome(lista, nome);
  const semCadastro = !atual && nome?.trim() ? nome.trim() : null;
  const opcoes = lista.filter((r) => r.ativo || r.id === atual?.id);
  const valor = atual?.id ?? (semCadastro ? "__texto" : "");

  return (
    <SelectNativo
      id={id}
      className={className}
      disabled={disabled || q.isLoading}
      value={valor}
      onChange={(e) => {
        const v = e.target.value;
        if (v === "__texto") return;
        const rep = lista.find((r) => r.id === v);
        aoMudar({ id: rep?.id ?? null, nome: rep?.nome ?? "" });
      }}
    >
      <option value="">{q.isLoading ? "Carregando…" : "Sem representante"}</option>
      {semCadastro ? <option value="__texto">{semCadastro} (sem cadastro)</option> : null}
      {opcoes.map((r) => (
        <option key={r.id} value={r.id}>
          {r.nome}
          {r.ativo ? "" : " (inativo)"}
        </option>
      ))}
    </SelectNativo>
  );
}
