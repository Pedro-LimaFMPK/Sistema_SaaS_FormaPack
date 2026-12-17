"""Limpeza e normalização dos cadastros mestres da Formapack.

Lê os exports em ../raw e grava:
  ../pacote/seeds/*.csv       dados limpos, um arquivo por tabela
  ../pacote/revisao/*.csv     registros que precisam de conferência humana
  ../pacote/stats.json        contagens usadas no relatório
"""
import json
import re
import sys
import uuid
from pathlib import Path

import pandas as pd
from rapidfuzz import fuzz, process
from unidecode import unidecode

RAW = Path(sys.argv[1])
OUT = Path(sys.argv[2])
SEEDS = OUT / "seeds"
REV = OUT / "revisao"
SEEDS.mkdir(parents=True, exist_ok=True)
REV.mkdir(parents=True, exist_ok=True)
NS = uuid.UUID("6f1c2a52-6a0b-4d6e-9a7e-0f6b1a2c3d4e")  # namespace fixo: IDs novos reproduzíveis
stats = {}

PLACEHOLDERS = {"", "0", "-", "nan", "none", "null", "x", "?", "n/a", "na"}


def txt(v):
    """Texto limpo ou None para vazios e marcadores de vazio."""
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    s = str(v).replace("\t", " ").replace("\r", " ")
    s = re.sub(r"[ \u00a0]+", " ", s).strip()
    return None if s.lower() in PLACEHOLDERS else s


def oneline(v):
    s = txt(v)
    return re.sub(r"\s*\n\s*", " ", s) if s else s


