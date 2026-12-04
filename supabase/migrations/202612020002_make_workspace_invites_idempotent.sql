-- Allow safe retries when StrictMode or a network retry submits the same invite twice.
create or replace function public.accept_workspace_invite(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_invite public.workspace_invites%rowtype;
begin
  if v_user_id is null then raise exception 'Sign in before accepting an invite'; end if;
  select lower(u.email) into v_email from auth.users u where u.id = v_user_id;
  if v_email is null then raise exception 'Account email is unavailable'; end if;

  select * into v_invite
  from public.workspace_invites wi
  where wi.invite_token = p_token
  for update;

  if not found then
    raise exception 'This invitation is invalid or expired';
  end if;
  if v_invite.accepted_at is not null then
    if v_invite.accepted_by = v_user_id then
      return v_invite.workspace_id;
    end if;
    raise exception 'This invitation is invalid or expired';
  end if;
  if v_invite.expires_at <= now() then
    raise exception 'This invitation is invalid or expired';
  end if;
  if v_invite.email is null then
    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_invite.workspace_id, v_user_id, 'member')
    on conflict (workspace_id, user_id) do nothing;
    return v_invite.workspace_id;
  end if;
  if v_invite.email <> v_email then
    raise exception 'Sign in with the email address the invitation was sent to';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_invite.workspace_id, v_user_id, 'member')
  on conflict (workspace_id, user_id) do nothing;

  update public.workspace_invites
  set accepted_at = now(), accepted_by = v_user_id
  where id = v_invite.id;

  return v_invite.workspace_id;
end;
$$;

revoke all on function public.accept_workspace_invite(uuid) from public;
grant execute on function public.accept_workspace_invite(uuid) to authenticated;
