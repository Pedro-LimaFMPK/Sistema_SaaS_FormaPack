-- Pedro, 22/12/2026: Teflon não é insumo de Hot Stamping; sai do cadastro.
-- Não havia solicitação usando. A ligação com o fornecedor sai junto (on delete cascade);
-- o fornecedor DERFLON continua no cadastro de fornecedores.
delete from public.insumos where nome = 'Teflon';
