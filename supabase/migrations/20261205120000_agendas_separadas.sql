-- Agendas separadas: a Agenda abre na agenda geral da São João e cada pessoa
-- (Andreina, Douglas, Giovane…) pode ter a própria agenda, ligada ao Google Agenda dela.
-- "geral = true" marca um Google Agenda que entra junto na agenda geral da São João.
alter table public.agendas_google
  add column if not exists geral boolean not null default false;

-- Toda a equipe do escritório pode adicionar e editar agendas.
-- Tirar uma agenda: só o administrador ou quem adicionou.
alter policy "admin_altera" on public.agendas_google
  using (public.eh_admin() or user_id = (select auth.uid()))
  with check (public.eh_admin() or user_id = (select auth.uid()));

create policy "escritorio_adiciona" on public.agendas_google
  for insert to authenticated with check (public.eh_escritorio());

create policy "escritorio_edita" on public.agendas_google
  for update to authenticated using (public.eh_escritorio()) with check (public.eh_escritorio());
