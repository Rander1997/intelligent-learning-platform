-- Preserve the source device's PDF archive update timestamp and maintain profile timestamps.
alter table public.learner_files
  add column if not exists source_updated_at timestamptz not null default now();

create or replace function public.touch_learner_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists learner_profiles_touch_updated_at on public.learner_profiles;
create trigger learner_profiles_touch_updated_at
  before update on public.learner_profiles
  for each row execute function public.touch_learner_profile_updated_at();
