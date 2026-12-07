-- O site não envia p_parceiro quando nenhum parceiro é escolhido; sem valor padrão
-- a API não encontrava a função ("Could not find the function ... in the schema cache").
create or replace function public.admin_criar_usuario(p_email text, p_senha text, p_nome text, p_papel papel_usuario, p_parceiro uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.eh_admin() then raise exception 'Só o administrador pode criar usuários.'; end if;
  perform set_config('emob.criado_pelo_admin', 'sim', true);
  v_id := public.criar_usuario_auth(p_email, p_senha);
  update perfis set nome = nullif(trim(p_nome), ''), papel = coalesce(p_papel, 'vendedor'), parceiro_id = p_parceiro
   where user_id = v_id;
  return v_id;
end $$;
revoke execute on function public.admin_criar_usuario(text, text, text, papel_usuario, uuid) from public, anon;
grant execute on function public.admin_criar_usuario(text, text, text, papel_usuario, uuid) to authenticated;
notify pgrst, 'reload schema';
