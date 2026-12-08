alter table public.saved_jobs
    add column if not exists created_at timestamptz not null default now();

create index if not exists saved_jobs_user_created_at_idx
    on public.saved_jobs (user_id, created_at desc);
