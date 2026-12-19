-- ============================================================================
-- 001 — Lock down profile inserts
-- Run once in Supabase → SQL Editor.
--
-- Why: the policy "Allow insert for authenticated users" lets ANY visitor
-- (even one who isn't logged in) add rows to profiles, including rows with
-- access_status = 'paid'. The website never inserts profiles itself — the
-- handle_new_user trigger does it — so this policy isn't needed.
-- ============================================================================

drop policy if exists "Allow insert for authenticated users" on public.profiles;

-- Hardening recommended by Supabase for "security definer" functions:
-- don't let the function look up tables by a search path someone could change.
alter function public.handle_new_user() set search_path = '';