def key(s):
    """Chave de comparação: sem acento, maiúscula, só letras e números."""
    if not s:
        return ""
    s = unidecode(str(s)).upper()
    s = re.sub(r"[^A-Z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


SUFIXOS = r"\b(LTDA|LTD|ME|EPP|EIRELI|S ?A|SA|CIA|IND|INDUSTRIA|COM|COMERCIO|E|DE|DO|DA|DOS|DAS|IMP|EXP|IMPORTADORA|EXPORTADORA)\b"


def key_empresa(s):
    return re.sub(r"\s+", " ", re.sub(SUFIXOS, " ", key(s))).strip()


def digits(v):
    return re.sub(r"\D", "", str(v)) if v is not None else ""


def cnpj_ok(d):
    if len(d) != 14 or d == d[0] * 14:
        return False
    def dv(base, pesos):
        r = sum(int(a) * b for a, b in zip(base, pesos)) % 11
        return "0" if r < 2 else str(11 - r)
    p1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    d1 = dv(d[:12], p1)
    d2 = dv(d[:12] + d1, [6] + p1)
    return d[12:] == d1 + d2


def cpf_ok(d):
    if len(d) != 11 or d == d[0] * 11:
        return False
    for n in (9, 10):
        s = sum(int(d[i]) * (n + 1 - i) for i in range(n))
        if str((s * 10) % 11 % 10) != d[n]:
            return False
    return True


def documento(v):
    d = digits(v)
    if cnpj_ok(d):
        return "cnpj", d
    if cpf_ok(d):
        return "cpf", d
    return None, None


EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")


def emails(v):
    s = txt(v)
    if not s:
        return [], []
    ok, bad = [], []
    for p in re.split(r"[;,\s/]+", s):
        p = p.strip().strip(".").lower()
        if not p:
            continue
        (ok if EMAIL_RE.match(p) else bad).append(p)
    return list(dict.fromkeys(ok)), bad


def num(v):
    s = txt(v)
    if s is None:
        return None
    s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def pg_array(items):
    if not items:
        return "{}"
    return "{" + ",".join('"' + str(i).replace('"', '\\"') + '"' for i in items) + "}"


def save(df, name, folder=SEEDS):
    for c in df.columns:
        if df[c].dtype.kind == "f" and df[c].dropna().apply(float.is_integer).all():
            df[c] = df[c].astype("Int64")
    df.to_csv(folder / f"{name}.csv", index=False)
    return df


# ---------------------------------------------------------------- categorias
CATEGORIAS = [
    ("caixa-rigida", "Caixa Rígida", 1),
    ("cartucho", "Cartucho", 2),
    ("sacola", "Sacola", 3),
    ("food-box", "Food Box / Alimentício", 4),
    ("bercos-acessorios", "Berços e Acessórios", 5),
    ("outros", "Outros", 6),
]
CAT_MAP = {
    "CAIXAS RIGIDAS": "caixa-rigida", "CAIXA RIGIDA": "caixa-rigida",
    "CARTUCHOS": "cartucho", "CARTUCHO": "cartucho",
    "SACOLAS": "sacola", "SACOLA": "sacola",
    "FOOD ALIMENTICIO": "food-box", "FOOD BOX": "food-box",
    "BERCOS ACESSORIOS": "bercos-acessorios",
    "OUTROS": "outros",
}
save(pd.DataFrame(CATEGORIAS, columns=["slug", "nome", "ordem"]), "categorias_produto")


def cats(v):
    try:
        lst = json.loads(v) if v else []
    except json.JSONDecodeError:
        lst = []
    out = []
    for c in lst:
        slug = CAT_MAP.get(key(c))
        if slug is None:
            raise ValueError(f"categoria desconhecida: {c}")
        out.append(slug)
    return pg_array(sorted(set(out), key=[c[0] for c in CATEGORIAS].index))


# ----------------------------------------------------------- setores produtivos
SETORES = [
    # slug, nome, ordem, origem
    ("pcp", "PCP", 1, "mapa"),
    ("almoxarifado", "Almoxarifado", 2, "mapa"),
    ("qualidade", "Qualidade", 3, "mapa"),
    ("pre-impressao-desenvolvimento", "Pré-Impressão / Desenvolvimento", 4, "mapa"),
    ("corte-refile", "Corte / Refile", 5, "mapa"),
    ("impressao-offset", "Impressão Offset", 6, "mapa"),
    ("impressao-silk", "Impressão Silk", 7, "mapa"),
    ("laminacao", "Laminação", 9, "mapa"),
    ("corte-vinco", "Corte e Vinco", 10, "mapa"),
    ("hotstamping", "Hotstamping", 11, "mapa"),
    ("fresa", "Fresa", 12, "mapa (incluído em 17/12)"),
    ("colagem-automatica", "Colagem Automática", 13, "mapa"),
    ("montagem-caixa-rigida", "Montagem de Caixa Rígida", 14, "mapa (incluído em 17/12)"),
    ("acabamento", "Acabamento", 15, "mapa"),
]
save(pd.DataFrame(SETORES, columns=["slug", "nome", "ordem", "origem"]), "setores_produtivos")
SETOR_EQUIP = {
    "SILK": "impressao-silk", "LAMINACAO": "laminacao", "VERNIZ": "impressao-silk",
    "IMPRESSAO": "impressao-offset", "GUILHOTINA": "corte-refile",
    "HOT STAMPING": "hotstamping", "CORTE E VINCO": "corte-vinco", "FRESA": "fresa",
    "COLADEIRA": "colagem-automatica", "CAIXA RIGIDA": "montagem-caixa-rigida",
}

# ------------------------------------------------------------------- clientes
cli = pd.read_csv(RAW / "clientes.csv", sep=";", dtype=str, keep_default_na=False)
stats["clientes_lidos"] = len(cli)
rev_cli = []

# Formapack e Cubo In Box são CNPJs da Formapack; Embalaê é representante (alimentícios).
CANAIS = [("CUBO", "Cubo In Box"), ("EMBALA", "Embalaê"), ("FOMAPACK", "Formapack"),
          ("FORMAPACK", "Formapack"), ("FORMA PACK", "Formapack")]
REPRESENTANTES = {"Embalaê"}


def negociante(v):
    """Separa canal de venda (empresa/marca) e vendedor do campo livre 'negociante'."""
    s = txt(v)
    if not s:
        return None, None
    k = key(s)
    if k == "FORMA":
        return "Formapack", None
    achados = [(k.find(p), nome) for p, nome in CANAIS if p in k]
    canal = min(achados)[1] if achados else None
    resto = k
    for p in ("CUBO BOX", "CUBO", "EMBALAE", "FOMAPACK", "FORMAPACK", "FORMA PACK",
              "GRAFICA E EDITORA LTDA", "GRAFICA E EDITORA", "REPRESENTANTE"):
        resto = resto.replace(p, " ")
    resto = re.sub(r"\b\d+\b", " ", resto)
    vend = re.sub(r"\s+", " ", resto).strip().title() or None
    return canal, vend


def tipo_faturamento(v):
    k = key(v)
    if not k:
        return None
    if "ROMANEIO" in k:
        return "romaneio"
    if "VENDA" in k or "NOTA" in k:
        return "nota_venda"
    return None


def parcelas(v):
    s = txt(v)
    if not s:
        return None
    k = key(s)
    if k in {"AVISTA", "A VISTA"}:
        return "{0}"
    m = re.fullmatch(r"D (\d+)", k)
    if m:
        return "{" + m.group(1) + "}"
    m = re.fullmatch(r"(\d+(?: \d+)*)(?: DIAS)?", k)
    if m:
        return "{" + ",".join(m.group(1).split()) + "}"
    return None


rows = []
for r in cli.to_dict("records"):
    tipo, doc = documento(r["cnpj"])
    ie = txt(r["inscricao_estadual"])
    ie_corrompida = bool(ie and re.search(r"E\+", ie))
    em, em_bad = emails(r["emails"])
    canal, vend = negociante(r["negociante"])
    fat = tipo_faturamento(r["faturamento"])
    flags = []
    if not doc:
        flags.append("sem documento válido" + (f" (informado: {r['cnpj']})" if txt(r["cnpj"]) else ""))
        if txt(r["cnpj"]) and r["created_at"].startswith("2026-10-02 19:5"):
            flags.append("PROVÁVEL CADASTRO DE TESTE: lote importado em 02/10/2026 com CNPJ inválido")
    if ie_corrompida:
        flags.append(f"inscrição estadual corrompida pelo Excel ({ie})")
    if em_bad:
        flags.append("e-mail inválido: " + ", ".join(em_bad))
    if txt(r["faturamento"]) and not fat:
        flags.append(f"faturamento não reconhecido: {txt(r['faturamento'])}")
    if txt(r["condicao_pagamento"]) and parcelas(r["condicao_pagamento"]) is None:
        flags.append("condição de pagamento só como texto")
    rows.append({
        "id": r["id"],
        "codigo": r["codigo_cliente"],
        "razao_social": oneline(r["razao_social"]),
        "nome_fantasia": oneline(r["nome_fantasia"]) or oneline(r["razao_social"]),
        "tipo_documento": tipo,
        "documento": doc,
        "inscricao_estadual": None if ie_corrompida else ie,
        "emails": pg_array(em),
        "empresa": None if canal in REPRESENTANTES else canal,
        "representante": canal if canal in REPRESENTANTES else None,
        "vendedor": vend,
        "negociante_original": txt(r["negociante"]),
        "comissao_pct": num(r["comissao"]) or 0,
        "condicao_pagamento": oneline(r["condicao_pagamento"]),
        "condicao_pagamento_dias": parcelas(r["condicao_pagamento"]),
        "tipo_faturamento": fat,
        "faturamento_original": txt(r["faturamento"]),
        "uf_faturamento": (txt(r["estado_faturamento"]) or "").upper() or None,
        "endereco_fiscal": oneline(r["endereco_fiscal"]),
        "endereco_entrega": oneline(r["endereco_entrega"]),
        "cidade": (oneline(r["cidade"]) or "").upper() or None,
        "uf": (txt(r["uf"]) or "").upper() or None,
        "arquivado": r["arquivado"] == "true",
        "created_at": r["created_at"],
        "updated_at": r["updated_at"],
    })
    if flags:
        rev_cli.append({"id": r["id"], "codigo": r["codigo_cliente"], "razao_social": r["razao_social"],
                        "arquivado": r["arquivado"], "pendencias": "; ".join(flags)})
clientes = pd.DataFrame(rows)
# possíveis duplicados pelo nome
clientes["_k"] = clientes.razao_social.map(key_empresa)
dup = clientes[clientes._k.duplicated(keep=False)].sort_values("_k")
for r in dup.to_dict("records"):
    outros = dup[(dup._k == r["_k"]) & (dup.id != r["id"])].codigo.tolist()
    rev_cli.append({"id": r["id"], "codigo": r["codigo"], "razao_social": r["razao_social"],
                    "arquivado": str(r["arquivado"]).lower(),
                    "pendencias": "possível duplicado de " + ", ".join(outros)})
clientes = clientes.drop(columns="_k")
save(clientes, "clientes")
rc = pd.DataFrame(rev_cli).groupby(["id", "codigo", "razao_social", "arquivado"], as_index=False)["pendencias"].agg("; ".join)
save(rc.sort_values("codigo"), "clientes", REV)
stats["clientes"] = {
    "total": len(clientes), "ativos": int((~clientes.arquivado).sum()),
    "com_cnpj": int((clientes.tipo_documento == "cnpj").sum()),
    "com_cpf": int((clientes.tipo_documento == "cpf").sum()),
    "sem_documento": int(clientes.documento.isna().sum()),
    "ie_corrompida": int(sum("corrompida" in p for p in rc.pendencias)),
    "provavel_teste": int(sum("TESTE" in p for p in rc.pendencias)),
    "possiveis_duplicados": int(len(dup)),
    "com_emails": int((clientes.emails != "{}").sum()),
    "condicao_parseada": int(clientes.condicao_pagamento_dias.notna().sum()),
    "condicao_texto": int(clientes.condicao_pagamento.notna().sum()),
    "revisao": len(rc),
}

# ---------------------------------------------------------------- fornecedores
xl = pd.ExcelFile(RAW / "fornecedores.xlsx")
fs = xl.parse("Fornecedores", header=None, dtype=str)
hdr = fs.index[fs.iloc[:, 1].astype(str).str.strip().str.upper() == "FORNECEDOR"][0]
fs.columns = [key(c) if isinstance(c, str) else f"c{i}" for i, c in enumerate(fs.iloc[hdr])]
fs = fs.iloc[hdr + 1:].dropna(subset=["FORNECEDOR"])
TIPO_F = {"VENDA": "venda", "SERVICO": "servico", "SERVICO E VENDA": "venda_e_servico", "SEM NOTA": "sem_nota"}
REGIME = {"LUCRO REAL": "lucro_real", "LUCRO PRESUMIDO": "lucro_presumido", "SIMPLES NACIONAL": "simples_nacional"}


def fone(v):
    s = oneline(v)
    if not s:
        return None
    d = digits(s)
    if len(d) in (8, 9):
        return s  # sem DDD: mantém como veio
    if len(d) == 10:
        return f"({d[:2]}) {d[2:6]}-{d[6:]}"
    if len(d) == 11:
        return f"({d[:2]}) {d[2:7]}-{d[7:]}"
    return s


def grupo_txt(v):
    s = oneline(v)
    if not s:
        return None
    return s if not s.isupper() else s.capitalize()


forn, rev_f = [], []
for r in fs.to_dict("records"):
    nome = oneline(r["FORNECEDOR"])
    tipo, doc = documento(r.get("CNPJ"))
    em_c, bad_c = emails(r.get("EMAIL COMERCIAL"))
    em_f, bad_f = emails(r.get("EMAIL FINANCEIRO"))
    fid = str(uuid.uuid5(NS, "fornecedor:" + key(nome)))
    doc_cad = oneline(r.get("DOCUMENTACAO CADASTRAL"))
    forn.append({
        "id": fid,
        "nome": nome,
        "tipo": TIPO_F.get(key(r.get("TIPO"))),
        "regime_tributario": REGIME.get(key(r.get("REGIME TRIBUTARIO"))),
        "tipo_documento": tipo,
        "documento": doc,
        "telefone_comercial": fone(r.get("CONTATO COMERCIAL")),
        "telefone_financeiro": fone(r.get("CONTATO FINANCEIRO")),
        "emails_comercial": pg_array(em_c),
        "emails_financeiro": pg_array(em_f),
        "documento_cadastral_arquivo": doc_cad,
        "grupo": grupo_txt(r.get("GRUPO INSUMOS")),
        "insumos_descricao": txt(r.get("LISTA DE INSUMOS OU SERVICOS")),
        "ativo": key(r.get("STATUS")) == "ATIVO",
    })
    flags = []
    if not doc:
        flags.append("sem CNPJ válido" + (f" (informado: {txt(r.get('CNPJ'))})" if txt(r.get("CNPJ")) else ""))
    if bad_c or bad_f:
        flags.append("e-mail inválido: " + ", ".join(bad_c + bad_f))
    if not doc_cad:
        flags.append("sem documentação cadastral")
    if flags:
        rev_f.append({"id": fid, "nome": nome, "pendencias": "; ".join(flags)})
fornecedores = pd.DataFrame(forn)
dupf = fornecedores[fornecedores.id.duplicated(keep=False)]
assert dupf.empty, f"fornecedores repetidos: {dupf.nome.tolist()}"
save(fornecedores, "fornecedores")

# ------------------------------------------------------------------- insumos
ins = xl.parse("Insumos por Fornecedor", header=None, dtype=str)
h = ins.index[ins.iloc[:, 1].astype(str).str.strip().str.upper() == "FORNECEDOR"][0]
ins.columns = [key(c) if isinstance(c, str) else f"c{i}" for i, c in enumerate(ins.iloc[h])]
ins = ins.iloc[h + 1:].dropna(subset=["FORNECEDOR"])
fkeys = {key_empresa(n): i for n, i in zip(fornecedores.nome, fornecedores.id)}
COND = {"A VISTA": "a_vista", "FATURADO": "faturado", "A VISTA FATURADO": "a_vista_ou_faturado", "A PRAZO": "a_prazo"}
novos_forn = {}
insumos, rev_i = [], []
for n, r in enumerate(ins.to_dict("records"), start=1):
    fnome = oneline(r["FORNECEDOR"])
    k = key_empresa(fnome)
    fid = fkeys.get(k)
    if fid is None:
        best = process.extractOne(k, list(fkeys), scorer=fuzz.token_set_ratio)
        if best and best[1] >= 90:
            fid = fkeys[best[0]]
    if fid is None:  # fornecedor que só aparece na aba de insumos
        fid = str(uuid.uuid5(NS, "fornecedor:" + key(fnome)))
        novos_forn.setdefault(fid, fnome)
    item = oneline(r.get("INSUMO"))
    codigo = None
    if item:
        m = re.match(r"^(\d{4,})\s*-\s*(.+)$", item)
        if m:
            codigo, item = m.group(1), m.group(2).strip()
    prazo = txt(r.get("PRAZO DE ENTREGA"))
    pd_dias = int(re.search(r"\d+", prazo).group()) if prazo and re.search(r"\d+", prazo) else None
    val = txt(r.get("PRAZO DE VALIDADE"))
    val_m = int(re.search(r"\d+", val).group()) if val and re.search(r"\d+", val) else None
    grupo = grupo_txt(r.get("GRUPO"))
    insumos.append({
        "id": str(uuid.uuid5(NS, f"insumo:{n}:{key(fnome)}:{key(item)}")),
        "fornecedor_id": fid,
        "grupo": None if key(grupo) == "NAO ENCONTRADO" else grupo,
        "codigo_fornecedor": codigo,
        "nome": item,
        "uso": oneline(r.get("DESCRICAO")),
        "prazo_entrega_dias": pd_dias,
        "prazo_dias_uteis": bool(prazo and "UTEI" in key(prazo)),
        "condicao_pagamento": COND.get(key(r.get("CONDICAO DE PAGAMENTO"))),
        "frete": txt(r.get("FRETE")) if txt(r.get("FRETE")) != "0" else None,
        "ficha_tecnica_arquivo": txt(r.get("FICHA TECNICA")),
        "validade_meses": val_m,
    })
    flags = []
    if not item:
        flags.append("insumo sem nome")
    if key(grupo) == "NAO ENCONTRADO":
        flags.append("grupo 'Não encontrado' na planilha")
    if fid in novos_forn:
        flags.append("fornecedor não está na aba Fornecedores")
    if flags:
        rev_i.append({"fornecedor": fnome, "insumo": item, "grupo": grupo, "pendencias": "; ".join(flags)})
for fid, nome in novos_forn.items():
    forn.append({"id": fid, "nome": nome, "tipo": None, "regime_tributario": None, "tipo_documento": None,
                 "documento": None, "telefone_comercial": None, "telefone_financeiro": None,
                 "emails_comercial": "{}", "emails_financeiro": "{}", "documento_cadastral_arquivo": None,
                 "grupo": None, "insumos_descricao": None, "ativo": True})
    rev_f.append({"id": fid, "nome": nome, "pendencias": "só aparece na aba de insumos: completar cadastro"})
fornecedores = save(pd.DataFrame(forn), "fornecedores")
fk = [(i, n, key_empresa(n)) for i, n in zip(fornecedores.id, fornecedores.nome)]
for a in range(len(fk)):
    for b in range(a + 1, len(fk)):
        ka, kb = fk[a][2], fk[b][2]
        if min(len(ka), len(kb)) >= 3 and fuzz.partial_ratio(ka, kb) >= 95:
            for x, y in ((fk[a], fk[b]), (fk[b], fk[a])):
                rev_f.append({"id": x[0], "nome": x[1], "pendencias": f"possível duplicado de '{y[1]}'"})
rev_f = pd.DataFrame(rev_f).groupby(["id", "nome"], as_index=False)["pendencias"].agg("; ".join)
save(rev_f.sort_values("nome"), "fornecedores", REV)
insumos = save(pd.DataFrame(insumos), "insumos")
save(pd.DataFrame(rev_i), "insumos", REV)
stats["fornecedores"] = {
    "total": len(fornecedores), "da_aba_fornecedores": len(fs), "so_na_aba_insumos": len(novos_forn),
    "com_cnpj": int((fornecedores.tipo_documento == "cnpj").sum()),
    "sem_documento": int(fornecedores.documento.isna().sum()), "revisao": len(rev_f),
}
stats["insumos"] = {"total": len(insumos), "com_codigo": int(insumos.codigo_fornecedor.notna().sum()),
                    "revisao": len(rev_i)}

# ----------------------------------------------------------------- substratos
sb = pd.read_csv(RAW / "substratos.csv", sep=";", dtype=str, keep_default_na=False)
rev_s, subs = [], []
for r in sb.to_dict("records"):
    nome = oneline(r["nome"])
    g = re.search(r"(\d{2,3})\s*g\b", nome, re.I)
    e = re.search(r"(\d+(?:[.,]\d+)?)\s*mm\b", nome, re.I) or re.search(r"^PET\s+(\d+[.,]\d+)", nome, re.I)
    cat = txt(r["categoria"])
    flags = []
    if not cat:
        cat = "Papel" if key(nome).startswith(("DUPLEX", "TRIPLEX", "COUCHE")) else None
        flags.append("categoria vazia no export (preenchida: Papel)")
    if not txt(r["prazo_entrega_dias"]):
        flags.append("sem prazo de entrega")
    if (txt(r["unidade_medida"]) or "").lower() != (txt(r["unidade_cobranca"]) or "").lower():
        flags.append("unidade de medida difere da unidade de cobrança")
    subs.append({
        "id": r["id"], "nome": nome, "categoria": cat,
        "gramatura_g": int(g.group(1)) if g else None,
        "espessura_mm": float(e.group(1).replace(",", ".")) if e else None,
        "valor_unitario": num(r["valor_unitario"]),
        "unidade_cobranca": (txt(r["unidade_cobranca"]) or txt(r["unidade_medida"]) or "").lower() or None,
        "prazo_entrega_dias": int(num(r["prazo_entrega_dias"])) if num(r["prazo_entrega_dias"]) else None,
        "aplicacoes": cats(r["aplicacoes"]),
        "ativo": r["ativo"] == "true",
        "created_at": r["created_at"], "updated_at": r["updated_at"],
    })
    if flags:
        rev_s.append({"id": r["id"], "nome": nome, "pendencias": "; ".join(flags)})
subs = pd.DataFrame(subs)
# grafias diferentes do mesmo papel (não renomeadas: pedidos antigos guardam o nome)
grafia = subs[subs.nome.str.contains("Couchê", regex=False)]
for r in grafia.to_dict("records"):
    rev_s.append({"id": r["id"], "nome": r["nome"], "pendencias": "grafia 'Couchê' (os demais usam 'Couché'): não renomeado, pedidos antigos guardam o nome"})
save(subs, "substratos")
rs = pd.DataFrame(rev_s).groupby(["id", "nome"], as_index=False)["pendencias"].agg("; ".join)
save(rs, "substratos", REV)
stats["substratos"] = {"total": len(subs), "sem_prazo": int(subs.prazo_entrega_dias.isna().sum()),
                       "com_gramatura": int(subs.gramatura_g.notna().sum()),
                       "com_espessura": int(subs.espessura_mm.notna().sum()), "revisao": len(rs)}

# ---------------------------------------------------------------- acabamentos
ac = pd.read_csv(RAW / "acabamentos.csv", sep=";", dtype=str, keep_default_na=False)
acab, rev_a = [], []
for r in ac.to_dict("records"):
    nome = oneline(r["nome"])
    cod = txt(r["codigo"])
    flags = []
    if not cod:
        cod = re.sub(r"\s+", "-", key(nome).lower().replace("laminacao", "lam"))
        flags.append(f"sem código no export (gerado: {cod})")
    if num(r["valor_unitario"]) is None:
        flags.append("sem preço")
    acab.append({
        "id": r["id"], "codigo": cod, "nome": nome, "grupo": oneline(r["grupo"]),
        "aplicacoes": cats(r["aplicacoes"]),
        "valor_unitario": num(r["valor_unitario"]),
        "unidade_cobranca": (txt(r["unidade_cobranca"]) or "").lower() or None,
        "prazo_entrega_dias": int(num(r["prazo_entrega_dias"])) if num(r["prazo_entrega_dias"]) else None,
        "ativo": r["ativo"] == "true", "created_at": r["created_at"],
    })
    if flags:
        rev_a.append({"id": r["id"], "nome": nome, "pendencias": "; ".join(flags)})
acab = save(pd.DataFrame(acab), "acabamentos")
assert acab.codigo.is_unique
save(pd.DataFrame(rev_a), "acabamentos", REV)
stats["acabamentos"] = {"total": len(acab), "com_preco": int(acab.valor_unitario.notna().sum()), "revisao": len(rev_a)}

# --------------------------------------------------------------- equipamentos
eq = pd.read_csv(RAW / "equipamentos.csv", sep=";", dtype=str, keep_default_na=False)
equip, rev_e = [], []
for r in eq.to_dict("records"):
    setor = SETOR_EQUIP[key(r["setor"])]
    def mm(c):
        v = num(r[c])
        return int(v) if v is not None else None
    equip.append({
        "id": r["id"], "nome": oneline(r["nome"]), "setor_slug": setor, "fabricante": oneline(r["fabricante"]),
        "produtividade_hora": mm("produtividade_hora"),
        "comp_min_mm": mm("comp_min_mm"), "comp_max_mm": mm("comp_max_mm"),
        "larg_min_mm": mm("larg_min_mm"), "larg_max_mm": mm("larg_max_mm"),
        "alt_min_mm": mm("alt_min_mm"), "alt_max_mm": mm("alt_max_mm"),
        "custo_hora": num(r["custo_hora"]) or 0, "tempo_acerto_min": int(num(r["tempo_acerto_min"]) or 0),
        "ativo": r["ativo"] == "true", "observacoes": txt(r["observacoes"]),
    })
    flags = []
    if not num(r["custo_hora"]):
        flags.append("custo/hora zerado")
    if not num(r["tempo_acerto_min"]):
        flags.append("tempo de acerto zerado")
    if num(r["produtividade_hora"]) is None:
        flags.append("sem produtividade/hora")
    if "a validar" in dict((s[0], s[3]) for s in SETORES)[setor]:
        flags.append(f"setor '{r['setor']}' não está no mapa de módulos")
    rev_e.append({"id": r["id"], "nome": r["nome"], "pendencias": "; ".join(flags)})
equip = save(pd.DataFrame(equip), "equipamentos")
save(pd.DataFrame(rev_e), "equipamentos", REV)
stats["equipamentos"] = {"total": len(equip), "custo_hora_zerado": int((equip.custo_hora == 0).sum()),
                         "sem_produtividade": int(equip.produtividade_hora.isna().sum())}

# Facas: fora da v2 (dados de ferramentais em revisão pela equipe; ver v1 para o tratamento)

(OUT / "stats.json").write_text(json.dumps(stats, ensure_ascii=False, indent=2))
print(json.dumps(stats, ensure_ascii=False, indent=2))
