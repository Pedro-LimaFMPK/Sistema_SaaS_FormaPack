import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, Lock } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Coluna } from "@/components/ds/DataTable";
import { EstadoVazio } from "@/components/ds/EstadoVazio";
import { Pagina } from "@/components/layout/Pagina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { semAcento } from "@/lib/cadastros/insumos";
import {
  usePagamentos,
  usePermissoesCompras,
  useRecarregarSolicitacoes,
} from "@/lib/compras/dados";
import {
  dataSimples,
  lerOrdem,
  moeda,
  nomeFornecedor,
  nomeProduto,
  textoQuantidade,
  type Solicitacao,
} from "@/lib/compras/solicitacoes";
import { exigirBanco, textoErro } from "@/lib/gravacao";
import type { PropsTela } from "@/telas/registro";
import { SeloPrioridade } from "./componentes";

/**
 * Pagamentos (D-033): tudo que aguarda pagamento, na ordem definida por PCP ou
 * Compras (0 paga primeiro; vários itens podem ter o mesmo número). Acesso só para
 * PCP, Compras e Financeiro; o banco garante. Clique na linha para abrir.
 */
export default function TelaPagamentos({ modulo, secao }: PropsTela) {
  const perm = usePermissoesCompras();
  const liberado = !!perm.data?.ver_pagamentos;
  const q = usePagamentos(liberado);
  const navigate = useNavigate();

  if (perm.isLoading) {
    return (
      <Pagina modulo={modulo} sobretitulo={modulo.nome} titulo={secao.nome}>
        <p className="text-muted-foreground">Carregando…</p>
      </Pagina>
    );
  }

  if (!liberado) {
    return (
      <Pagina modulo={modulo} sobretitulo={modulo.nome} titulo={secao.nome}>
        <EstadoVazio
          titulo="Acesso restrito"
          texto="A tela de pagamentos é só para PCP, Compras e Financeiro. Se você precisa dela, fale com o administrador."
        />
      </Pagina>
    );
  }

  const priorizar = !!perm.data?.priorizar_pagamentos;
  const maiorOrdem = Math.max(-1, ...(q.data ?? []).map((x) => x.ordem_pagamento ?? -1));
  const colunas: Coluna<Solicitacao>[] = [
    {
      chave: "ordem",
      titulo: "Ordem",
      numero: true,
      valor: (s) =>
        priorizar ? (
          <CampoOrdem s={s} maiorOrdem={maiorOrdem} />
        ) : (
          <span className="num">{s.ordem_pagamento ?? "Sem ordem"}</span>
        ),
    },
    { chave: "numero", titulo: "Nº", numero: true, valor: (s) => s.numero },
    {
      chave: "produto",
      titulo: "Produto",
      valor: (s) => (
        <span className="flex flex-col">
          <span className="text-foreground">{nomeProduto(s)}</span>
          <span className="texto-small text-muted-foreground">
            {textoQuantidade(s.quantidade, s.unidade, s.medida)}
          </span>
        </span>
      ),
    },
    {
      chave: "os",
      titulo: "O.S.",
      codigo: true,
      valor: (s) => (s.tem_os ? s.numero_os : "Sem O.S."),
    },
    { chave: "fornecedor", titulo: "Fornecedor", valor: (s) => nomeFornecedor(s) },
    ...(perm.data?.ver_valores
      ? [
          {
            chave: "valor",
            titulo: "Valor",
            numero: true,
            valor: (s: Solicitacao) => moeda(s.valor_total),
          },
        ]
      : []),
    {
      chave: "prio",
      titulo: "Prioridade",
      valor: (s) => <SeloPrioridade prioridade={s.prioridade} />,
    },
    { chave: "ideal", titulo: "Data ideal", valor: (s) => dataSimples(s.data_ideal) },
    { chave: "quem", titulo: "Solicitante", valor: (s) => s.solicitante_nome },
  ];

  return (
    <Pagina
      modulo={modulo}
      sobretitulo={modulo.nome}
      titulo={secao.nome}
      descricao={
        priorizar
          ? "Defina a ordem de pagamento: 0 paga primeiro. Itens com o mesmo número ficam juntos."
          : "O que aguarda pagamento, na ordem definida por PCP e Compras: 0 paga primeiro."
      }
    >
      <DataTable
        colunas={colunas}
        linhas={q.data ?? []}
        carregando={q.isLoading}
        erro={q.error ? "Não foi possível carregar os pagamentos." : null}
        chaveLinha={(s) => s.id}
        vazio="Nada aguardando pagamento."
        placeholderBusca="Buscar por número, O.S., produto ou fornecedor"
        filtro={(s, t) => {
          const n = semAcento(t);
          return (
            String(s.numero) === t.trim() ||
            semAcento(nomeProduto(s)).includes(n) ||
            semAcento(nomeFornecedor(s) ?? "").includes(n) ||
            semAcento(s.numero_os ?? "").includes(n)
          );
        }}
        unidade="pagamentos"
        cabecalhoEscuro
        aoAbrirLinha={(s) =>
          void navigate({
            to: "/$modulo/$secao/$id",
            params: { modulo: modulo.slug, secao: "solicitacoes", id: s.id },
          })
        }
        barra={
          priorizar ? null : (
            <span className="inline-flex items-center gap-1.5 texto-small text-muted-foreground">
              <Lock aria-hidden className="size-icone-sm" />
              Só PCP e Compras mudam a ordem
            </span>
          )
        }
      />
    </Pagina>
  );
}

