-- ============================================================================
-- 002 — Separate "paid" switches for Stripe, Apple and manual access
-- Run once in Supabase → SQL Editor, then deploy the new stripe-webhook straight away.
--
-- Why: profiles.access_status stays the ONE thing the website and app check.
-- Instead of Stripe and Apple both writing it (and overwriting each other),
-- each source gets its own switch, and a trigger sets
--   access_status = 'paid'  if any switch is on, otherwise 'demo'.
-- Users still cannot change any of this: profiles has no UPDATE policy (RLS).
-- ============================================================================

-- Add the switches and move today's paid users over — only the first time this runs,
-- so running the file again can never undo later changes.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'profiles' and column_name = 'stripe_active') then
    alter table public.profiles
      add column stripe_active    boolean     not null default false,  -- set by stripe-webhook
      add column apple_active     boolean     not null default false,  -- set by revenuecat-webhook
      add column apple_expires_at timestamptz,                         -- when the Apple period ends
      add column manual_access    boolean     not null default false,  -- set by hand (owner, App Review account)
      add column access_updated_at timestamptz;

    -- Keep everyone who is paid today paid:
    --   paid with a Stripe customer id  -> stripe_active
    --   paid without one (set by hand)  -> manual_access
    update public.profiles set stripe_active = true
      where access_status = 'paid' and stripe_customer_id is not null;
    update public.profiles set manual_access = true
      where access_status = 'paid' and stripe_customer_id is null;
  end if;
end;
$$;

-- The rule: access_status always follows the three switches.
create or replace function public.sync_access_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.access_status := case
    when new.stripe_active or new.apple_active or new.manual_access then 'paid'
    else 'demo'
  end;
  if tg_op = 'INSERT'
     or new.access_status is distinct from old.access_status
     or new.stripe_active is distinct from old.stripe_active
     or new.apple_active is distinct from old.apple_active
     or new.manual_access is distinct from old.manual_access then
    new.access_updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_sync_access on public.profiles;
create trigger profiles_sync_access
  before insert or update on public.profiles
  for each row execute function public.sync_access_status();

-- Check: who is paid, and why (should match what you had before running this).
select access_status, stripe_active, apple_active, manual_access, count(*)
from public.profiles
group by 1, 2, 3, 4
order by 1;
