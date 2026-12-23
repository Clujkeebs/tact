"use client";
import { useEffect, useState } from "react";
import { stages, type Activity, type Contact, type CrmRequest, type Results } from "@/lib/crm";

const field =
  "block mt-1 w-full min-w-0 rounded-control border border-line bg-background px-3 py-2 text-base text-ink min-h-11";
const button =
  "min-h-11 rounded-control border border-line px-4 py-2 text-sm hover:border-ink disabled:opacity-50";
const primary = button + " bg-ink text-background";
async function send<T>(data: CrmRequest): Promise<T> {
  const response = await fetch("/api/admin/crm", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok)
    throw Error(
      response.status === 409
        ? "Contact already exists or changed. Close and reopen the latest version."
        : response.status === 400
          ? "Check the email, task and date."
          : response.status === 503
            ? "Storage unavailable. Check the latest version before retrying."
            : "Check your admin session.",
    );
  return response.json();
}

export default function Workspace() {
  const [query, set] = useState<Extract<CrmRequest, { action: "list" }>>({
    action: "list",
    q: "",
    page: 0,
    stage: "All",
    sort: "Recent",
  });
  const [data, show] = useState<Results>();
  const [problem, error] = useState("");
  const [selected, select] = useState<Contact | "new">();
  const [notice, notify] = useState("");
  useEffect(() => {
    let current = true;
    send<Results>(query)
      .then((r) => {
        if (current) show(r);
      })
      .catch((e) => {
        if (current) error(e.message);
      });
    return () => {
      current = false;
    };
  }, [query]);
  function filter(changes: Partial<typeof query>) {
    error("");
    show(undefined);
    notify("");
    set({ ...query, page: 0, ...changes });
  }
  if (selected)
    return (
      <Editor
        row={selected === "new" ? null : selected}
        close={(saved) => {
          select(undefined);
          filter(saved ? { stage: "All", q: "", sort: "Recent" } : { page: query.page });
          if (saved) notify("Contact saved. Activity recorded.");
        }}
      />
    );
  return (
    <section className="mt-6">
      <form method="post"
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          filter({ q: String(new FormData(e.currentTarget).get("search")).trim() });
        }}
      >
        <label className="min-w-0 flex-1 basis-60 text-sm">
          Find a contact
          <input
            autoComplete="off"
            type="search"
            className={field}
            name="search"
            defaultValue={query.q}
            placeholder="Name, email or source"
            maxLength={100}
          />
        </label>
        <button className={button}>Search</button>
        <label className="text-sm">
          Sort
          <select
            value={query.sort}
            className={field}
            onChange={(e) => filter({ sort: e.target.value as typeof query.sort })}
          >
            {["Recent", "Follow-up", "Email"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button type="button" className={primary} onClick={() => select("new")}>
          + Add contact
        </button>
      </form>
      <div role="group" aria-label="Filter by stage" className="my-5 grid grid-cols-3 gap-2 md:grid-cols-7">
        {(["All", ...stages, "Due"] as const).map((s) => (
          <button
            key={s}
            onClick={() => filter({ stage: s })}
            aria-pressed={query.stage === s}
            className={
              "rounded-control border p-3 text-left text-sm " +
              (s === query.stage ? "border-ink bg-elevated" : "border-line/60")
            }
          >
            {s}
            <strong className="block text-xl tabular-nums">{data ? (data.counts[s] ?? 0) : "—"}</strong>
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">
        Counts follow your search. Due includes overdue tasks and today (UTC). New includes unworked accounts. Won
        is an operator decision.
      </p>
      <div role="status" className="py-3">
        {notice}{" "}
        {problem ||
          (!data
            ? "Loading contacts…"
            : data.total === 0
              ? "No matching contacts."
              : data.total + (data.total === 1 ? " contact" : " contacts") + " · Page " + (query.page + 1))}
      </div>
      {problem && (
        <button className={button} onClick={() => filter({})}>
          Reload
        </button>
      )}
      {data?.rows.map((r) => (
        <button
          key={r.email}
          onClick={() => select(r)}
          className="grid w-full gap-2 border-t border-line/60 px-2 py-4 text-left text-sm hover:bg-elevated md:grid-cols-[minmax(0,2fr)_1fr_1.2fr_minmax(0,1fr)] md:items-center"
        >
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <strong>{r.label || r.email}</strong>
            {r.label && <span className="block">{r.email}</span>}
            <span className="block text-muted">
              {r.source || "Source unknown"} · {r.leads} {r.leads === 1 ? "lead" : "leads"}
            </span>
          </span>
          <span>
            {r.registered ? "Registered" : "No account"}
            <span className="block text-muted">
              {r.registered ? (r.started ? "Start recorded" : "No start on file") : ""}
            </span>
          </span>
          <span>{r.status ? r.plan + " · " + r.status : r.registered ? "No subscription on file" : "—"}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <strong>{r.stage} →</strong>
            {r.due && (
              <span className="block">
                {r.due} · {r.task}
              </span>
            )}
          </span>
        </button>
      ))}
      <div className="mt-4 flex gap-3">
        {query.page > 0 && (
          <button className={button} onClick={() => filter({ page: query.page - 1 })}>
            Previous
          </button>
        )}
        {data && data.total > (query.page + 1) * 20 && (
          <button className={button} onClick={() => filter({ page: query.page + 1 })}>
            Next
          </button>
        )}
      </div>
    </section>
  );
}

function Editor({ row, close }: { row: Contact | null; close: (saved: boolean) => void }) {
  const [events, set] = useState<Activity[]>([]);
  const [busy, wait] = useState(false);
  const [issue, error] = useState("");
  const [task, change] = useState(row?.task || "");
  const [due, date] = useState(row?.due || "");
  const [before, more] = useState(2147483647);
  useEffect(() => {
    if (!row) return;
    let current = true;
    send<{ events: Activity[] }>({ action: "history", email: row.email, before })
      .then((r) => {
        if (current) set((old) => [...old, ...r.events]);
      })
      .catch(() => {
        if (current) error("Could not load activity. Reopen this contact.");
      });
    return () => {
      current = false;
    };
  }, [row, before]);
  return (
    <section className="mt-6">
      <button disabled={busy} className={button} onClick={() => close(false)}>
        ← All contacts
      </button>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <form method="post"
          className="min-w-0 space-y-4 rounded-control border border-line p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            wait(true);
            error("");
            try {
              await send({
                action: "save",
                create: !row,
                revision: row?.revision ?? 0,
                email: String(f.get("email")),
                stage: f.get("stage") as Contact["stage"],
                label: String(f.get("label")),
                note: String(f.get("note")),
                task,
                due,
              });
              close(true);
            } catch (e) {
              error((e as Error).message);
              wait(false);
            }
          }}
        >
          <h2 className="font-heading text-2xl">{row ? "Edit contact" : "Add contact"}</h2>
          <label className="block">
            Email
            <input
              className={field}
              type="email"
              name="email"
              maxLength={254}
              required
              defaultValue={row?.email}
              readOnly={!!row}
            />
          </label>
          <label className="block">
            Name or company
            <input className={field} name="label" maxLength={80} defaultValue={row?.label} />
          </label>
          <label className="block">
            Sales stage
            <select name="stage" className={field} defaultValue={row?.stage}>
              {stages.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="block">
            Follow-up task
            <input
              className={field}
              value={task}
              required={!!due}
              maxLength={160}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <label className="block">
            Due date (UTC)
            <input
              type="date"
              className={field}
              value={due}
              required={!!task}
              onChange={(e) => date(e.target.value)}
            />
          </label>
          {row?.task && (
            <button
              type="button"
              className={button}
              onClick={() => {
                change("");
                date("");
              }}
            >
              Clear follow-up
            </button>
          )}
          <label className="block">
            Admin note
            <textarea
              className={field}
              rows={3}
              name="note"
              placeholder="No secrets or sensitive details"
              maxLength={1000}
            />
          </label>
          {issue && <p role="alert">{issue}</p>}
          <button className={primary} disabled={busy}>
            {busy ? "Saving…" : "Save contact"}
          </button>
        </form>
        <aside className="min-w-0">
          <h2 className="font-heading text-2xl">Activity</h2>
          <p className="my-3 text-sm text-muted">
            Private to Tact admins. Saving records a revision. No emails or reminders are sent.
          </p>
          {!row?.revision && <p>No edits yet.</p>}
          {events.map((a) => (
            <article className="break-words border-t border-line py-4" key={a.revision}>
              <p className="text-sm text-muted">
                #{a.revision} · {new Date(a.recorded).toISOString().slice(0, 16).replace("T", " ")} UTC
              </p>
              <strong>
                {a.stage} · {a.label}
              </strong>
              <p>{a.due ? a.due + " · " + a.task : "No open follow-up"}</p>
              <p className="mt-2 whitespace-pre-wrap">{a.note}</p>
            </article>
          ))}
          {events.length > 0 && events[events.length - 1].revision > 1 && (
            <button className={button} onClick={() => more(events[events.length - 1].revision)}>
              Older activity
            </button>
          )}
        </aside>
      </div>
    </section>
  );
}
