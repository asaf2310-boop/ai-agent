-- Freelance opportunity fields on jobs (additive, optional)

alter table job_agent.jobs
  add column if not exists budget text;

alter table job_agent.jobs
  add column if not exists contact_url text;

alter table job_agent.jobs
  add column if not exists is_remote boolean not null default false;

create index if not exists jobs_is_remote_idx on job_agent.jobs (is_remote)
  where is_remote = true;
