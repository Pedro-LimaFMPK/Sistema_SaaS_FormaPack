"""Gera seed.sql (INSERTs) a partir de pacote/seeds/*.csv, na ordem das chaves estrangeiras."""
import sys
from pathlib import Path
import pandas as pd

P = Path(sys.argv[1])
ORDEM = ["categorias_produto", "setores_produtivos", "clientes", "fornecedores", "insumos",
         "substratos", "acabamentos", "equipamentos"]
ARRAYS = {"emails", "emails_comercial", "emails_financeiro", "aplicacoes", "condicao_pagamento_dias"}


def lit(col, v):
    if pd.isna(v):
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    s = str(v)
    if s in ("True", "False"):
        return s.lower()
    q = "'" + s.replace("'", "''") + "'"
    return q


out = ["-- Seed dos cadastros mestres (gerado automaticamente; não editar à mão)", "begin;"]
for t in ORDEM:
    df = pd.read_csv(P / "seeds" / f"{t}.csv", dtype=str, keep_default_na=True)
    cols = list(df.columns)
    out.append(f"\n-- {t}: {len(df)} linhas")
    for i in range(0, len(df), 200):
        chunk = df.iloc[i:i + 200]
        vals = ",\n".join("(" + ", ".join(lit(c, v) for c, v in zip(cols, row)) + ")" for row in chunk.itertuples(index=False))
        out.append(f"insert into public.{t} ({', '.join(cols)}) values\n{vals};")
out.append("commit;")
(P / "seed.sql").write_text("\n".join(out) + "\n")
print((P / "seed.sql").stat().st_size)
