# Telas portadas

Uma pasta por módulo (slug de `src/lib/modulos.ts`): `comercial/`, `producao/`, `financeiro/`…
Cada pasta tem um `index.ts` com `export default { secoes: {...}, detalhes: {...} } satisfies RegistroModulo`.
Ver `registro.ts`. Componentes compartilhados de um módulo ficam na própria pasta.
