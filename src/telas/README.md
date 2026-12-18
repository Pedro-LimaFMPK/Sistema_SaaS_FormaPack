# Telas portadas

Uma pasta por módulo (slug de `src/lib/modulos.ts`): `comercial/`, `producao/`, `financeiro/`…
Cada frente cria o seu `<frente>.registro.ts` na pasta do módulo, com
`export default { secoes: {...}, detalhes: {...} } satisfies RegistroModulo` (ver `registro.ts`).
Arquivos do mesmo módulo são somados. Componentes de uma frente ficam numa subpasta própria.
