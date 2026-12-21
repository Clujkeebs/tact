import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { Store } from "../store/types";
import { checkRateLimit } from "../ratelimit";
import { closeSession, configured, invite, publicHead, unlink, verify } from "./provider";

const repo = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_][A-Za-z0-9_-]{0,99}$/);
const branch = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/);
export const Permission = z.strictObject({ repo, branch, consent: z.literal("public_head") });
const Binding = Permission.extend({
  account: z.string(), path: z.string(), id: z.string().uuid(), expires: z.number(),
});
const day = 86400;
export function broker(store: Store, userId: string, origin: string) {
  const user = "tact_" + createHash("sha256").update(JSON.stringify([origin, userId])).digest("hex");
  const key = "portable:v1:" + user;
  const save = (key: string, output: unknown, ttlSeconds: number) => store.cacheSet({ key, output, ttlSeconds, tool: "portable" });
  const get = async () => Binding.nullish().parse((await store.cacheGet(key))?.output || null);
  const ready = async (id: string) => (await store.cacheGet(key + ":" + id))?.output === true;
  const audit = (event: string) => save(key + ":last", { event, at: new Date().toISOString() }, day);
  async function status() {
    const binding = await get();
    const base = { configured: configured(), saved: !!binding, last: z.object({ event: z.string(), at: z.string() }).nullish().parse((await store.cacheGet(key + ":last"))?.output || null) };
    if (!base.configured) return { ...base, status: "disabled" };
    if (!binding) return { ...base, status: "disconnected" };
    const { repo, branch, expires, id } = binding;
    const active = await ready(id);
    const state = expires <= Date.now() || (!active && expires - day * 1000 + 600000 <= Date.now())
      ? "expired" : active ? "authorized_locally" : "awaiting_verification";
    return { ...base, status: state, repo, branch, expires };
  }
  return {
    status,
    async begin(input: unknown) {
      const scope = Permission.parse(input);
      if (!configured() || await get() || !checkRateLimit(key + ":link", 3, 3600000).allowed) throw Error("blocked");
      const { account, url, path } = await invite(user);
      const id = randomUUID();
      await save(key, { ...scope, id, account, path, expires: Date.now() + day * 1000 }, day);
      return { url, id };
    },
    async complete(uri: string, browser: string) {
      const b = await get();
      if (!configured() || !b || b.id !== browser || b.expires - day * 1000 + 600000 <= Date.now() || await ready(b.id)) throw Error("not pending");
      await verify(user, uri, b.account);
      await closeSession(b.path);
      await publicHead(user, b.account, b.repo, b.branch);
      if ((await get())?.id !== b.id) throw Error("revoked");
      // The activation marker only applies to this particular consent.
      await save(key + ":" + b.id, true, day);
      await audit("confirmed");
    },
    async revoke() {
      const b = await get();
      if (!b) return "disconnected";
      await save(key, false, 1);
      await save(key + ":" + b.id, false, 1);
      await save(key + ":last", false, 1);
      if (!configured()) return "local_only";
      await closeSession(b.path).catch(() => undefined);
      return unlink(b.account).then(() => "removed", () => "local_only");
    },
    async call(action: "status" | "read_public_head") {
      if (action === "status") return { version: 1, ...await status(), host_plugins: "metadata_only",
        action: "read_public_head", setup: "/dashboard/connections" };
      if (action !== "read_public_head" || !configured()) return { status: "disabled" };
      const b = await get();
      if (!b || !(await ready(b.id)) || b.expires <= Date.now()) return { status: "authorization_required" };
      if (!checkRateLimit(key + ":head", 12, 3600000).allowed) return { status: "limit" };
      try {
        const sha = await publicHead(user, b.account, b.repo, b.branch);
        if ((await get())?.id !== b.id || b.expires <= Date.now()) return { status: "authorization_required" };
        await audit("read_public_head");
        return { status: "observed", repo: b.repo, branch: b.branch, sha };
      } catch {
        await audit("read_failed");
        return { status: "unverified" };
      }
    },
  };
}
