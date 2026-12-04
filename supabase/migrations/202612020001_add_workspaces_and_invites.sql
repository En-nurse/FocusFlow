-- Workspace foundation for FocusFlow collaboration.
-- Run this in the Supabase SQL Editor before using the Workspace screens.

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text,
  invited_by uuid not null references auth.users(id) on delete cascade,
  invite_token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (email is null or email = lower(trim(email)))
);

alter table public.tasks
  add column if not exists workspace_id uuid references public.workspaces(id) on delete set null,
  add column if not exists assigned_to uuid references auth.users(id) on delete set null;

create index if not exists tasks_workspace_id_idx on public.tasks (workspace_id);
create index if not exists tasks_assigned_to_idx on public.tasks (assigned_to);

create table if not exists public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id text not null,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists task_comments_task_created_idx
  on public.task_comments (task_id, created_at);

create or replace function public.delete_task_comments_after_task_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.task_comments where task_id = old.id::text;
  return old;
end;
$$;

drop trigger if exists tasks_delete_comments on public.tasks;
create trigger tasks_delete_comments
  after delete on public.tasks
  for each row execute function public.delete_task_comments_after_task_delete();

create or replace function public.validate_workspace_task_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.workspace_id is not null
     and (new.workspace_id is distinct from old.workspace_id or new.user_id is distinct from old.user_id) then
    raise exception 'Workspace tasks cannot be moved or have their creator changed';
  end if;
  if new.workspace_id is not null and not public.is_workspace_member(new.workspace_id) then
    raise exception 'Workspace membership required';
  end if;
  if new.workspace_id is not null and new.assigned_to is not null and not exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = new.workspace_id and wm.user_id = new.assigned_to
  ) then
    raise exception 'Assignee must be a member of the workspace';
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_validate_workspace_scope on public.tasks;
create trigger tasks_validate_workspace_scope
  before update on public.tasks
  for each row execute function public.validate_workspace_task_scope();

create unique index if not exists workspace_invites_pending_email_idx
  on public.workspace_invites (workspace_id, email)
  where accepted_at is null;

create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = p_workspace_id and wm.user_id = auth.uid()
  );
$$;

create or replace function public.has_workspace_role(p_workspace_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
      and wm.role = any(p_roles)
  );
$$;

create or replace function public.create_workspace(p_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace_id uuid;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 80 then
    raise exception 'Workspace name must be between 2 and 80 characters';
  end if;

  insert into public.workspaces (name, owner_id)
  values (trim(p_name), v_user_id)
  returning id into v_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace_id, v_user_id, 'owner');

  return v_workspace_id;
end;
$$;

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

create or replace function public.list_workspace_members(p_workspace_id uuid)
returns table (user_id uuid, email text, display_name text, role text)
language plpgsql
stable
security definer
set search_path = public
set row_security = off
as $$
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'Workspace membership required';
  end if;

  return query
  select u.id,
         u.email::text,
         coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1))::text,
         wm.role
  from public.workspace_members wm
  join auth.users u on u.id = wm.user_id
  where wm.workspace_id = p_workspace_id
  order by case wm.role when 'owner' then 0 when 'admin' then 1 else 2 end, u.created_at;
end;
$$;

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;
alter table public.task_comments enable row level security;

drop policy if exists workspaces_member_read on public.workspaces;
create policy workspaces_member_read on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));

drop policy if exists workspaces_owner_update on public.workspaces;
create policy workspaces_owner_update on public.workspaces
  for update to authenticated using (public.has_workspace_role(id, array['owner']))
  with check (public.has_workspace_role(id, array['owner']));

drop policy if exists workspaces_owner_delete on public.workspaces;
create policy workspaces_owner_delete on public.workspaces
  for delete to authenticated using (public.has_workspace_role(id, array['owner']));

drop policy if exists workspace_members_member_read on public.workspace_members;
create policy workspace_members_member_read on public.workspace_members
  for select to authenticated using (public.is_workspace_member(workspace_id));

drop policy if exists workspace_invites_admin_read on public.workspace_invites;
create policy workspace_invites_admin_read on public.workspace_invites
  for select to authenticated using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

drop policy if exists tasks_workspace_member_read on public.tasks;
create policy tasks_workspace_member_read on public.tasks
  for select to authenticated
  using (workspace_id is not null and public.is_workspace_member(workspace_id));

drop policy if exists tasks_workspace_member_insert on public.tasks;
create policy tasks_workspace_member_insert on public.tasks
  for insert to authenticated
  with check (
    workspace_id is not null
    and user_id = auth.uid()
    and public.is_workspace_member(workspace_id)
    and (assigned_to is null or exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = tasks.workspace_id and wm.user_id = tasks.assigned_to
    ))
  );

drop policy if exists tasks_workspace_member_update on public.tasks;
create policy tasks_workspace_member_update on public.tasks
  for update to authenticated
  using (workspace_id is not null and public.is_workspace_member(workspace_id))
  with check (
    workspace_id is not null
    and public.is_workspace_member(workspace_id)
    and (assigned_to is null or exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = tasks.workspace_id and wm.user_id = tasks.assigned_to
    ))
  );

drop policy if exists tasks_workspace_member_delete on public.tasks;
create policy tasks_workspace_member_delete on public.tasks
  for delete to authenticated
  using (workspace_id is not null and public.is_workspace_member(workspace_id));

drop policy if exists task_comments_member_read on public.task_comments;
create policy task_comments_member_read on public.task_comments
  for select to authenticated
  using (exists (
    select 1 from public.tasks t
    where t.id::text = task_id
      and (t.user_id = auth.uid() or (t.workspace_id is not null and public.is_workspace_member(t.workspace_id)))
  ));

drop policy if exists task_comments_member_insert on public.task_comments;
create policy task_comments_member_insert on public.task_comments
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.tasks t
      where t.id::text = task_id
        and (t.user_id = auth.uid() or (t.workspace_id is not null and public.is_workspace_member(t.workspace_id)))
    )
  );

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[]) from public;
revoke all on function public.create_workspace(text) from public;
revoke all on function public.create_workspace_invite(uuid, text) from public;
revoke all on function public.add_workspace_member_by_email(uuid, text) from public;
revoke all on function public.accept_workspace_invite(uuid) from public;
revoke all on function public.list_workspace_members(uuid) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;
grant execute on function public.create_workspace(text) to authenticated;
grant execute on function public.create_workspace_invite(uuid, text) to authenticated;
grant execute on function public.add_workspace_member_by_email(uuid, text) to authenticated;
grant execute on function public.accept_workspace_invite(uuid) to authenticated;
grant execute on function public.list_workspace_members(uuid) to authenticated;

grant select on public.workspaces, public.workspace_members, public.workspace_invites to authenticated;
grant update, delete on public.workspaces to authenticated;
grant select, insert on public.task_comments to authenticated;

