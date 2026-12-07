-- Banco de horas aberto para todo o escritório.
-- 1) Lançamentos de banco de horas (horas a mais ou a menos lançadas à mão: hora extra, folga
--    compensada, ajuste). Todo o escritório vê; só o administrador cadastra, altera e exclui.
-- 2) Função banco_horas_dados(): entrega para quem é do escritório só o que a tela do banco de
--    horas precisa (nome, cargo, jornada, dias do ponto, períodos de atestado e lançamentos).
--    O resto da ficha do funcionário (documentos, salário, anotações, CID do atestado) continua só do administrador.

create table if not exists public.banco_horas_lancamentos (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.funcionarios(id) on delete cascade,
  dia date not null,
  minutos integer not null check (minutos <> 0), -- positivo = horas a mais; negativo = horas a menos
  motivo text,
  criado_por_nome text default public.nome_do_usuario_atual(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists banco_horas_lancamentos_func_idx on public.banco_horas_lancamentos (funcionario_id, dia);
create index if not exists banco_horas_lancamentos_dia_idx on public.banco_horas_lancamentos (dia);

alter table public.banco_horas_lancamentos enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'banco_horas_lancamentos' and policyname = 'escritorio_ve') then
    create policy "escritorio_ve" on public.banco_horas_lancamentos for select to authenticated using (public.eh_escritorio());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'banco_horas_lancamentos' and policyname = 'admin_cadastra') then
    create policy "admin_cadastra" on public.banco_horas_lancamentos for insert to authenticated with check (public.eh_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'banco_horas_lancamentos' and policyname = 'admin_altera') then
    create policy "admin_altera" on public.banco_horas_lancamentos for update to authenticated using (public.eh_admin()) with check (public.eh_admin());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'banco_horas_lancamentos' and policyname = 'admin_exclui') then
    create policy "admin_exclui" on public.banco_horas_lancamentos for delete to authenticated using (public.eh_admin());
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'funcionario_alterado' and tgrelid = 'public.banco_horas_lancamentos'::regclass) then
    create trigger funcionario_alterado before update on public.banco_horas_lancamentos for each row execute function public.funcionario_alterado();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'auditoria' and tgrelid = 'public.banco_horas_lancamentos'::regclass) then
    create trigger auditoria after insert or update or delete on public.banco_horas_lancamentos for each row execute function public.registrar_auditoria();
  end if;
end $$;
revoke all on public.banco_horas_lancamentos from anon;
grant select, insert, update, delete on public.banco_horas_lancamentos to authenticated;

-- Dados da tela do banco de horas, até a data p_ate (inclusive).
create or replace function public.banco_horas_dados(p_ate date)
returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.eh_escritorio() then
    raise exception 'Sem permissão para ver o banco de horas';
  end if;
  return json_build_object(
    'funcionarios', coalesce((
      select json_agg(json_build_object(
        'id', f.id, 'nome', f.nome, 'cargo', f.cargo, 'situacao', f.situacao, 'horas_semana', f.horas_semana,
        'data_admissao', f.data_admissao, 'banco_horas_inicio', f.banco_horas_inicio,
        'banco_horas_saldo_inicial', f.banco_horas_saldo_inicial) order by f.nome)
      from funcionarios f), '[]'::json),
    'ponto', coalesce((
      select json_agg(json_build_object('funcionario_id', p.funcionario_id, 'dia', p.dia, 'minutos_trabalhados', p.minutos_trabalhados) order by p.dia)
      from funcionario_ponto p where p.dia <= p_ate), '[]'::json),
    'atestados', coalesce((
      select json_agg(json_build_object('funcionario_id', a.funcionario_id, 'data_inicio', a.data_inicio, 'data_fim', a.data_fim))
      from funcionario_atestados a where a.data_inicio <= p_ate), '[]'::json),
    'lancamentos', coalesce((
      select json_agg(json_build_object('id', l.id, 'funcionario_id', l.funcionario_id, 'dia', l.dia, 'minutos', l.minutos,
        'motivo', l.motivo, 'criado_por_nome', l.criado_por_nome) order by l.dia desc, l.criado_em desc)
      from banco_horas_lancamentos l where l.dia <= p_ate), '[]'::json)
  );
end $$;
revoke execute on function public.banco_horas_dados(date) from public, anon;
grant execute on function public.banco_horas_dados(date) to authenticated;

-- Para desfazer (à mão, se um dia precisar):
-- drop function public.banco_horas_dados(date); drop table public.banco_horas_lancamentos;
