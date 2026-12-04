-- RDL Library database. Run once in Supabase: SQL Editor > New query > paste > Run.

create table if not exists public.leads (
  id          text primary key,
  name        text not null,
  title       text,
  company     text,
  snippet     text,
  source      text,
  papers      jsonb not null default '[]'::jsonb,  -- [{ "url": "...", "label": "..." }]
  verified    boolean not null default false,
  verified_by text,                                -- email of the person who verified
  verified_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.companies (
  id         text primary key,                     -- slug of the company name
  name       text not null,
  website    text,
  industry   text,
  location   text,
  notes      text,
  updated_at timestamptz not null default now()
);

create index if not exists leads_company_idx on public.leads (lower(company));

-- Only logged-in team members can read or change anything.
alter table public.leads enable row level security;
alter table public.companies enable row level security;

drop policy if exists "team can do everything" on public.leads;
create policy "team can do everything" on public.leads
  for all to authenticated using (true) with check (true);

drop policy if exists "team can do everything" on public.companies;
create policy "team can do everything" on public.companies
  for all to authenticated using (true) with check (true);

-- Live updates when a teammate changes something.
do $$ begin
  alter publication supabase_realtime add table public.leads, public.companies;
exception when duplicate_object then null; end $$;
