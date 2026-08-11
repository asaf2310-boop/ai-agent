-- Recruiter AI rerank fields on job_matches (additive)

alter table job_agent.job_matches
  add column if not exists recruiter_score numeric(5, 2);

alter table job_agent.job_matches
  add column if not exists recruiter_reason text;

alter table job_agent.job_matches
  add column if not exists final_score numeric(5, 4);

alter table job_agent.job_matches
  add column if not exists recruiter_cache_key text;

create index if not exists job_matches_final_score_idx
  on job_agent.job_matches (final_score desc nulls last);
