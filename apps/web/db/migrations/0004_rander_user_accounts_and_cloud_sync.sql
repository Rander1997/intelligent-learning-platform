-- Rander account, isolated learner sync records and private personal-file storage.
-- Google OAuth provider credentials must be configured in Supabase Auth separately.
begin;

create table if not exists public.learner_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text not null default '',
  avatar_url text,
  locale text not null default 'ar-IQ',
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learner_profiles_preferences_object check (jsonb_typeof(preferences) = 'object'),
  constraint learner_profiles_display_name_length check (char_length(display_name) <= 160)
);

create or replace function public.handle_new_rander_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.learner_profiles (user_id, email, display_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (user_id) do update
    set email = excluded.email,
        display_name = case
          when public.learner_profiles.display_name = '' then excluded.display_name
          else public.learner_profiles.display_name
        end,
        avatar_url = coalesce(public.learner_profiles.avatar_url, excluded.avatar_url),
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_rander on auth.users;
create trigger on_auth_user_created_rander
  after insert on auth.users
  for each row execute function public.handle_new_rander_user();

insert into public.learner_profiles (user_id, email, display_name, avatar_url)
select
  u.id,
  u.email,
  coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
           nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
           split_part(coalesce(u.email, ''), '@', 1)),
  nullif(u.raw_user_meta_data ->> 'avatar_url', '')
from auth.users u
on conflict (user_id) do nothing;

create table if not exists public.learner_sync_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  record_type text not null check (record_type in (
    'workspace', 'notebook-page', 'learning-progress', 'user-preferences'
  )),
  record_id text not null,
  payload jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  base_revision bigint not null default 0 check (base_revision >= 0),
  device_id text not null,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, record_type, record_id),
  constraint learner_sync_payload_object check (jsonb_typeof(payload) = 'object'),
  constraint learner_sync_record_id_length check (char_length(record_id) between 1 and 240),
  constraint learner_sync_device_length check (char_length(device_id) between 1 and 160),
  constraint learner_sync_payload_size check (octet_length(payload::text) <= 900000)
);

create index if not exists learner_sync_records_updated_idx
  on public.learner_sync_records (user_id, updated_at asc);
create index if not exists learner_sync_records_type_idx
  on public.learner_sync_records (user_id, record_type, updated_at desc);

create or replace function public.guard_learner_sync_record()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.revision := 1;
    new.base_revision := 0;
    new.created_at := clock_timestamp();
    new.updated_at := new.created_at;
    return new;
  end if;

  if new.user_id is distinct from old.user_id
     or new.record_type is distinct from old.record_type
     or new.record_id is distinct from old.record_id
     or new.created_at is distinct from old.created_at then
    raise exception 'learner sync record identity is immutable'
      using errcode = '55000';
  end if;

  if new.base_revision is distinct from old.revision then
    raise exception 'learner sync revision conflict: expected base revision %, received %',
      old.revision, new.base_revision
      using errcode = '40001';
  end if;

  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists learner_sync_records_guard on public.learner_sync_records;
create trigger learner_sync_records_guard
  before insert or update on public.learner_sync_records
  for each row execute function public.guard_learner_sync_record();

create table if not exists public.learner_files (
  user_id uuid not null references auth.users(id) on delete cascade,
  file_id text not null,
  storage_path text not null,
  file_name text not null,
  media_type text not null default 'application/octet-stream',
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 104857600),
  page_count integer not null check (page_count > 0 and page_count <= 100000),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  folder_id text,
  linked_notebook_id text,
  revision bigint not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, file_id),
  unique (storage_path),
  constraint learner_files_path_owner check (storage_path like user_id::text || '/%'),
  constraint learner_files_name_length check (char_length(file_name) between 1 and 512)
);
create index if not exists learner_files_updated_idx
  on public.learner_files (user_id, updated_at desc);

create or replace function public.guard_learner_file_metadata()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id
       or new.file_id is distinct from old.file_id
       or new.storage_path is distinct from old.storage_path
       or new.created_at is distinct from old.created_at then
      raise exception 'learner file identity is immutable' using errcode = '55000';
    end if;
    new.revision := old.revision + 1;
  else
    new.revision := 1;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
drop trigger if exists learner_files_guard on public.learner_files;
create trigger learner_files_guard
  before insert or update on public.learner_files
  for each row execute function public.guard_learner_file_metadata();

alter table public.learner_profiles enable row level security;
alter table public.learner_sync_records enable row level security;
alter table public.learner_files enable row level security;

drop policy if exists "Learners read their profile" on public.learner_profiles;
create policy "Learners read their profile"
  on public.learner_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Learners update their profile" on public.learner_profiles;
create policy "Learners update their profile"
  on public.learner_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Learners read their sync records" on public.learner_sync_records;
create policy "Learners read their sync records"
  on public.learner_sync_records for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Learners create their sync records" on public.learner_sync_records;
create policy "Learners create their sync records"
  on public.learner_sync_records for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Learners update their sync records" on public.learner_sync_records;
create policy "Learners update their sync records"
  on public.learner_sync_records for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Learners read their file metadata" on public.learner_files;
create policy "Learners read their file metadata"
  on public.learner_files for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Learners create their file metadata" on public.learner_files;
create policy "Learners create their file metadata"
  on public.learner_files for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "Learners update their file metadata" on public.learner_files;
create policy "Learners update their file metadata"
  on public.learner_files for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, update on public.learner_profiles to authenticated;
grant select, insert, update on public.learner_sync_records to authenticated;
grant select, insert, update on public.learner_files to authenticated;
revoke all on public.learner_profiles, public.learner_sync_records, public.learner_files from anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'learner-files',
  'learner-files',
  false,
  104857600,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Learners read own private files" on storage.objects;
create policy "Learners read own private files"
  on storage.objects for select to authenticated
  using (bucket_id = 'learner-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Learners upload own private files" on storage.objects;
create policy "Learners upload own private files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'learner-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Learners update own private files" on storage.objects;
create policy "Learners update own private files"
  on storage.objects for update to authenticated
  using (bucket_id = 'learner-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'learner-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Learners delete own private files" on storage.objects;
create policy "Learners delete own private files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'learner-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

revoke execute on function public.handle_new_rander_user() from public, anon, authenticated;
commit;
