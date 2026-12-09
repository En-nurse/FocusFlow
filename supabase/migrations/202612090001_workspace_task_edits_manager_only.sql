-- Workspace task details are editable only by workspace owners/admins.
-- Assigned members may still change the status of their own task.

drop policy if exists tasks_workspace_member_update on public.tasks;
create policy tasks_workspace_member_update
  on public.tasks
  for update
  to authenticated
  using (
    workspace_id is not null
    and public.is_workspace_member(workspace_id)
    and (
      public.has_workspace_role(workspace_id, array['owner', 'admin'])
      or assigned_to = auth.uid()
    )
  )
  with check (
    workspace_id is not null
    and public.is_workspace_member(workspace_id)
    and (
      public.has_workspace_role(workspace_id, array['owner', 'admin'])
      or assigned_to = auth.uid()
    )
    and (
      assigned_to is null
      or exists (
        select 1
        from public.workspace_members wm
        where wm.workspace_id = tasks.workspace_id
          and wm.user_id = tasks.assigned_to
      )
    )
  );

create or replace function public.enforce_workspace_task_manager_edits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.workspace_id is null
     or public.has_workspace_role(old.workspace_id, array['owner', 'admin']) then
    return new;
  end if;

  if old.assigned_to is distinct from auth.uid() then
    raise exception 'Only the assigned member or workspace managers can update this task';
  end if;

  if (to_jsonb(new) - 'status' - 'updated_at')
     is distinct from (to_jsonb(old) - 'status' - 'updated_at') then
    raise exception 'Only workspace owners and admins can edit task details';
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_workspace_manager_edit_guard on public.tasks;
create trigger tasks_workspace_manager_edit_guard
  before update on public.tasks
  for each row execute function public.enforce_workspace_task_manager_edits();

notify pgrst, 'reload schema';
