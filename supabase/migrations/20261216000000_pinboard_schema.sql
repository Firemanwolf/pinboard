-- =============================================================================
-- Pinboard: guest-owned Kanban board
--
-- Every row belongs to exactly one Supabase Auth user (anonymous guests sign in
-- with the `authenticated` database role). Row Level Security is enabled on
-- every exposed table, the client is granted only the operations it needs, and
-- composite foreign keys make cross-guest links impossible even if a client
-- guesses another guest's ids.
--
-- Apply with the Supabase SQL editor or `supabase db push`.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

create table public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (title ~ '\S' and char_length(title) <= 200),
  description text check (description is null or char_length(description) <= 5000),
  status      text not null default 'todo'
              check (status in ('todo', 'in_progress', 'in_review', 'done')),
  priority    text not null default 'normal'
              check (priority in ('low', 'normal', 'high')),
  due_date    date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- lets child tables reference (owner, task) so links can never cross guests
  constraint tasks_user_id_id_key unique (user_id, id)
);
create index tasks_user_id_created_at_idx on public.tasks (user_id, created_at);

create table public.team_members (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (name ~ '\S' and char_length(name) <= 60),
  color      text not null default '#5B3CC4' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  constraint team_members_user_id_id_key unique (user_id, id)
);
create index team_members_user_id_idx on public.team_members (user_id, created_at);

create table public.labels (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (name ~ '\S' and char_length(name) <= 40),
  color      text not null default '#5B3CC4' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  constraint labels_user_id_id_key unique (user_id, id)
);
-- one "Bug" per guest, case-insensitive
create unique index labels_user_id_name_key on public.labels (user_id, lower(btrim(name)));

-- Many-to-many: replaces a single tasks.assignee_id so a task can have several members.
create table public.task_assignees (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id    uuid not null,
  member_id  uuid not null,
  created_at timestamptz not null default now(),
  primary key (task_id, member_id),
  constraint task_assignees_task_fkey
    foreign key (user_id, task_id) references public.tasks (user_id, id) on delete cascade,
  constraint task_assignees_member_fkey
    foreign key (user_id, member_id) references public.team_members (user_id, id) on delete cascade
);
create index task_assignees_user_id_idx on public.task_assignees (user_id);
create index task_assignees_member_idx on public.task_assignees (user_id, member_id);

create table public.task_labels (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id    uuid not null,
  label_id   uuid not null,
  created_at timestamptz not null default now(),
  primary key (task_id, label_id),
  constraint task_labels_task_fkey
    foreign key (user_id, task_id) references public.tasks (user_id, id) on delete cascade,
  constraint task_labels_label_fkey
    foreign key (user_id, label_id) references public.labels (user_id, id) on delete cascade
);
create index task_labels_user_id_idx on public.task_labels (user_id);
create index task_labels_label_idx on public.task_labels (user_id, label_id);

create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id    uuid not null,
  body       text not null check (body ~ '\S' and char_length(body) <= 4000),
  created_at timestamptz not null default now(),
  constraint comments_task_fkey
    foreign key (user_id, task_id) references public.tasks (user_id, id) on delete cascade
);
create index comments_task_id_created_at_idx on public.comments (task_id, created_at);
create index comments_user_id_idx on public.comments (user_id);

-- Written only by triggers; read-only to clients.
create table public.task_activity (
  id         uuid primary key default gen_random_uuid(),
  seq        bigint generated always as identity,
  user_id    uuid not null references auth.users (id) on delete cascade,
  task_id    uuid not null,
  event_type text not null check (event_type in (
               'created', 'moved', 'renamed', 'description', 'priority', 'due_date',
               'assigned', 'unassigned', 'labeled', 'unlabeled')),
  from_value text,
  to_value   text,
  created_at timestamptz not null default clock_timestamp(),
  constraint task_activity_task_fkey
    foreign key (user_id, task_id) references public.tasks (user_id, id) on delete cascade
);
create index task_activity_task_id_seq_idx on public.task_activity (task_id, seq);
create index task_activity_user_id_idx on public.task_activity (user_id);

-- -----------------------------------------------------------------------------
-- Row Level Security: a guest can only ever see or touch their own rows.
-- `(select auth.uid())` is evaluated once per statement instead of per row.
-- -----------------------------------------------------------------------------

alter table public.tasks          enable row level security;
alter table public.team_members   enable row level security;
alter table public.labels         enable row level security;
alter table public.task_assignees enable row level security;
alter table public.task_labels    enable row level security;
alter table public.comments       enable row level security;
alter table public.task_activity  enable row level security;

