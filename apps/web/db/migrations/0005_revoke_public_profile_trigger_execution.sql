-- Prevent direct invocation of the SECURITY DEFINER auth.users insert trigger.
-- The trigger remains functional when an auth.users row is created by Supabase Auth.
revoke execute on function public.handle_new_rander_user() from public, anon, authenticated;
