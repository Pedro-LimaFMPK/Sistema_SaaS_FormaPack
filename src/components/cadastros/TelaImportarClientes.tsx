import { useState, type CSSProperties } from "react";
import { ArrowRight, FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ds/Card";
import { Button } from "@/components/ui/button";
import { SelectNativo } from "@/components/ui/select-nativo";
import { useRecarregar } from "@/lib/cadastros/dados";
import {
  CAMPOS_DESTINO,
  corpoGravacao,
  mapearAutomatico,
  montarRegistros,
  resolverAlvo,
  type ClienteExistente,
} from "@/lib/cadastros/importacao";
import {
  COLUNAS_REPRESENTANTE,
  acharPorNome,
  nomesSemCadastro,
  type Representante,
} from "@/lib/cadastros/representantes";
import { exigirBanco, textoErro } from "@/lib/gravacao";
import { cn } from "@/lib/utils";

/**
 * Porte do Importer de S1: planilha .csv/.xlsx do Metrics → clientes.
 * Mesmo CNPJ ou código atualiza; os demais são criados, sem duplicar.
 */
export function TelaImportarClientes() {
  const recarregar = useRecarregar();
  const [arquivo, setArquivo] = useState("");
  const [cabecalhos, setCabecalhos] = useState<string[]>([]);
  const [linhas, setLinhas] = useState<Record<string, unknown>[]>([]);
  const [mapa, setMapa] = useState<Record<string, string>>({});
  const [rodando, setRodando] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [resultado, setResultado] = useState("");
  const [arrastando, setArrastando] = useState(false);

  async function lerArquivo(file: File) {
    setResultado("");
    setProgresso(0);
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array", codepage: 65001 });
    const planilha = wb.Sheets[wb.SheetNames[0]!]!;
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(planilha, {
      defval: "",
      raw: false,
    });
    const hs = json.length ? Object.keys(json[0]!) : [];
    setArquivo(file.name);
    setCabecalhos(hs);
    setLinhas(json);
    setMapa(mapearAutomatico(hs));
  }

  async function importar() {
    if (!Object.values(mapa).includes("razao_social"))
      return void toast.error("Mapeie a coluna de Razão Social.");
    setRodando(true);
    setProgresso(0);
    try {
      const db = exigirBanco();
      const registros = montarRegistros(linhas, mapa);
      const total = registros.length || 1;
      const { data: existentes, error: erroLeitura } = await db
        .from("clientes")
        .select("id, codigo, documento");
      if (erroLeitura) return void toast.error("Não foi possível ler os clientes existentes.");
      const base = (existentes ?? []) as ClienteExistente[];

      // Representantes (D-028): resolve o nome da planilha e cria os que faltam.
      const { data: reps, error: erroReps } = await db
        .from("representantes")
        .select(COLUNAS_REPRESENTANTE);
      if (erroReps) return void toast.error("Não foi possível ler os representantes.");
      const listaReps = (reps ?? []) as unknown as Representante[];
      const novos = nomesSemCadastro(
        registros.map((r) => r.representante_nome as string | undefined),
        listaReps,
      );
      if (novos.length) {
        const { data: criados, error: erroNovos } = await db
          .from("representantes")
          .insert(novos.map((nome) => ({ nome })))
          .select(COLUNAS_REPRESENTANTE);
        if (erroNovos) return void toast.error("Não foi possível criar os representantes novos.");
        listaReps.push(...((criados ?? []) as unknown as Representante[]));
      }
      const idRepresentante = (nome: string) => acharPorNome(listaReps, nome)?.id;

      let atualizados = 0;
      let inseridos = 0;
      let falhas = 0;
      const erros: string[] = [];
      for (const [i, reg] of registros.entries()) {
        const alvo = resolverAlvo(reg, base);
        const corpo = corpoGravacao(reg, alvo, idRepresentante);
        const { error } = alvo
          ? await db.from("clientes").update(corpo).eq("id", alvo.id)
          : await db.from("clientes").insert(corpo);
        if (error) {
          falhas++;
          erros.push(`${reg.codigo || reg.razao_social}: ${error.message}`);
        } else if (alvo) atualizados++;
        else inseridos++;
        setProgresso(Math.round(((i + 1) / total) * 100));
      }
      setProgresso(100);
      const msg = `Carga concluída: ${atualizados} cliente(s) atualizado(s) e ${inseridos} novo(s) cadastrado(s).${
        novos.length ? ` Representantes criados: ${novos.join(", ")}.` : ""
      }${falhas ? ` ${falhas} com erro: ${[...new Set(erros)].slice(0, 2).join(" | ")}` : ""}`;
      setResultado(msg);
      if (falhas) toast.warning(msg);
      else toast.success(msg);
      await Promise.all([recarregar("clientes"), recarregar("representantes")]);
    } catch (e) {
      toast.error(textoErro(e));
    } finally {
      setRodando(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastando(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void lerArquivo(f);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-10 text-center fluido",
          arrastando
            ? "scale-[1.01] border-destaque bg-accent"
            : "border-border bg-card hover:border-input hover:bg-muted",
        )}
      >
        <span className="grid size-14 place-items-center rounded-full bg-secondary text-secondary-foreground">
          {arquivo ? (
            <FileSpreadsheet aria-hidden className="size-7" />
          ) : (
            <Upload aria-hidden className="size-7" />
          )}
        </span>
        <span className="texto-h3">
          {arquivo || "Arraste ou clique para escolher o arquivo .csv ou .xlsx"}
        </span>
        <span className="texto-small text-muted-foreground">
          {linhas.length
            ? `${linhas.length.toLocaleString("pt-BR")} linha(s) encontradas`
            : "Planilha de clientes do Metrics. Mesmo CNPJ ou código atualiza; os demais são criados. A coluna de negociante, representante ou vendedor é ligada ao cadastro de representantes pelo nome (os que não existem são criados)."}
        </span>
        <input
          type="file"
          accept=".csv,.xlsx,.xls"
          className="sr-only"
          onChange={(e) => e.target.files?.[0] && void lerArquivo(e.target.files[0])}
        />
      </label>

      {cabecalhos.length > 0 ? (
        <>
          <Card className="gap-4 p-6">
            <h3 className="texto-h3">Mapeamento de colunas</h3>
            <ul className="cascata grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {cabecalhos.map((h, i) => (
                <li
                  key={h}
                  style={{ "--i": i } as CSSProperties}
                  className="flex items-center gap-2 rounded-md border border-border p-2"
                >
                  <span className="flex-1 truncate texto-small" title={h}>
                    {h}
                  </span>
                  <ArrowRight aria-hidden className="size-icone-sm text-muted-foreground" />
                  <SelectNativo
                    aria-label={`Destino da coluna ${h}`}
                    value={mapa[h] ?? ""}
                    onChange={(e) => setMapa((m) => ({ ...m, [h]: e.target.value }))}
                    className="w-44"
                  >
                    <option value="">(ignorar)</option>
                    {CAMPOS_DESTINO.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </SelectNativo>
                </li>
              ))}
            </ul>
          </Card>

          <div className="overflow-x-auto rounded-md border border-border bg-card">
            <table className="w-full texto-small">
              <thead className="bg-muted">
                <tr>
                  {cabecalhos.map((h) => (
                    <th
                      key={h}
                      className="px-3 py-2 text-left font-normal texto-rotulo text-muted-foreground whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {linhas.slice(0, 5).map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    {cabecalhos.map((h) => (
                      <td key={h} className="px-3 py-1.5 whitespace-nowrap">
                        {String(r[h] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <Button onClick={importar} disabled={rodando}>
                <Upload aria-hidden />
                {rodando
                  ? "Importando…"
                  : `Importar ${linhas.length.toLocaleString("pt-BR")} cliente(s)`}
              </Button>
            </div>
            {rodando || progresso > 0 ? (
              <div className="flex max-w-xl flex-col gap-1">
                <div
                  className="h-2.5 overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-valuenow={progresso}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-primary fluido"
                    style={{ width: `${progresso}%` }}
                  />
                </div>
                <span className="texto-small text-muted-foreground num">
                  {progresso}% processado
                </span>
              </div>
            ) : null}
            {resultado ? <p className="text-foreground">{resultado}</p> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
