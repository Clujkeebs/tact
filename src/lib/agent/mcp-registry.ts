import { z } from "zod";
import { ApiError } from "../errors";
import type { Store } from "../store/types";
import { cleanText, cutText } from "./memory";

/**
 * MCP research: find servers for a capability in the official MCP Registry
 * (registry.modelcontextprotocol.io) and check each entry before recommending it.
 *
 * The registry is the source of truth: Tact never invents a server. Every
 * result carries the facts an agent needs to judge it (active status, a source
 * repository, a remote endpoint or package, how recently it changed) and a link
 * back to the registry query that produced it.
 */

export const REGISTRY_BASE = "https://registry.modelcontextprotocol.io";
const PAGE_SIZE = 100;
const MAX_PAGES = 3;
const CACHE_SECONDS = 60 * 30;
const STALE_DAYS = 365;

export const FindMcpServersInput = z.object({
  query: z.string().trim().min(2).max(80).describe("The capability you need, e.g. 'postgres', 'figma', 'stripe', 'email'"),
  limit: z.number().int().min(1).max(50).default(15),
  remote_only: z.boolean().default(false).describe("Only servers with a hosted remote endpoint (no local install)"),
});
export type FindMcpServersInput = z.input<typeof FindMcpServersInput>;

interface RegistryServer {
  name?: string;
  title?: string;
  description?: string;
  version?: string;
  websiteUrl?: string;
  repository?: { url?: string; source?: string };
  remotes?: { type?: string; url?: string }[];
  packages?: { registryType?: string; identifier?: string; version?: string }[];
}

interface RegistryEntry {
  server?: RegistryServer;
  _meta?: Record<string, { status?: string; updatedAt?: string; publishedAt?: string; isLatest?: boolean } | undefined>;
}

export interface McpServerResult {
  name: string;
  title: string | null;
  description: string;
  version: string | null;
  repository: string | null;
  website: string | null;
  remotes: { type: string; url: string }[];
  packages: { registry: string; identifier: string }[];
  updated_at: string | null;
  checks: {
    listed_in_official_registry: true;
    active: boolean;
    has_source_repository: boolean;
    has_remote_endpoint: boolean;
    has_installable_package: boolean;
    updated_within_a_year: boolean;
  };
  trust: "high" | "medium" | "low";
  source: string;
}

function officialMeta(entry: RegistryEntry) {
  return entry._meta?.["io.modelcontextprotocol.registry/official"];
}

function httpsUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function toResult(entry: RegistryEntry, now: Date = new Date()): McpServerResult | null {
  const server = entry.server;
  if (!server?.name) return null;
  const meta = officialMeta(entry);
  const remotes = (server.remotes ?? [])
    .map((remote) => ({ type: remote.type ?? "unknown", url: httpsUrl(remote.url) }))
    .filter((remote): remote is { type: string; url: string } => remote.url !== null);
  const packages = (server.packages ?? [])
    .filter((pkg) => pkg.identifier)
    .map((pkg) => ({ registry: pkg.registryType ?? "unknown", identifier: pkg.identifier as string }));
  const repository = httpsUrl(server.repository?.url);
  const updatedAt = meta?.updatedAt ?? meta?.publishedAt ?? null;
  const updatedMs = updatedAt ? Date.parse(updatedAt) : Number.NaN;
  const fresh = Number.isFinite(updatedMs) && now.getTime() - updatedMs < STALE_DAYS * 86_400_000;
  const active = (meta?.status ?? "active") === "active";
  const checks = {
    listed_in_official_registry: true as const,
    active,
    has_source_repository: repository !== null,
    has_remote_endpoint: remotes.length > 0,
    has_installable_package: packages.length > 0,
    updated_within_a_year: fresh,
  };
  const reachable = checks.has_remote_endpoint || checks.has_installable_package;
  const trust: McpServerResult["trust"] = !active || !reachable ? "low" : checks.has_source_repository && fresh ? "high" : "medium";
  return {
    name: server.name,
    title: server.title ?? null,
    // Someone else's text: control and direction characters go, and the cut never lands inside a character.
    description: typeof server.description === "string" ? cutText(cleanText(server.description), 300) : "",
    version: server.version ?? null,
    repository,
    website: httpsUrl(server.websiteUrl),
    remotes,
    packages,
    updated_at: updatedAt,
    checks,
    trust,
    source: `${REGISTRY_BASE}/v0/servers?search=${encodeURIComponent(server.name)}&version=latest`,
  };
}

