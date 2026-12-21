# Tarefas — Pedro

> 16 pendências abertas em 21/12/2026. Origem: [`docs/09-pendencias.md`](../09-pendencias.md). Ao concluir, marque [x] aqui e lá, com a data.

## Segurança — urgente (sistemas em produção)
- [x] (conferido em 21/12/2026: os buckets `request-files`, `system-assets` e `plantas-tecnicas` do S1 estão privados e não há política para anônimos; no S2 também não) **S1: arquivos públicos.** O armazenamento `request-files` foi criado público: quem tiver o link de uma arte ou anexo baixa sem login. Conferir no painel do Supabase e tornar privado.
- [ ] **S2: chave padrão na API de notas fiscais.** O endpoint `receber-nota-fiscal` aceita uma chave escrita no código se a variável `FATURAMENTO_API_KEY` não estiver configurada. Conferido em 21/12/2026: o valor padrão continua no código (`src/routes/api/public/receber-nota-fiscal.ts`, linha 187) e o S2 recebeu notas nesse dia, provavelmente pelo Google Apps Script. Antes de remover: (1) ver nos Secrets do projeto Lovable "Sistema administrativo" se `FATURAMENTO_API_KEY` existe; (2) ver no Apps Script qual chave ele envia no cabeçalho `x-api-key`; (3) se usar a padrão, cadastrar um valor novo nos Secrets e no script; (4) só então remover o valor padrão do código.
- [ ] Confirmar dono (Formapack ou Lovable Cloud) e região dos dois projetos Supabase.

## Custos e prazos — Orçamento e PCP
- [ ] Informar **custo/hora e tempo de acerto dos 29 equipamentos** (sem isso o orçamento não calcula custo de máquina) e a produtividade das 3 guilhotinas.

## Ferramentais (facas, clichês)
- [ ] Copiar os arquivos das facas de `app.formapack.ind.br` (sistema antigo) antes que esse servidor saia do ar.

## Design system
- [ ] **Status "Pausada"**: o botão Pausar leva a O.S. a um estado que ainda não está entre os cinco status (hoje aparece com a cor de "Aguardando"). Decidir se vira status próprio, separado de "Parada". _(junto com Daniela)_
- [ ] Validar com o Pedro o uso do fundo branco fixo nos terminais de chão de fábrica (D-018). _(junto com Daniela)_

## Sistema novo — etapa 3
- [ ] No painel do Supabase (Authentication → Sign In / Providers), **desligar o cadastro público** (Allow new users to sign up): os usuários são convidados pelo admin.
- [ ] Definir o primeiro administrador: `npm run criar-admin -- email@formapack.ind.br`.

## Sistema novo — porte concluído (21/12/2026)
- [x] (21/12/2026) Cadastrar na Vercel `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY` e `APP_URL`.
- [ ] Integrações do Financeiro e robôs (D-027): só depois da infraestrutura e da segurança. Então gerar `FATURAMENTO_API_KEY` e `APPS_SCRIPT_API_TOKEN` novos, cadastrar na Vercel e configurar no Google Apps Script.
- [ ] Migrar os dados antigos dos legados (S.O.D., pedidos, notas, entregas, documentos) para o banco novo. _(junto com Júlio)_
- [ ] Liberar o acesso da equipe ao sistema publicado: hoje a Vercel exige login no time Fmpk para abrir `sistemasaasformapack.vercel.app`. Desligar em Project Settings → Deployment Protection ou ligar um domínio próprio (ex.: `sistema.formapack.ind.br`).
- [ ] Ligar "Leaked password protection" no Supabase Auth (alerta de segurança).

## Decisões em aberto
- [ ] Almoxarifado × Estoque: onde fica cada material? _(junto com Júlio)_
- [ ] Revisar a D-005 (funções de servidor no Vercel).

## Infraestrutura física
- [ ] Ativar o segundo HD do servidor e espelhar.
- [ ] Configurar o desligamento automático pelo alerta do nobreak.
