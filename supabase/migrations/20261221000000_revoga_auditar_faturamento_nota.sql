-- Função de gatilho da auditoria das notas não deve ser chamável pela API
-- (alerta do Supabase "anon pode executar função SECURITY DEFINER").
revoke execute on function public.auditar_faturamento_nota() from public, anon, authenticated;