const TRUST_ORDER = { high: 0, medium: 1, low: 2 } as const;

function relevance(result: McpServerResult, terms: string[]): number {
  const name = result.name.toLowerCase();
  const text = `${result.title ?? ""} ${result.description}`.toLowerCase();
  let score = 0;
  for (const term of terms) {
    if (name.includes(term)) score += 3;
    if (text.includes(term)) score += 1;
  }
  return score;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

async function fetchRegistry(query: string, fetchImpl: FetchLike): Promise<RegistryEntry[]> {
  const entries: RegistryEntry[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = new URL("/v0/servers", REGISTRY_BASE);
    url.searchParams.set("search", query);
    url.searchParams.set("version", "latest");
    url.searchParams.set("limit", String(PAGE_SIZE));
    if (cursor) url.searchParams.set("cursor", cursor);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let response: Response;
    try {
      response = await fetchImpl(url.toString(), {
        signal: controller.signal,
        headers: { accept: "application/json", "user-agent": "TactMCP/1.0 (+https://www.tactmcp.com)" },
      });
    } catch {
      throw new ApiError(502, "upstream_unavailable", "The MCP Registry did not answer. Retry in a minute.", undefined, true);
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      throw new ApiError(502, "upstream_unavailable", `The MCP Registry answered ${response.status}. Retry in a minute.`, undefined, true);
    }
    const body = (await response.json()) as { servers?: RegistryEntry[]; metadata?: { nextCursor?: string } };
    entries.push(...(body.servers ?? []));
    cursor = body.metadata?.nextCursor;
    if (!cursor || (body.servers ?? []).length < PAGE_SIZE) break;
  }
  return entries;
}

export async function findMcpServers(
  rawInput: FindMcpServersInput,
  options: { store?: Store; fetchImpl?: FetchLike; now?: Date } = {},
) {
  const input = FindMcpServersInput.parse(rawInput);
  const query = input.query.toLowerCase();
  const cacheKey = `mcp-registry:v1:${query}`;
  let entries: RegistryEntry[] | null = null;
  let cached = false;
  if (options.store) {
    const hit = await options.store.cacheGet(cacheKey).catch(() => null);
    if (hit && Array.isArray(hit.output)) {
      entries = hit.output as RegistryEntry[];
      cached = true;
    }
  }
  if (!entries) {
    entries = await fetchRegistry(input.query, options.fetchImpl ?? fetch);
    await options.store?.cacheSet({ key: cacheKey, tool: "find_mcp_servers", output: entries, ttlSeconds: CACHE_SECONDS }).catch(() => undefined);
  }

  const byName = new Map<string, McpServerResult>();
  for (const entry of entries) {
    const result = toResult(entry, options.now);
    if (!result) continue;
    if (input.remote_only && !result.checks.has_remote_endpoint) continue;
    byName.set(result.name, result);
  }
  const terms = query.split(/[^a-z0-9]+/).filter((term) => term.length > 1);
  const ranked = [...byName.values()].sort(
    (a, b) => TRUST_ORDER[a.trust] - TRUST_ORDER[b.trust] || relevance(b, terms) - relevance(a, terms) || a.name.localeCompare(b.name),
  );
  return {
    query: input.query,
    total_found: ranked.length,
    servers: ranked.slice(0, input.limit),
    cached,
    source: `${REGISTRY_BASE}/v0/servers?search=${encodeURIComponent(input.query)}&version=latest`,
    how_to_use:
      "Recommend high-trust servers first. Tell the user the server name, what it adds, and how to connect it (remote URL or package). Never install or connect a server without the user's go-ahead.",
  };
}
