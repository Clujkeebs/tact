-- Operator cutover only after draining all legacy writers. PostgreSQL 14+.
-- Outside automatic migrations. Run in one transaction, retain on app rollback.
begin;
set local lock_timeout = '2s';
create or replace trigger saved_skill_write
before insert or update of output, tool, created_at, expires_at, skill_revision on public.cache
for each row when (new.key like 'uskill:v1:%')
execute function public.guard_saved_skill_write('active');
commit;
