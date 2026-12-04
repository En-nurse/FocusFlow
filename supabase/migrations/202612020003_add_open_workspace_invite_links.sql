-- Open invite links can be reused by multiple accounts until they expire.
-- Workspace owners/admins can also add an existing account directly by email.

alter table public.workspace_invites alter column email drop not null;
alter table public.workspace_invites drop constraint if exists workspace_invites_email_check;
alter table public.workspace_invites
  add constraint workspace_invites_email_check
  check (email is null or email = lower(trim(email)));

create or replace function public.create_workspace_invite(p_workspace_id uuid, p_email text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_token uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.has_workspace_role(p_workspace_id, array['owner', 'admin']) then
    raise exception 'Only workspace owners and admins can invite members';
  end if;

  if v_email = '' then
    insert into public.workspace_invites (workspace_id, email, invited_by, expires_at)
    values (p_workspace_id, null, auth.uid(), now() + interval '7 days')
    returning invite_token into v_token;
    return v_token;
  end if;

  if v_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid email address';
  end if;
  if exists (
    select 1 from auth.users u
    join public.workspace_members wm on wm.user_id = u.id
    where wm.workspace_id = p_workspace_id and lower(u.email) = v_email
  ) then
    raise exception 'This user is already a workspace member';
  end if;

  insert into public.workspace_invites (workspace_id, email, invited_by, expires_at, accepted_at, accepted_by)
  values (p_workspace_id, v_email, auth.uid(), now() + interval '7 days', null, null)
  on conflict (workspace_id, email) where accepted_at is null
  do update set invited_by = excluded.invited_by,
                invite_token = gen_random_uuid(),
                expires_at = excluded.expires_at,
                created_at = now()
  returning invite_token into v_token;
  return v_token;
end;
$$;

create or replace function public.add_workspace_member_by_email(p_workspace_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.has_workspace_role(p_workspace_id, array['owner', 'admin']) then
    raise exception 'Only workspace owners and admins can add members';
  end if;
  if v_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid email address';
  end if;

  select u.id into v_user_id from auth.users u where lower(u.email) = v_email limit 1;
  if v_user_id is null then raise exception 'No FocusFlow account exists for this email'; end if;
  if exists (select 1 from public.workspace_members wm where wm.workspace_id = p_workspace_id and wm.user_id = v_user_id) then
    raise exception 'This user is already a workspace member';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (p_workspace_id, v_user_id, 'member');
  delete from public.workspace_invites
  where workspace_id = p_workspace_id and email = v_email and accepted_at is null;
  return v_user_id;
end;
$$;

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
  if v_invite.expires_at <= now() then
    raise exception 'This invitation is invalid or expired';
  end if;

  if v_invite.email is null then
    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_invite.workspace_id, v_user_id, 'member')
    on conflict (workspace_id, user_id) do nothing;
    return v_invite.workspace_id;
  end if;

  if v_invite.accepted_at is not null then
    if v_invite.accepted_by = v_user_id then return v_invite.workspace_id; end if;
    raise exception 'This invitation is invalid or expired';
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

revoke all on function public.create_workspace_invite(uuid, text) from public;
revoke all on function public.add_workspace_member_by_email(uuid, text) from public;
revoke all on function public.accept_workspace_invite(uuid) from public;
grant execute on function public.create_workspace_invite(uuid, text) to authenticated;
grant execute on function public.add_workspace_member_by_email(uuid, text) to authenticated;
grant execute on function public.accept_workspace_invite(uuid) to authenticated;
