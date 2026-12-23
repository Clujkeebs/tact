import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { Store } from "../store/types";
import { checkRateLimit } from "../ratelimit";
import { AUTHORITY, READ_IDS, READS, type ReadId } from "./catalogue";
import { closeSession, configured, invite, publicHead, runRead, unlink, verify } from "./provider";

const repo = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_][A-Za-z0-9_-]{0,99}$/);
const branch = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/);
// One grant per repository and branch. public_head is the grant itself, so it is
// always allowed. A grant saved before reads existed allows public_head only.
const allowed = (list: readonly string[]) => READ_IDS.filter(id => id === "public_head" || list.includes(id));
const reads = z.array(z.enum(READ_IDS)).max(READ_IDS.length).default(["public_head"]).transform(allowed);
export const Permission = z.strictObject({ repo, branch, consent: z.literal("public_head"), reads });
const Binding = Permission.extend({
  // A read withdrawn from the catalogue drops out of a saved grant. The grant stays readable, so its owner can still remove it.
  reads: z.array(z.string()).default([]).transform(allowed),
  account: z.string(), path: z.string(), id: z.string().uuid(), expires: z.number(),
});
const day = 86400;
const setup = "/dashboard/connections";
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
    const { repo, branch, expires, id, reads } = binding;
    const active = await ready(id);
    const state = expires <= Date.now() || (!active && expires - day * 1000 + 600000 <= Date.now())
      ? "expired" : active ? "authorized_locally" : "awaiting_verification";
    return { ...base, status: state, repo, branch, expires, reads };
  }
  /** Clears one consent here, then deletes its link session and connected account at the provider. */
  async function drop(b: { id: string; path: string; account: string }) {
    await save(key, false, 1);
    await save(key + ":" + b.id, false, 1);
    await save(key + ":last", false, 1);
    if (!configured()) return "local_only";
    await closeSession(b.path).catch(() => undefined);
    return unlink(b.account).then(() => "removed", () => "local_only");
  }
  return {
    status,
    async begin(input: unknown) {
      const { reads: ticked, ...scope } = Permission.parse(input);
      if (!configured() || await get() || !checkRateLimit(key + ":link", 3, 3600000).allowed) throw Error("blocked");
      const { account, url, path } = await invite(user);
      const id = randomUUID();
      // A grant for public_head alone is stored exactly as it was before reads existed.
      await save(key, { ...scope, ...(ticked.length > 1 ? { reads: ticked } : {}), id, account, path, expires: Date.now() + day * 1000 }, day);
      return { url, id };
    },
    async complete(uri: string, browser: string) {
      const b = await get();
      if (!configured() || !b || b.id !== browser || b.expires - day * 1000 + 600000 <= Date.now() || await ready(b.id)) throw Error("not pending");
      try {
        await verify(user, uri, b.account);
      } catch (error) {
        // A return the provider does not confirm leaves no open link session. The selection stays, so a confirmed return can still complete it.
        await closeSession(b.path).catch(() => undefined);
        throw error;
      }
      await closeSession(b.path);
      try {
        await publicHead(user, b.account, b.repo, b.branch);
      } catch (error) {
        // Confirmed, but the first read failed, for example because the grant shows a scope. Such a grant is not kept, here or at the provider.
        if ((await get())?.id === b.id) await drop(b).catch(() => undefined);
        throw error;
      }
      if ((await get())?.id !== b.id) throw Error("revoked");
      // The activation marker only applies to this particular consent.
      await save(key + ":" + b.id, true, day);
      await audit("confirmed");
    },
    async revoke() {
      const b = await get();
      return b ? drop(b) : "disconnected";
    },
    /** "read" takes one id from the catalogue. A client never supplies a path, a query, a ref or an account. */
    async call(action: "status" | "read_public_head" | "read", read?: string) {
      if (action === "status") return { version: 1, ...await status(), host_plugins: "metadata_only",
        action: "read_public_head", available: [...READ_IDS], setup };
      if ((action !== "read_public_head" && action !== "read") || !configured()) return { status: "disabled" };
      const id: ReadId | undefined = action === "read" ? READ_IDS.find(item => item === read) : "public_head";
      if (!id) return { status: "unknown_read", available: [...READ_IDS] };
      const b = await get();
      if (!b || !(await ready(b.id)) || b.expires <= Date.now()) return { status: "authorization_required" };
      if (!b.reads.includes(id)) return { status: "consent_required", read: id, setup };
      // Each read has its own hourly budget. public_head shares one budget across both actions.
      if (!checkRateLimit(key + (id === "public_head" ? ":head" : ":read:" + id), READS[id].perHour, 3600000).allowed) return { status: "limit" };
      try {
        const result = action === "read"
          ? { status: "observed", read: id, repo: b.repo, branch: b.branch, data: await runRead(user, b.account, b.repo, b.branch, id), authority: AUTHORITY }
          : { status: "observed", repo: b.repo, branch: b.branch, sha: await publicHead(user, b.account, b.repo, b.branch) };
        if ((await get())?.id !== b.id || b.expires <= Date.now()) return { status: "authorization_required" };
        await audit("read_" + id);
        return result;
      } catch {
        // Access removed while the read ran: no event is written for a grant that is gone.
        if ((await get())?.id !== b.id) return { status: "authorization_required" };
        await audit(id === "public_head" ? "read_failed" : "read_" + id + "_failed");
        return { status: "unverified" };
      }
    },
  };
}
