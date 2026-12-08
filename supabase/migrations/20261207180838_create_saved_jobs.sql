create table if not exists public.saved_jobs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    provider text not null,
    external_id text not null,
    title text not null,
    company text,
    location text,
    description text,
    apply_url text,
    source_url text,
    employment_type text,
    category text,
    posted_at timestamptz,
    created_at timestamptz not null default now(),
    constraint saved_jobs_owner_listing_unique
        unique (user_id, provider, external_id)
);

alter table public.saved_jobs
    add column if not exists created_at timestamptz not null default now();

create index if not exists saved_jobs_user_created_at_idx
    on public.saved_jobs (user_id, created_at desc);

grant select, insert, delete on table public.saved_jobs to authenticated;
revoke all on table public.saved_jobs from anon;

alter table public.saved_jobs enable row level security;

drop policy if exists saved_jobs_select_own on public.saved_jobs;
create policy saved_jobs_select_own
    on public.saved_jobs
    for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists saved_jobs_insert_own on public.saved_jobs;
create policy saved_jobs_insert_own
    on public.saved_jobs
    for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists saved_jobs_delete_own on public.saved_jobs;
create policy saved_jobs_delete_own
    on public.saved_jobs
    for delete
    to authenticated
    using ((select auth.uid()) = user_id);
