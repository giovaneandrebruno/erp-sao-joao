-- O histórico da OS (anotações e mudanças de status) estava sem permissão para os
-- usuários do sistema: abrir a OS e "Salvar" uma anotação davam "permission denied".
-- A regra de acesso (RLS escritorio_acesso_total) continua valendo.
grant select, insert, update, delete on table public.producao_historico to authenticated;
