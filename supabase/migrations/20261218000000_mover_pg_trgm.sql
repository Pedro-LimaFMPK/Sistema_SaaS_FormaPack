-- Alerta do Supabase (lint 0014): extensão no esquema public.
-- Move o pg_trgm para o esquema extensions; o índice clientes_nome_trgm continua válido.
create schema if not exists extensions;
alter extension pg_trgm set schema extensions;