create policy "Guests read their own tasks" on public.tasks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Guests create their own tasks" on public.tasks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Guests update their own tasks" on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Guests delete their own tasks" on public.tasks
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Guests read their own team" on public.team_members
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Guests add to their own team" on public.team_members
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Guests edit their own team" on public.team_members
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Guests remove from their own team" on public.team_members
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Guests read their own labels" on public.labels
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Guests create their own labels" on public.labels
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Guests edit their own labels" on public.labels
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Guests delete their own labels" on public.labels
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Guests read their own assignments" on public.task_assignees
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Guests assign within their own board" on public.task_assignees
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Guests unassign within their own board" on public.task_assignees
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Guests read their own task labels" on public.task_labels
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Guests label their own tasks" on public.task_labels
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Guests unlabel their own tasks" on public.task_labels
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Guests read their own comments" on public.comments
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Guests comment on their own tasks" on public.comments
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Guests read their own activity" on public.task_activity
  for select to authenticated using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- Privileges: nothing for `anon` (no session = no data); only what the UI needs
-- for `authenticated`. Column lists stop clients from writing owner or
-- timestamp columns directly.
-- -----------------------------------------------------------------------------

revoke all on public.tasks, public.team_members, public.labels, public.task_assignees,
  public.task_labels, public.comments, public.task_activity from anon, authenticated;

grant select, delete on public.tasks to authenticated;
grant insert (title, description, status, priority, due_date) on public.tasks to authenticated;
grant update (title, description, status, priority, due_date) on public.tasks to authenticated;

grant select, delete on public.team_members to authenticated;
grant insert (name, color), update (name, color) on public.team_members to authenticated;

grant select, delete on public.labels to authenticated;
grant insert (name, color), update (name, color) on public.labels to authenticated;

grant select, delete on public.task_assignees to authenticated;
grant insert (task_id, member_id) on public.task_assignees to authenticated;

grant select, delete on public.task_labels to authenticated;
grant insert (task_id, label_id) on public.task_labels to authenticated;

grant select on public.comments to authenticated;
grant insert (task_id, body) on public.comments to authenticated;

grant select on public.task_activity to authenticated;

-- -----------------------------------------------------------------------------
-- Triggers: timestamps and the activity log.
-- Activity functions are SECURITY DEFINER so they can write the read-only
-- history table; they only ever copy the owner from the row being changed,
-- and that row has already passed RLS. Because they run inside the same
-- transaction, a failed change never leaves a phantom event.
-- -----------------------------------------------------------------------------

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger tasks_touch_updated_at
  before update on public.tasks
  for each row execute function private.touch_updated_at();

create function private.log_task_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.task_activity (user_id, task_id, event_type, to_value)
    values (new.user_id, new.id, 'created', new.status);
    return null;
  end if;

  if new.status is distinct from old.status then
    insert into public.task_activity (user_id, task_id, event_type, from_value, to_value)
    values (new.user_id, new.id, 'moved', old.status, new.status);
  end if;
  if new.title is distinct from old.title then
    insert into public.task_activity (user_id, task_id, event_type, from_value, to_value)
    values (new.user_id, new.id, 'renamed', old.title, new.title);
  end if;
  if new.description is distinct from old.description then
    insert into public.task_activity (user_id, task_id, event_type, from_value, to_value)
    values (new.user_id, new.id, 'description',
            left(old.description, 280), left(new.description, 280));
  end if;
  if new.priority is distinct from old.priority then
    insert into public.task_activity (user_id, task_id, event_type, from_value, to_value)
    values (new.user_id, new.id, 'priority', old.priority, new.priority);
  end if;
  if new.due_date is distinct from old.due_date then
    insert into public.task_activity (user_id, task_id, event_type, from_value, to_value)
    values (new.user_id, new.id, 'due_date', old.due_date::text, new.due_date::text);
  end if;
  return null;
end;
$$;

create trigger tasks_log_activity
  after insert or update on public.tasks
  for each row execute function private.log_task_activity();

-- Assignment history stores the member's name at the time, so the timeline
-- still reads correctly after a member is renamed or removed.
create function private.log_assignee_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row  public.task_assignees;
  v_name text;
begin
  if tg_op = 'INSERT' then v_row := new; else v_row := old; end if;

  -- Skip rows removed by a cascade (task or member being deleted).
  if not exists (select 1 from public.tasks t where t.id = v_row.task_id) then
    return null;
  end if;
  select m.name into v_name from public.team_members m where m.id = v_row.member_id;
  if v_name is null then
    return null;
  end if;

  insert into public.task_activity (user_id, task_id, event_type, to_value)
  values (v_row.user_id, v_row.task_id,
          case when tg_op = 'INSERT' then 'assigned' else 'unassigned' end, v_name);
  return null;
end;
$$;

