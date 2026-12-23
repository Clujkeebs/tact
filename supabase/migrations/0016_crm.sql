set local lock_timeout = '5s';
-- Append one immutable snapshot per edit. Version uniqueness is the write fence.
create table if not exists public.crm_activity (
  email text not null check (email = lower(trim(email)) and length(email) between 3 and 254),
  revision integer not null check (revision > 0),
  actor uuid references public.users(id) on delete set null,
  stage text not null check(stage in ('New','Contacted','Qualified','Won','Lost')),
  label varchar(80) not null,
  task varchar(160) not null,
  due date,
  note varchar(1000) not null,
  recorded timestamptz not null default now(),
  primary key(email,revision),
  check ((task = '') = (due is null))
);
alter table public.crm_activity enable row level security;

-- Also covers old app versions that tombstone an account without knowing about CRM.
create or replace function public.erase_crm_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.crm_activity where email = lower(trim(old.email));
  update public.crm_activity set actor = null where actor = old.id;
  return null;
end;
$$;
revoke all on function public.erase_crm_history() from public;
create or replace trigger crm_on_delete after update of deleted_at on public.users
for each row when (old.deleted_at is null and new.deleted_at is not null)
execute function public.erase_crm_history();
