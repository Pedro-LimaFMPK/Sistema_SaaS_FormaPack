-- D-029: Cotações e avaliação de fornecedores saem de Compras.
-- As tabelas vieram do S2 (quotes, evaluations) e estavam vazias em 21/12/2026.
-- Contato e ramo do fornecedor ficam no cadastro de fornecedores.
drop table if exists public.evaluations;
drop table if exists public.quotes;