create trigger task_assignees_log_activity
  after insert or delete on public.task_assignees
  for each row execute function private.log_assignee_activity();

create function private.log_label_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row  public.task_labels;
  v_name text;
begin
  if tg_op = 'INSERT' then v_row := new; else v_row := old; end if;

  if not exists (select 1 from public.tasks t where t.id = v_row.task_id) then
    return null;
  end if;
  select l.name into v_name from public.labels l where l.id = v_row.label_id;
  if v_name is null then
    return null;
  end if;

  insert into public.task_activity (user_id, task_id, event_type, to_value)
  values (v_row.user_id, v_row.task_id,
          case when tg_op = 'INSERT' then 'labeled' else 'unlabeled' end, v_name);
  return null;
end;
$$;

create trigger task_labels_log_activity
  after insert or delete on public.task_labels
  for each row execute function private.log_label_activity();

revoke all on function private.touch_updated_at() from public;
revoke all on function private.log_task_activity() from public;
revoke all on function private.log_assignee_activity() from public;
revoke all on function private.log_label_activity() from public;

-- -----------------------------------------------------------------------------
-- RPCs: multi-table saves run in one transaction. SECURITY INVOKER, so every
-- statement inside is still subject to the caller's RLS policies and grants.
-- -----------------------------------------------------------------------------

create function public.create_task(
  p_title        text,
  p_description  text   default null,
  p_status       text   default 'todo',
  p_priority     text   default 'normal',
  p_due_date     date   default null,
  p_assignee_ids uuid[] default '{}',
  p_label_ids    uuid[] default '{}'
)
returns public.tasks
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_task public.tasks;
begin
  insert into public.tasks (title, description, status, priority, due_date)
  values (
    regexp_replace(coalesce(p_title, ''), '^\s+|\s+$', '', 'g'),
    nullif(regexp_replace(coalesce(p_description, ''), '^\s+|\s+$', '', 'g'), ''),
    coalesce(p_status, 'todo'),
    coalesce(p_priority, 'normal'),
    p_due_date
  )
  returning * into v_task;

  insert into public.task_assignees (task_id, member_id)
  select distinct v_task.id, m from unnest(coalesce(p_assignee_ids, '{}'::uuid[])) as m;

  insert into public.task_labels (task_id, label_id)
  select distinct v_task.id, l from unnest(coalesce(p_label_ids, '{}'::uuid[])) as l;

  return v_task;
end;
$$;

-- Saves the editable fields of a task plus its assignees and labels.
-- Status changes go through a plain UPDATE (the same mutation as drag-and-drop).
create function public.save_task(
  p_task_id      uuid,
  p_title        text,
  p_description  text,
  p_priority     text,
  p_due_date     date,
  p_assignee_ids uuid[],
  p_label_ids    uuid[]
)
returns public.tasks
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_task        public.tasks;
  v_title       text := regexp_replace(coalesce(p_title, ''), '^\s+|\s+$', '', 'g');
  v_description text := nullif(regexp_replace(coalesce(p_description, ''), '^\s+|\s+$', '', 'g'), '');
  v_assignees   uuid[] := coalesce(p_assignee_ids, '{}'::uuid[]);
  v_labels      uuid[] := coalesce(p_label_ids, '{}'::uuid[]);
begin
  -- RLS hides other guests' tasks, so this also proves ownership.
  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;

  if (v_task.title, v_task.description, v_task.priority, v_task.due_date)
     is distinct from (v_title, v_description, coalesce(p_priority, 'normal'), p_due_date) then
    update public.tasks
       set title = v_title,
           description = v_description,
           priority = coalesce(p_priority, 'normal'),
           due_date = p_due_date
     where id = p_task_id
    returning * into v_task;
  end if;

  delete from public.task_assignees
   where task_id = p_task_id and not (member_id = any (v_assignees));
  insert into public.task_assignees (task_id, member_id)
  select distinct p_task_id, m from unnest(v_assignees) as m
  on conflict (task_id, member_id) do nothing;

  delete from public.task_labels
   where task_id = p_task_id and not (label_id = any (v_labels));
  insert into public.task_labels (task_id, label_id)
  select distinct p_task_id, l from unnest(v_labels) as l
  on conflict (task_id, label_id) do nothing;

  return v_task;
end;
$$;

revoke all on function public.create_task(text, text, text, text, date, uuid[], uuid[]) from public, anon;
revoke all on function public.save_task(uuid, text, text, text, date, uuid[], uuid[]) from public, anon;
grant execute on function public.create_task(text, text, text, text, date, uuid[], uuid[]) to authenticated;
grant execute on function public.save_task(uuid, text, text, text, date, uuid[], uuid[]) to authenticated;
