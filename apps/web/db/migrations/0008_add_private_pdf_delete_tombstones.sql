-- Keep explicit personal PDF deletions synchronized across devices.
alter table public.learner_files
  add column if not exists is_deleted boolean not null default false,
  add column if not exists deleted_at timestamptz;

create index if not exists learner_files_active_updated_idx
  on public.learner_files (user_id, updated_at desc)
  where is_deleted = false;
