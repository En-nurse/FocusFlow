-- Only workspace owners/admins can create shared workspace tasks or reassign them.
-- Personal tasks (workspace_id IS NULL) keep their existing policies.

drop policy if exists tasks_workspace_manager_insert_only on public.tasks;
create policy tasks_workspace_manager_insert_only
  on public.tasks
  as restrictive
  for insert
  to authenticated
  with check (
    workspace_id is null
    or public.has_workspace_role(workspace_id, array['owner', 'admin'])
  );

create or replace function public.require_workspace_manager_for_task_assignment()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if old.workspace_id is not null
     and new.assigned_to is distinct from old.assigned_to
     and not public.has_workspace_role(old.workspace_id, array['owner', 'admin']) then
    raise exception 'Only workspace owners and admins can assign shared tasks';
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_require_workspace_manager_assignment on public.tasks;
create trigger tasks_require_workspace_manager_assignment
  before update of assigned_to on public.tasks
  for each row execute function public.require_workspace_manager_for_task_assignment();
