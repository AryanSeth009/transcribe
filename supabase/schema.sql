-- Run this once in your Supabase project: Dashboard → SQL Editor → New query → paste → Run.
-- It creates the table for saved transcripts. Audio is never stored, only the text.

create table if not exists public.transcripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  file_name text not null,
  model text not null,
  language text,
  task text not null default 'transcribe',
  duration_s real not null default 0,
  segments jsonb not null default '[]'::jsonb,
  full_text text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists transcripts_user_created on public.transcripts (user_id, created_at desc);

-- Each person can only see and change their own transcripts.
alter table public.transcripts enable row level security;

drop policy if exists "read own" on public.transcripts;
create policy "read own" on public.transcripts for select to authenticated using (auth.uid() = user_id);

drop policy if exists "insert own" on public.transcripts;
create policy "insert own" on public.transcripts for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "update own" on public.transcripts;
create policy "update own" on public.transcripts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "delete own" on public.transcripts;
create policy "delete own" on public.transcripts for delete to authenticated using (auth.uid() = user_id);
