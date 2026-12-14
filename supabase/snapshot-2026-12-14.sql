-- ============================================================================
-- 2xSAT Supabase setup — SNAPSHOT taken 2026-12-14
--
-- A record of what was already in the Supabase dashboard on this date,
-- rebuilt from a read-only report. It is documentation: DO NOT RUN IT.
-- Changes made after this date live in numbered files in this folder.
-- ============================================================================

-- ---------- profiles: one row per user, says whether they have paid ----------
create table public.profiles (
  id                 uuid primary key default gen_random_uuid(),  -- same as auth.users.id
  created_at         timestamptz not null default now(),
  access_status      text not null default 'demo',                -- 'paid' unlocks everything
  stripe_customer_id text
);
alter table public.profiles enable row level security;

create policy "Users can read own profile" on public.profiles
  for select to authenticated using (auth.uid() = id);

-- NOTE: too open — any visitor can insert any row. Removed in 001.
create policy "Allow insert for authenticated users" on public.profiles
  for insert to public with check (true);

-- No UPDATE or DELETE policy: users cannot change their own access_status.

-- ---------- practice_sessions: practice progress ----------
create table public.practice_sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid,
  set_id        text,
  current_index integer,
  answers       jsonb,
  status        text default 'in_progress',
  created_at    timestamp default now(),
  updated_at    timestamp default now(),
  question_ids  jsonb default '[]'::jsonb,
  correct_count integer,
  total_count   integer,
  topics        text,
  subject       text default 'math'
);
alter table public.practice_sessions enable row level security;

create policy "Users can access own practice sessions" on public.practice_sessions
  for all to public using (auth.uid() = user_id);

-- ---------- test_sessions: one row per test module attempt ----------
create table public.test_sessions (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz default now(),
  user_id          uuid not null default gen_random_uuid(),
  test_id          text,
  module           bigint,
  module_file      text,
  answers          jsonb,
  flagged          jsonb,
  current_question bigint,
  time_left        bigint,
  status           text,
  attempt_id       uuid,
  correct_count    integer,
  total_count      integer,
  topics           text,
  subject          text default 'math'
);
alter table public.test_sessions enable row level security;

create policy "Users can insert own test sessions" on public.test_sessions
  for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can read own test sessions" on public.test_sessions
  for select to authenticated using (auth.uid() = user_id);
create policy "Users can update own test sessions" on public.test_sessions
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------- test_results: NOT used by the website. RLS on, no policies = locked. ----------
create table public.test_results (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  user_id       uuid not null default gen_random_uuid(),
  test_id       text,
  module1_score bigint,
  module2_score bigint,
  total_score   bigint
);
alter table public.test_results enable row level security;

-- ---------- New user -> profile row with access_status 'demo' ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, access_status)
  values (new.id, 'demo');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Supabase's own helper: auto-enables RLS on every new public table ----------
-- public.rls_auto_enable() (event trigger function) — keep it.
