-- Tact — saved prompts
--
-- An account's own agent briefs. The dashboard writes them; the MCP server lists
-- them to that account's agent as prompts named `my_<name>`, next to the public
-- workflow library.
--
-- Security model:
--   * server-only like every other table: RLS enabled with no policies, and the
--     application scopes every query by the signed-in user's id;
--   * at most 50 per account and 8,000 characters per body, enforced by the
--     application and backed by the length check here;
--   * deleted with the account (explicitly on deletion, and by cascade if a
--     user row is ever removed outright).

create table if not exists public.saved_prompts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null check (name ~ '^[a-z0-9][a-z0-9_-]{1,47}$'),
  title text not null check (char_length(title) between 2 and 80),
  body text not null check (char_length(body) between 20 and 8000),
  base text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists saved_prompts_user_idx
  on public.saved_prompts (user_id, updated_at desc);

drop trigger if exists saved_prompts_touch_updated_at on public.saved_prompts;
create trigger saved_prompts_touch_updated_at
  before update on public.saved_prompts
  for each row execute function public.touch_updated_at();

alter table public.saved_prompts enable row level security;
-- No policies: server-only.

grant select, insert, update, delete on public.saved_prompts to service_role;

comment on table public.saved_prompts is
  'Per-account agent briefs served as MCP prompts (my_<name>). Service-role only; deleted with the account.';
