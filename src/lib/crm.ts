import { z } from "zod";
import type { SqlExecutor } from "./store/postgres";
import { isAdmin } from "./leads";
import { GUEST_LIKE } from "./auth/guest";

export const stages = ["New", "Contacted", "Qualified", "Won", "Lost"] as const;
const email = z.string().trim().toLowerCase().email().max(254);
const edit = z
  .object({
    action: z.literal("save"),
    email,
    revision: z.number().int().min(0).max(2147483646),
    create: z.boolean(),
    label: z.string().trim().max(80),
    stage: z.enum(stages),
    note: z.string().trim().max(1000),
    task: z.string().trim().max(160),
    due: z.union([z.string().date(), z.literal("")]),
  })
  .strict();
export const requestSchema = z.discriminatedUnion("action", [
  edit,
  z
    .object({
      action: z.literal("list"),
      q: z.string().trim().max(100),
      stage: z.enum([...stages, "All", "Due"]),
      sort: z.enum(["Recent", "Follow-up", "Email"]),
      page: z.number().int().min(0).max(100000),
    })
    .strict(),
  z.object({ action: z.literal("history"), email, before: z.number().int().positive().max(2147483647) }).strict(),
]);
export type CrmRequest = z.infer<typeof requestSchema>;
export type Contact = Omit<z.infer<typeof edit>, "action" | "create" | "note"> & {
  registered: boolean;
  started: boolean;
  plan: string | null;
  status: string | null;
  source: string | null;
  leads: number;
};
export type Activity = Pick<z.infer<typeof edit>, "note" | "revision" | "stage" | "task" | "due" | "label"> & {
  recorded: string;
};
export type Results = { rows: Contact[]; total: number; counts: Record<string, number> };

export async function crm(sql: SqlExecutor, actor: { id: string; email: string }, raw: unknown) {
  if (!isAdmin(actor.email)) throw Error("Forbidden");
  const data = requestSchema.parse(raw);
  if (data.action === "save") {
    if (!!data.task !== !!data.due || (data.create && data.revision !== 0)) throw Error("Invalid edit");
    // Lock existing sources before appending so concurrent account erasure wins.
    const result = await sql.query(
      `with account as materialized (
      select id,deleted_at from users where email=$1 for update
    ), inbox as materialized (
      select id from leads where email=$1 for update
    ), sources as materialized (
      select (select count(*) from account)+(select count(*) from inbox) as n
    )
    insert into crm_activity(email,revision,actor,stage,label,task,due,note)
    select $1,$2::int+1,$3,$4,$5,$6,nullif($7,'')::date,$8 from sources
    where not exists(select 1 from account where deleted_at is not null) and (case when $2::int>0 then exists(select 1 from crm_activity where email=$1 and revision=$2)
      when $9::boolean then n=0 else n>0 end)
    on conflict do nothing returning revision`,
      [data.email, data.revision, actor.id, data.stage, data.label, data.task, data.due, data.note, data.create],
    );
    return { saved: result.rows.length === 1 };
  }
  if (data.action === "history")
    return {
      events: (
        await sql.query(
          `select revision,stage,label,note,task,due::text,recorded
    from crm_activity where email=$1 and revision<$2 order by revision desc limit 20`,
          [data.email, data.before],
        )
      ).rows,
    };
  const order = { "Follow-up": "due asc nulls last", Email: "email", Recent: "recent desc" }[data.sort];
  const result = await sql.query<Results>(
    `with latest as (
    select distinct on(email) * from crm_activity order by email,revision desc
  ), inbox as (
    select email,count(*)::int leads,max(created_at) received,
      (array_agg(name order by seq desc) filter(where name is not null))[1] person,
      (array_agg(coalesce(nullif(split_part(source,'?',1),''),kind) order by seq desc))[1] origin
    from leads group by email
  ), people as (
    select email,id,created_at,acquisition from users where deleted_at is null and email not like '${GUEST_LIKE}'
  ), contacts as (
    select email,coalesce(label,person,'') label,coalesce(stage,'New') stage,coalesce(revision,0) revision,
      coalesce(task,'') task,due,coalesce(leads,0) leads,id,coalesce(acquisition->>'source',origin,
      case when id is null then 'Manual' end) source,greatest(recorded,received,created_at) recent
    from people full join inbox using(email) full join latest using(email)
  ), matched as (
    select *,due <= (now() at time zone 'UTC')::date as urgent from contacts
    where strpos(lower(email||' '||label||' '||coalesce(source,'')),lower($1))>0
  ), filtered as (
    select * from matched where $2='All' or stage=$2 or ($2='Due' and urgent)
  ), page as (
    select * from filtered order by ${order},email desc limit 20 offset $3
  )
  select (select count(*)::int from filtered) total,
    (select jsonb_object_agg(stage,n) from (select stage,count(*) n from matched group by stage
      union all select 'All',count(*) from matched union all select 'Due',count(*) from matched where urgent) c) counts,
    coalesce((select jsonb_agg(to_jsonb(x) - 'id' - 'recent' - 'urgent' order by ${order},email desc) from (
      select p.*, p.id is not null registered,s.plan,s.status,
      exists(select 1 from usage_logs where user_id=p.id and tool='start' and completed_at is not null) started
      from page p left join subscriptions s on s.user_id=p.id
    ) x),'[]') as rows`,
    [data.q, data.stage, data.page * 20],
  );
  return result.rows[0];
}
