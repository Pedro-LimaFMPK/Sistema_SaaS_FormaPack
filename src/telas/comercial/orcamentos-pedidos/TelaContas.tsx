import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ds/Card";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Selo } from "@/components/ds/Selo";
import { Pagina } from "@/components/layout/Pagina";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/select-nativo";
import { useTabela } from "@/lib/cadastros/dados";
import { brl } from "@/lib/s1/orcamento-calc";
import type { PropsTela } from "@/telas/registro";
import { montarCarteira, type Agrupamento, type ClienteCarteira } from "./carteira";
import { Aviso, formatarData, mensagemDe, useSolicitacoes } from "./comum";

/**
 * Gerenciamento de contas (novo: o S1 não tinha a tela). Carteira de clientes
 * do cadastro mestre agrupada por vendedor, representante ou empresa, com as
 * S.O.D. e pedidos de cada conta.
 */
const AGRUPAR: { id: Agrupamento; rotulo: string }[] = [
  { id: "vendedor", rotulo: "Vendedor" },
  { id: "representante", rotulo: "Representante" },
  { id: "empresa", rotulo: "Empresa (CNPJ que atende)" },
];

const COLUNAS_CLIENTE =
  "id, codigo, razao_social, nome_fantasia, documento, empresa, representante, vendedor, arquivado";

export default function TelaContas({ modulo, secao }: PropsTela) {
  const qCli = useTabela<ClienteCarteira>("clientes", {
    ordem: ["nome_fantasia"],
    select: COLUNAS_CLIENTE,
  });
  const qReq = useSolicitacoes();
  const [por, setPor] = useState<Agrupamento>("vendedor");
  const [termo, setTermo] = useState("");
  const [soAtivos, setSoAtivos] = useState(false);

  const grupos = useMemo(
    () => montarCarteira(qCli.data ?? [], qReq.data ?? [], por),
    [qCli.data, qReq.data, por],
  );
  const t = termo.trim().toLocaleLowerCase("pt-BR");
  const filtrados = grupos
    .map((g) => ({
      ...g,
      contas: g.contas.filter(
        (c) =>
          (!soAtivos || c.sods > 0 || c.pedidos > 0) &&
          (!t ||
            `${g.responsavel} ${c.cliente.codigo} ${c.cliente.nome_fantasia} ${c.cliente.razao_social}`
              .toLocaleLowerCase("pt-BR")
              .includes(t)),
      ),
    }))
    .filter((g) => g.contas.length > 0);

  const carregando = qCli.isLoading || qReq.isLoading;
  const erro = qCli.isError
    ? mensagemDe(qCli.error, "Falha ao carregar os clientes.")
    : qReq.isError
      ? mensagemDe(qReq.error, "Falha ao carregar as S.O.D.")
      : null;

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao="Carteira de clientes por vendedor, representante ou empresa, com S.O.D. e pedidos de cada conta."
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 texto-rotulo text-muted-foreground">
          Agrupar por
          <SelectNativo value={por} onChange={(e) => setPor(e.target.value as Agrupamento)}>
            {AGRUPAR.map((a) => (
              <option key={a.id} value={a.id}>
                {a.rotulo}
              </option>
            ))}
          </SelectNativo>
        </label>
        <label className="flex min-w-64 flex-1 flex-col gap-1 texto-rotulo text-muted-foreground">
          Buscar
          <Input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Responsável, código ou nome do cliente"
          />
        </label>
        <label className="flex h-alvo-toque items-center gap-2 texto-small">
          <input
            type="checkbox"
            className="accent-primary"
            checked={soAtivos}
            onChange={(e) => setSoAtivos(e.target.checked)}
          />
          Só clientes com S.O.D. ou pedido
        </label>
      </div>

      {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
      {carregando ? (
        <p className="texto-small text-muted-foreground">Carregando a carteira…</p>
      ) : !erro && filtrados.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma conta encontrada"
          texto="Ajuste a busca ou cadastre clientes em Cadastros › Clientes."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filtrados.map((g) => (
            <details key={g.responsavel} className="group" open={filtrados.length <= 3}>
              <summary className="cursor-pointer list-none">
                <Card className="flex-row flex-wrap items-center gap-4">
                  <ChevronDown
                    aria-hidden
                    className="size-icone-sm shrink-0 fluido group-open:rotate-180"
                  />
                  <span className="texto-h3 flex-1">{g.responsavel}</span>
                  <Resumo rotulo="Clientes" valor={`${g.contas.length}`} />
                  <Resumo rotulo="Com movimento" valor={`${g.clientesAtivos}`} />
                  <Resumo rotulo="S.O.D." valor={`${g.sods}`} />
                  <Resumo rotulo="Pedidos" valor={`${g.pedidos}`} />
                  <Resumo rotulo="Vendido" valor={brl(g.valorPedidos)} />
                  <Resumo rotulo="Última atividade" valor={formatarData(g.ultimaAtividade)} />
                </Card>
              </summary>
              <div className="mt-2 overflow-x-auto rounded-md border border-border">
                <table className="w-full texto-small">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left texto-rotulo">Código</th>
                      <th className="px-3 py-2 text-left texto-rotulo">Cliente</th>
                      <th className="px-3 py-2 text-left texto-rotulo">Empresa</th>
                      <th className="px-3 py-2 text-right texto-rotulo">S.O.D.</th>
                      <th className="px-3 py-2 text-right texto-rotulo">Em aberto</th>
                      <th className="px-3 py-2 text-right texto-rotulo">Pedidos</th>
                      <th className="px-3 py-2 text-right texto-rotulo">Vendido</th>
                      <th className="px-3 py-2 text-right texto-rotulo">Última atividade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.contas.map((c) => (
                      <tr key={c.cliente.id} className="border-t border-border">
                        <td className="px-3 py-2 texto-codigo">{c.cliente.codigo}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-col">
                            <span>{c.cliente.nome_fantasia}</span>
                            <span className="text-muted-foreground">{c.cliente.razao_social}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {c.cliente.empresa ? <Selo>{c.cliente.empresa}</Selo> : "—"}
                        </td>
                        <td className="px-3 py-2 text-right num">{c.sods}</td>
                        <td className="px-3 py-2 text-right num">{c.emAberto}</td>
                        <td className="px-3 py-2 text-right num">{c.pedidos}</td>
                        <td className="px-3 py-2 text-right num">{brl(c.valorPedidos)}</td>
                        <td className="px-3 py-2 text-right num">
                          {formatarData(c.ultimaAtividade)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ))}
        </div>
      )}
    </Pagina>
  );
}

function Resumo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <span className="flex flex-col">
      <span className="texto-rotulo text-muted-foreground">{rotulo}</span>
      <span className="num peso-titulo">{valor}</span>
    </span>
  );
}
