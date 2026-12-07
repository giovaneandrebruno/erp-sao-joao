-- Agenda geral da São João com nome e cor editáveis, e ordem das abas da Agenda.
-- A ordem vale para todas as abas: a geral (tabela agenda_geral) e as separadas (agendas_google.ordem).
-- Quem é do escritório (administrador ou vendedor) muda nome, cor e ordem.

create table if not exists public.agenda_geral (
  id boolean primary key default true check (id),
  nome text not null default 'São João' check (length(btrim(nome)) > 0),
  cor text check (cor is null or cor ~ '^#[0-9a-f]{6}$'),
  ordem integer not null default 0
);
insert into public.agenda_geral default values on conflict (id) do nothing;

alter table public.agenda_geral enable row level security;
create policy "todos_leem" on public.agenda_geral for select to authenticated using (true);
create policy "escritorio_edita" on public.agenda_geral for update to authenticated
  using (public.eh_escritorio()) with check (public.eh_escritorio());
grant select, update on public.agenda_geral to authenticated;

-- posição da aba; vazio = vai para o fim, em ordem alfabética
alter table public.agendas_google add column if not exists ordem integer;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'auditoria' and tgrelid = 'public.agenda_geral'::regclass) then
    create trigger auditoria after insert or update or delete on public.agenda_geral
      for each row execute function public.registrar_auditoria();
  end if;
end $$;
