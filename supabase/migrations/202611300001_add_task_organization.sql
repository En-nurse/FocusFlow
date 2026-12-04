-- Run this migration in the Supabase SQL Editor before using categories,
-- tags, or checklists in the app.
alter table public.tasks
  add column if not exists category text,
  add column if not exists tags text[] not null default '{}',
  add column if not exists checklist jsonb not null default '[]'::jsonb;

notify pgrst, 'reload schema';
