"""Junta os arquivos de revisão numa planilha para a equipe (uma aba por cadastro)."""
import sys
from pathlib import Path
import pandas as pd
from openpyxl.styles import Font, PatternFill, Alignment

P = Path(sys.argv[1])
ABAS = [("clientes", "Clientes"), ("fornecedores", "Fornecedores"), ("insumos", "Insumos"),
        ("substratos", "Substratos"), ("acabamentos", "Acabamentos"), ("equipamentos", "Equipamentos")]
out = P / "Revisao_cadastros_Formapack.xlsx"
with pd.ExcelWriter(out, engine="openpyxl") as w:
    for arq, aba in ABAS:
        df = pd.read_csv(P / "revisao" / f"{arq}.csv", dtype=str)
        df.to_excel(w, sheet_name=aba, index=False)
        ws = w.sheets[aba]
        for c in ws[1]:
            c.font = Font(bold=True, color="FFFFFF")
            c.fill = PatternFill("solid", fgColor="1F4E79")
            c.alignment = Alignment(vertical="center")
        for col in ws.columns:
            largura = max(len(str(c.value or "")) for c in col[:300])
            ws.column_dimensions[col[0].column_letter].width = min(max(10, largura + 2), 70)
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = ws.dimensions
print(out)
