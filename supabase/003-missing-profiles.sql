-- ============================================================================
-- 003 — Give every login account a profiles row
-- Run once in Supabase → SQL Editor. Safe to run again (only adds missing rows).
--
-- Why: some older accounts (created before the handle_new_user trigger) have a
-- login but no profiles row. Without a row, payments can't mark them as paid.
-- New rows start as 'demo'; the access trigger from 002 keeps access_status right.
-- ============================================================================

insert into public.profiles (id)
select u.id
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- Check: every login now has a profile (missing_profiles should be 0).
select
  (select count(*) from auth.users) as logins,
  (select count(*) from public.profiles) as profiles,
  (select count(*) from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id)) as missing_profiles;
