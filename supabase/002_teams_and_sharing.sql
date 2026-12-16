-- Teams, shared folders and read-only share links.
-- Run once after schema.sql: Supabase Dashboard → SQL Editor → New query → paste → Run.
-- Safe to run again.

-- Teams ---------------------------------------------------------------------

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  email text,
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.invites (
  token uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days'
);

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade, -- null: a personal folder
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  created_at timestamptz not null default now()
);

alter table public.transcripts add column if not exists workspace_id uuid references public.workspaces (id) on delete set null;
alter table public.transcripts add column if not exists folder_id uuid references public.folders (id) on delete set null;
alter table public.transcripts add column if not exists share_id uuid unique;
create index if not exists transcripts_workspace on public.transcripts (workspace_id, created_at desc);

-- Membership checks used by the access rules. They run with the owner's rights so
-- the rules on workspace_members don't have to look at themselves.
create or replace function public.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspace_members where workspace_id = ws and user_id = auth.uid());
$$;

create or replace function public.is_owner(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspace_members where workspace_id = ws and user_id = auth.uid() and role = 'owner');
$$;

-- Whoever creates a team becomes its owner.
create or replace function public.add_workspace_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into workspace_members (workspace_id, user_id, role, email)
  values (new.id, new.created_by, 'owner', (select email from auth.users where id = new.created_by))
  on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists workspace_owner on public.workspaces;
create trigger workspace_owner after insert on public.workspaces for each row execute function public.add_workspace_owner();

-- Joining through an invite link. Returns the team's id.
create or replace function public.accept_invite(invite_token uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select workspace_id into ws from invites where token = invite_token and expires_at > now();
  if ws is null then raise exception 'This invite link has expired or is not valid'; end if;
  insert into workspace_members (workspace_id, user_id, role, email)
  values (ws, auth.uid(), 'member', (select email from auth.users where id = auth.uid()))
  on conflict do nothing;
  return ws;
end;
$$;

-- Read-only share links: anyone with the link can read that one transcript, nothing else.
create or replace function public.get_shared_transcript(sid uuid)
returns table (title text, file_name text, model text, language text, task text, duration_s real, segments jsonb, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select title, file_name, model, language, task, duration_s, segments, created_at from transcripts where share_id = sid;
$$;

grant execute on function public.accept_invite(uuid) to authenticated;
grant execute on function public.get_shared_transcript(uuid) to anon, authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.is_owner(uuid) to authenticated;

-- Access rules --------------------------------------------------------------

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.invites enable row level security;
alter table public.folders enable row level security;

drop policy if exists "members read" on public.workspaces;
create policy "members read" on public.workspaces for select to authenticated using (public.is_member(id) or created_by = auth.uid());
drop policy if exists "anyone creates" on public.workspaces;
create policy "anyone creates" on public.workspaces for insert to authenticated with check (created_by = auth.uid());
drop policy if exists "owners rename" on public.workspaces;
create policy "owners rename" on public.workspaces for update to authenticated using (public.is_owner(id));
drop policy if exists "owners delete" on public.workspaces;
create policy "owners delete" on public.workspaces for delete to authenticated using (public.is_owner(id));

drop policy if exists "members see members" on public.workspace_members;
create policy "members see members" on public.workspace_members for select to authenticated using (public.is_member(workspace_id));
drop policy if exists "leave or remove" on public.workspace_members;
create policy "leave or remove" on public.workspace_members for delete to authenticated using (user_id = auth.uid() or public.is_owner(workspace_id));

drop policy if exists "members manage invites" on public.invites;
create policy "members manage invites" on public.invites for all to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

drop policy if exists "folder access" on public.folders;
create policy "folder access" on public.folders for all to authenticated
  using ((workspace_id is null and user_id = auth.uid()) or public.is_member(workspace_id))
  with check ((workspace_id is null and user_id = auth.uid()) or public.is_member(workspace_id));

-- Transcripts: your own, plus everything in teams you belong to.
drop policy if exists "read own" on public.transcripts;
drop policy if exists "insert own" on public.transcripts;
drop policy if exists "update own" on public.transcripts;
drop policy if exists "delete own" on public.transcripts;
drop policy if exists "read own or team" on public.transcripts;
drop policy if exists "insert own or team" on public.transcripts;
drop policy if exists "update own or team" on public.transcripts;
drop policy if exists "delete own or team owner" on public.transcripts;

create policy "read own or team" on public.transcripts for select to authenticated
  using (user_id = auth.uid() or (workspace_id is not null and public.is_member(workspace_id)));
create policy "insert own or team" on public.transcripts for insert to authenticated
  with check (user_id = auth.uid() and (workspace_id is null or public.is_member(workspace_id)));
create policy "update own or team" on public.transcripts for update to authenticated
  using (user_id = auth.uid() or (workspace_id is not null and public.is_member(workspace_id)))
  with check ((workspace_id is null and user_id = auth.uid()) or (workspace_id is not null and public.is_member(workspace_id)));
create policy "delete own or team owner" on public.transcripts for delete to authenticated
  using (user_id = auth.uid() or (workspace_id is not null and public.is_owner(workspace_id)));
