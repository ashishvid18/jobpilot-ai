create table if not exists public.job_applications (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    provider text not null,
    external_id text not null,
    title text not null,
    company text,
    location text,
    apply_url text,
    source_url text,
    status text not null default 'saved',
    applied_at timestamptz,
    notes text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint job_applications_owner_listing_unique
        unique (user_id, provider, external_id)
);

alter table public.job_applications
    add column if not exists source_url text;

alter table public.job_applications
    add column if not exists applied_at timestamptz;

alter table public.job_applications
    add column if not exists notes text;

alter table public.job_applications
    add column if not exists created_at timestamptz not null default now();

alter table public.job_applications
    add column if not exists updated_at timestamptz not null default now();

alter table public.job_applications
    alter column status set default 'saved';

alter table public.job_applications
    drop constraint if exists job_applications_status_check;

alter table public.job_applications
    add constraint job_applications_status_check
        check (status in ('saved', 'applied', 'interview', 'offer', 'rejected', 'withdrawn'));

create index if not exists job_applications_user_created_at_idx
    on public.job_applications (user_id, created_at desc);

grant select, insert, update, delete on table public.job_applications to authenticated;
revoke all on table public.job_applications from anon;

alter table public.job_applications enable row level security;

drop policy if exists job_applications_select_own on public.job_applications;
create policy job_applications_select_own
    on public.job_applications
    for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists job_applications_insert_own on public.job_applications;
create policy job_applications_insert_own
    on public.job_applications
    for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists job_applications_update_own on public.job_applications;
create policy job_applications_update_own
    on public.job_applications
    for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

drop policy if exists job_applications_delete_own on public.job_applications;
create policy job_applications_delete_own
    on public.job_applications
    for delete
    to authenticated
    using ((select auth.uid()) = user_id);
