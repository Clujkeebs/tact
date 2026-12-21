-- Preparation only. No backfill and no change to unversioned skill writes.
-- Do not reset an already activated trigger on migration replay.
set local lock_timeout = '2s';

create or replace function public.guard_saved_skill_write()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  if tg_argv[0] = 'prepare' then
    if new.skill_revision is null and (tg_op = 'INSERT' or old.skill_revision is null) then
      return new;
    end if;
    raise exception 'Saved skill writer cutover pending' using errcode = '55000';
  end if;

  if tg_argv[0] is distinct from 'active' or new.skill_revision is null
     or (tg_op = 'UPDATE' and new.skill_revision is not distinct from old.skill_revision) then
    raise exception 'Reload saved skills with a compatible writer' using errcode = '40001';
  end if;
  return new;
end
$$;

do $$
begin
  if not exists (select from pg_catalog.pg_trigger
                 where tgrelid = 'public.cache'::regclass and tgname = 'saved_skill_write') then
    create trigger saved_skill_write
    before insert or update of output, tool, created_at, expires_at, skill_revision on public.cache
    for each row when (new.key like 'uskill:v1:%')
    execute function public.guard_saved_skill_write('prepare');
  end if;
end
$$;
