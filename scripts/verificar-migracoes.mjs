// Aplica todas as migrações (e o seed) num Postgres descartável em memória (PGlite),
// com um esqueleto mínimo do que o Supabase oferece (auth, storage, papéis, realtime).
// Uso: npm run verificar-migracoes   — falha com o erro e o arquivo se algo não aplicar.
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const raiz = resolve(import.meta.dirname, "..");
const db = new PGlite({ extensions: { pg_trgm, unaccent, pgcrypto } });

const ESQUELETO = `
do $$ begin
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
exception when duplicate_object then null; end $$;
create schema if not exists extensions;
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb,
  raw_app_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now()
);
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create or replace function auth.role() returns text language sql stable as
  $$ select coalesce(current_setting('request.jwt.claim.role', true), 'anon') $$;
create or replace function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key, name text, public boolean default false, file_size_limit bigint,
  allowed_mime_types text[], created_at timestamptz default now()
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text, owner uuid, metadata jsonb, created_at timestamptz default now()
);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as
  $$ select string_to_array(name, '/') $$;
do $$ begin create publication supabase_realtime; exception when duplicate_object then null; end $$;
`;

await db.exec(ESQUELETO);
const pasta = resolve(raiz, "supabase/migrations");
const arquivos = (await readdir(pasta)).filter((f) => f.endsWith(".sql")).sort();

// O seed foi carregado na nuvem antes das migrações a partir desta data; elas
// trazem cargas de dados (ex.: representantes, D-028) e são validadas sobre ele.
const SEED_ANTES_DE = "20261222000000";
let seedAplicado = false;
async function aplicarSeed() {
  try {
    await db.exec(await readFile(resolve(raiz, "supabase/seed.sql"), "utf8"));
    console.log("ok   seed.sql");
    seedAplicado = true;
  } catch (e) {
    console.error(`ERRO seed.sql\n${e.message}`);
    process.exit(1);
  }
}

for (const f of arquivos) {
  if (!seedAplicado && f >= SEED_ANTES_DE) await aplicarSeed();
  const sql = await readFile(resolve(pasta, f), "utf8");
  try {
    await db.exec(sql);
    console.log(`ok   ${f}`);
  } catch (e) {
    console.error(`ERRO ${f}\n${e.message}`);
    process.exit(1);
  }
}
if (!seedAplicado) await aplicarSeed();
console.log(`\n${arquivos.length} migrações e o seed aplicados sem erro.`);
