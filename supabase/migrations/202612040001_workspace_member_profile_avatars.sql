-- Return the currently selected profile avatar to authorized workspace members.
-- The object remains private; users can only sign a URL for their own avatar or
-- the current avatar of a person who shares one of their workspaces.

drop function if exists public.list_workspace_members(uuid);

create function public.list_workspace_members(p_workspace_id uuid)
returns table (
  user_id uuid,
  email text,
  display_name text,
  role text,
  avatar_path text
)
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
         wm.role,
         nullif(u.raw_user_meta_data ->> 'avatar_path', '')::text
  from public.workspace_members wm
  join auth.users u on u.id = wm.user_id
  where wm.workspace_id = p_workspace_id
  order by case wm.role when 'owner' then 0 when 'admin' then 1 else 2 end, u.created_at;
end;
$$;

revoke all on function public.list_workspace_members(uuid) from public;
grant execute on function public.list_workspace_members(uuid) to authenticated;

create or replace function public.can_read_workspace_profile_avatar(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
  select exists (
    select 1
    from auth.users avatar_owner
    where avatar_owner.raw_user_meta_data ->> 'avatar_path' = p_object_name
      and exists (
        select 1
        from public.workspace_members viewer_membership
        join public.workspace_members owner_membership
          on owner_membership.workspace_id = viewer_membership.workspace_id
        where viewer_membership.user_id = auth.uid()
          and owner_membership.user_id = avatar_owner.id
      )
  );
$$;

revoke all on function public.can_read_workspace_profile_avatar(text) from public;
grant execute on function public.can_read_workspace_profile_avatar(text) to authenticated;

drop policy if exists workspace_members_read_profile_avatars on storage.objects;
create policy workspace_members_read_profile_avatars
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'task-images'
    and public.can_read_workspace_profile_avatar(name)
  );
