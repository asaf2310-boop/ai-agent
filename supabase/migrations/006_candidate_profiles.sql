-- Structured career profile (single-user friendly layer above resumes)

create table if not exists job_agent.candidate_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_id uuid references job_agent.resumes (id) on delete set null,
  profile_version text not null default '1',
  target_roles jsonb not null default '[]'::jsonb,
  role_families jsonb not null default '{}'::jsonb,
  primary_experience jsonb not null default '[]'::jsonb,
  secondary_experience jsonb not null default '[]'::jsonb,
  skills jsonb not null default '[]'::jsonb,
  industries jsonb not null default '{}'::jsonb,
  management_profile jsonb not null default '{}'::jsonb,
  transferable_rules jsonb not null default '[]'::jsonb,
  excluded_roles jsonb not null default '{}'::jsonb,
  preferences jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);

create index if not exists candidate_profiles_resume_id_idx
  on job_agent.candidate_profiles (resume_id);

alter table job_agent.candidate_profiles enable row level security;

drop policy if exists "candidate_profiles_select_own" on job_agent.candidate_profiles;
drop policy if exists "candidate_profiles_write_own" on job_agent.candidate_profiles;

create policy "candidate_profiles_select_own"
  on job_agent.candidate_profiles for select to authenticated
  using (auth.uid() = user_id);

create policy "candidate_profiles_write_own"
  on job_agent.candidate_profiles for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on job_agent.candidate_profiles to authenticated;
grant all on job_agent.candidate_profiles to service_role;
