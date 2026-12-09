-- Tact — Studio projects
--
-- A project is one page document that a person (in Studio) and their agent (over
-- MCP or REST) edit together. Each save bumps `version`; writers send the
-- version they read and the update only applies if it still matches, so two
-- simultaneous edits retry instead of overwriting each other. `activity` keeps
-- the last 40 edits ({at, by, summary}) for the Studio feed.
--
-- Security model: server-only (RLS on, no policies); every query is scoped by
-- the signed-in user or the API key's owner; deleted with the account.

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  doc jsonb not null,
  template text check (char_length(template) <= 120),
  source_url text check (char_length(source_url) <= 2048),
  version integer not null default 1,
  updated_by text not null default 'user' check (updated_by in ('user', 'agent')),
  activity jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists projects_user_updated_idx
  on public.projects (user_id, updated_at desc);

alter table public.projects enable row level security;
-- No policies: server-only.

grant select, insert, update, delete on public.projects to service_role;

comment on table public.projects is
  'Studio page documents edited by a user and their agent. Optimistic concurrency on version. Service-role only.';
