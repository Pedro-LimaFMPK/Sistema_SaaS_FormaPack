# Sistema Interno Formapack

Sistema de gestão da Formapack (orçamento, pedidos, produção, estoque, expedição e financeiro). Contexto, decisões e regras: [`CLAUDE.md`](CLAUDE.md) e [`docs/`](docs/).

Stack: TanStack Start (React 19) + Tailwind 4 + shadcn/Radix, Supabase (nuvem, região São Paulo) e Vercel (D-004, D-019).

## Rodar a prévia local
Requer Node 22 ou mais novo.

```bash
npm install
cp .env.example .env.local   # preencha com os dados do projeto Supabase
npm run dev                  # http://localhost:3000
```

Sem Supabase configurado, coloque `VITE_MODO_PREVIA=1` no `.env.local` para ver as telas com um administrador fictício e os cadastros dos CSVs (só no `npm run dev`).

## Comandos
| Comando | Para quê |
|---|---|
| `npm run dev` | Prévia local |
| `npm run build` | Build para a Vercel (`.vercel/output`) |
| `npm run typecheck` / `npm run lint` | Tipos e estilo de código |
| `npm run verificar-tokens` | Barra cor, fonte ou raio fixo em `src/` (design system) |
| `npm run criar-admin -- email@formapack.ind.br` | Define o primeiro administrador (usa a `service_role` do `.env.local`) |

## Banco
Migrações em `supabase/migrations`, carga em `supabase/seed.sql`. Para aplicar no projeto da nuvem:

```bash
npx supabase link --project-ref <ref-do-projeto>
npx supabase db push --include-seed
```

Depois, no painel do Supabase, desligue o cadastro público (os usuários são convidados) e rode `npm run criar-admin`.

## Pastas
- `src/routes` — telas (TanStack Router, por arquivo)
- `src/components/ui` — componentes shadcn ajustados aos tokens; `src/components/ds` — componentes do design system; `src/components/layout` — barra lateral, topo, página
- `src/lib/modulos.ts` — módulos e seções (fonte única da navegação); `src/lib/acesso.ts` — acesso do usuário
- `design-system/`, `public/brand/` — referência visual e logos
- `legado/` — sistemas Lovable, só referência (fora do git e do build)