/**
 * Ordem editável na própria linha: setas para subir (paga antes) e descer (paga
 * depois), ou digitar o número e sair do campo / Enter. Sem ordem + subir = entra
 * logo depois do último item com ordem.
 */
function CampoOrdem({ s, maiorOrdem }: { s: Solicitacao; maiorOrdem: number }) {
  const recarregar = useRecarregarSolicitacoes();
  const atual = s.ordem_pagamento;
  const inicial = atual === null ? "" : String(atual);
  const [texto, setTexto] = useState(inicial);
  const [salvando, setSalvando] = useState(false);

  async function gravar(ordem: number | null) {
    if (ordem === atual) return setTexto(inicial);
    setSalvando(true);
    try {
      const { error } = await exigirBanco()
        .from("solicitacoes_compra")
        .update({ ordem_pagamento: ordem })
        .eq("id", s.id);
      if (error) {
        toast.error("Não foi possível mudar a ordem. Ela só muda enquanto aguarda pagamento.");
        setTexto(inicial);
        return;
      }
      setTexto(ordem === null ? "" : String(ordem));
      toast.success(
        ordem === null ? `Nº ${s.numero} sem ordem.` : `Nº ${s.numero} na ordem ${ordem}.`,
      );
      await recarregar();
    } catch (e) {
      toast.error(textoErro(e));
      setTexto(inicial);
    } finally {
      setSalvando(false);
    }
  }

  function aoSair() {
    if (texto === inicial) return;
    const ordem = lerOrdem(texto);
    if (ordem === undefined) {
      toast.error("A ordem é um número inteiro: 0, 1, 2…");
      setTexto(inicial);
      return;
    }
    void gravar(ordem);
  }

  const subir = () => void gravar(atual === null ? maiorOrdem + 1 : atual - 1);
  const descer = () => void gravar(atual === null ? null : atual + 1);
  const parar = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div className="flex items-center justify-end gap-1" onClick={parar}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-8 px-0"
        aria-label={`Subir a solicitação ${s.numero} na ordem (pagar antes)`}
        title="Subir: pagar antes"
        disabled={salvando || atual === 0}
        onClick={subir}
        onKeyDown={parar}
      >
        <ChevronUp aria-hidden />
      </Button>
      <Input
        aria-label={`Ordem de pagamento da solicitação ${s.numero}`}
        inputMode="numeric"
        placeholder="—"
        className="w-14 text-right num"
        value={texto}
        disabled={salvando}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={aoSair}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-8 px-0"
        aria-label={`Descer a solicitação ${s.numero} na ordem (pagar depois)`}
        title="Descer: pagar depois"
        disabled={salvando || atual === null}
        onClick={descer}
        onKeyDown={parar}
      >
        <ChevronDown aria-hidden />
      </Button>
    </div>
  );
}
