import { createHash, createHmac, randomBytes } from "node:crypto";
import { safeEqual } from "../keys";
import type { Store } from "../store/types";

/**
 * OAuth 2.1 for the MCP endpoint (authorization code + PKCE, public clients).
 *
 * Why it exists: directories and clients such as ChatGPT and Claude connect to
 * remote MCP servers with OAuth and do not accept a pasted API key. API keys
 * keep working unchanged; this is a second way in.
 *
 * Shape:
 * - Clients register themselves (RFC 7591). Registration is stateless: the
 *   client_id is the signed registration, so there is no table to fill up.
 * - The user signs in to Tact and approves on /oauth/authorize. The code is
 *   single-use, lives two minutes, and is bound to the client, redirect URI
 *   and PKCE challenge.
 * - Access tokens are signed, last an hour and name a grant. Every request
 *   checks the grant still exists, so removing a grant revokes access at once.
 * - Refresh tokens are random, stored hashed, single-use and rotated.
 *
 * State lives in the store's key/value cache; nothing here needs a migration.
 */

export const ACCESS_TTL_SECONDS = 60 * 60;
export const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 60;
const CODE_TTL_SECONDS = 120;
const CLIENT_PREFIX = "tco_";
export const ACCESS_PREFIX = "tca_";
const REFRESH_PREFIX = "tcr_";
const CODE_PREFIX = "tcc_";
export const SCOPE = "mcp";

export class OAuthError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
const mac = (data: string, secret: string) => createHmac("sha256", `oauth:${secret}`).update(data).digest("base64url");
const sha = (value: string) => createHash("sha256").update(value).digest("base64url");

function seal(prefix: string, payload: unknown, secret: string): string {
  const body = b64(payload);
  return `${prefix}${body}.${mac(`${prefix}${body}`, secret)}`;
}

function open<T>(prefix: string, token: string, secret: string): T | null {
  if (!token.startsWith(prefix)) return null;
  const [body, signature] = token.slice(prefix.length).split(".");
  if (!body || !signature || !safeEqual(signature, mac(`${prefix}${body}`, secret))) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- clients

export interface OAuthClient {
  name: string;
  redirect_uris: string[];
  iat: number;
}

const BLOCKED_SCHEMES = new Set(["javascript:", "data:", "file:", "vbscript:", "blob:", "about:"]);

/** A redirect URI is https, loopback http, or an app's own scheme. Never a fragment, never a script scheme. */
export function validRedirectUri(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 600) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.hash || BLOCKED_SCHEMES.has(url.protocol)) return false;
  if (url.protocol === "https:") return true;
  if (url.protocol === "http:") return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return /^[a-z][a-z0-9+.-]*:$/.test(url.protocol);
}

/** An http address on this computer as the parts that must match. The port is left out; null for anything else. */
function loopbackParts(raw: string): string | null {
  if (!validRedirectUri(raw)) return null;
  const url = new URL(raw);
  return url.protocol === "http:" && !url.username && !url.password ? `${url.hostname}${url.pathname}${url.search}` : null;
}

/**
 * True when an app registered this return address. It must be the same string, except for the port of an address on
 * the person's own computer: an app takes whichever port is free when it signs in (RFC 8252, section 7.3).
 */
function registeredRedirect(registered: string[], uri: string): boolean {
  if (registered.includes(uri)) return true;
  const local = loopbackParts(uri);
  return local !== null && registered.some((known) => loopbackParts(known) === local);
}

export function registerClient(body: unknown, secret: string, now = Date.now()) {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const uris = Array.isArray(input.redirect_uris) ? input.redirect_uris : [];
  if (uris.length === 0 || uris.length > 8 || !uris.every(validRedirectUri)) {
    throw new OAuthError("invalid_redirect_uri", "redirect_uris must be 1 to 8 https, loopback or app-scheme URLs without a fragment.");
  }
  const method = input.token_endpoint_auth_method ?? "none";
  if (typeof method !== "string" || !CLIENT_AUTH_METHODS.includes(method)) {
    throw new OAuthError("invalid_client_metadata", `token_endpoint_auth_method must be one of: ${CLIENT_AUTH_METHODS.join(", ")}.`);
  }
  const name = typeof input.client_name === "string" && input.client_name.trim() ? input.client_name.trim().slice(0, 80) : "An MCP client";
  const client: OAuthClient = { name, redirect_uris: uris as string[], iat: Math.floor(now / 1000) };
  const clientId = seal(CLIENT_PREFIX, client, secret);
  return {
    client_id: clientId,
    client_id_issued_at: client.iat,
    // Clients that ask for a secret (Claude's connector, among others) get one; PKCE is required either way.
    ...(method === "none" ? {} : { client_secret: clientSecretFor(clientId, secret), client_secret_expires_at: 0 }),
    client_name: name,
    redirect_uris: client.redirect_uris,
    token_endpoint_auth_method: method,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    scope: SCOPE,
  };
}

/** Token endpoint auth methods accepted at registration. PKCE is required for all of them. */
export const CLIENT_AUTH_METHODS = ["none", "client_secret_post", "client_secret_basic"];

const SECRET_PREFIX = "tcs_";

/** A client's secret is derived from its id, so nothing has to be stored to check it. */
export function clientSecretFor(clientId: string, secret: string): string {
  return `${SECRET_PREFIX}${mac(`client-secret:${clientId}`, secret)}`;
}

/**
 * Client authentication at the token endpoint. A public client sends client_id
 * in the form; a confidential one sends client_id and client_secret in the form
 * (client_secret_post) or in an HTTP Basic header (client_secret_basic). Returns
 * the form with client_id filled in from the header, or throws invalid_client
 * when a secret is presented and does not match.
 */
export function authenticateClient(form: URLSearchParams, authorization: string | null, secret: string): URLSearchParams {
  const out = new URLSearchParams(form);
  let presented = out.get("client_secret");
  if (authorization && /^basic\s/i.test(authorization)) {
    let decoded = "";
    try {
      decoded = Buffer.from(authorization.replace(/^basic\s+/i, ""), "base64").toString("utf8");
    } catch {
      throw new OAuthError("invalid_client", "Unreadable Basic authorization header.", 401);
    }
    const colon = decoded.indexOf(":");
    if (colon < 0) throw new OAuthError("invalid_client", "Unreadable Basic authorization header.", 401);
    // RFC 6749 section 2.3.1: both parts are form-urlencoded before encoding.
    const id = decodeURIComponent(decoded.slice(0, colon).replace(/\+/g, " "));
    const headerSecret = decodeURIComponent(decoded.slice(colon + 1).replace(/\+/g, " "));
    const formId = out.get("client_id");
    if (formId && formId !== id) throw new OAuthError("invalid_client", "client_id in the form and the header differ.", 401);
    out.set("client_id", id);
    presented = headerSecret;
  }
  if (presented !== null && presented !== "") {
    const id = out.get("client_id") ?? "";
    if (!readClient(id, secret) || !safeEqual(presented, clientSecretFor(id, secret))) {
      throw new OAuthError("invalid_client", "Client authentication failed.", 401);
    }
  }
  return out;
}

export function readClient(clientId: unknown, secret: string): OAuthClient | null {
  if (typeof clientId !== "string" || clientId.length > 6000) return null;
  const client = open<OAuthClient>(CLIENT_PREFIX, clientId, secret);
  return client && Array.isArray(client.redirect_uris) ? client : null;
}

// ---------------------------------------------------------------- authorize

export interface AuthorizeParams {
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  state: string | null;
  scope: string;
  resource: string | null;
}

/**
 * Validate an authorization request. Errors about the client or redirect URI
 * must be shown to the user, never redirected (the redirect target is not
 * trusted yet); `redirectable` says which kind this is.
 */
export function parseAuthorize(query: URLSearchParams, secret: string): { params: AuthorizeParams; client: OAuthClient } {
  const clientId = query.get("client_id") ?? "";
  const client = readClient(clientId, secret);
  if (!client) throw new OAuthError("invalid_client", "This app is not registered with Tact. Remove the connection in your app and add it again.");
  const redirectUri = query.get("redirect_uri") ?? (client.redirect_uris.length === 1 ? client.redirect_uris[0] : "");
  if (!registeredRedirect(client.redirect_uris, redirectUri)) {
    throw new OAuthError("invalid_redirect_uri", "The return address does not match the one this app registered.");
  }
  if (query.get("response_type") !== "code") throw new OAuthError("unsupported_response_type", "Only response_type=code is supported.");
  const challenge = query.get("code_challenge") ?? "";
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(challenge) || (query.get("code_challenge_method") ?? "S256") !== "S256") {
    throw new OAuthError("invalid_request", "PKCE is required: send code_challenge with code_challenge_method=S256.");
  }
  const state = query.get("state");
  if (state !== null && state.length > 1000) throw new OAuthError("invalid_request", "state is too long.");
  const resource = query.get("resource");
  return {
    client,
    params: {
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: challenge,
      state,
      scope: SCOPE,
      resource: resource && resource.length <= 300 ? resource : null,
    },
  };
}

/** Binds the consent form to the signed-in user and the exact request, so the approval cannot be forged cross-site. */
export function consentToken(userId: string, params: AuthorizeParams, secret: string, now = Date.now()): string {
  const exp = now + 15 * 60_000;
  return `${exp}.${mac(`consent:${userId}:${exp}:${sha(JSON.stringify(params))}`, secret)}`;
}

export function verifyConsentToken(token: unknown, userId: string, params: AuthorizeParams, secret: string, now = Date.now()): boolean {
  if (typeof token !== "string") return false;
  const [exp, signature] = token.split(".");
  if (!exp || !signature || Number(exp) <= now) return false;
  return safeEqual(signature, mac(`consent:${userId}:${exp}:${sha(JSON.stringify(params))}`, secret));
}

interface CodeRecord {
  user_id: string;
  client: string;
  client_name: string;
  redirect_uri: string;
  challenge: string;
  resource: string | null;
}

interface GrantRecord {
  user_id: string;
  client: string;
  client_name: string;
  created_at: string;
}

interface RefreshRecord {
  grant: string;
  user_id: string;
  client: string;
}

const codeKey = (code: string) => `oauth:code:${sha(code)}`;
const grantKey = (id: string) => `oauth:grant:${id}`;
const refreshKey = (token: string) => `oauth:refresh:${sha(token)}`;
const grantIndexKey = (userId: string) => `oauth:grants:${userId}`;

async function expire(store: Store, key: string) {
  await store.cacheDelete(key);
}

export async function issueCode(store: Store, userId: string, params: AuthorizeParams, client: OAuthClient): Promise<string> {
  const code = `${CODE_PREFIX}${randomBytes(32).toString("base64url")}`;
  const record: CodeRecord = {
    user_id: userId,
    client: sha(params.client_id),
    client_name: client.name,
    redirect_uri: params.redirect_uri,
    challenge: params.code_challenge,
    resource: params.resource,
  };
  await store.cacheSet({ key: codeKey(code), tool: "oauth", output: record, ttlSeconds: CODE_TTL_SECONDS });
  return code;
}

export function redirectWith(redirectUri: string, values: Record<string, string | null>): string {
  const url = new URL(redirectUri);
  for (const [name, value] of Object.entries(values)) if (value !== null) url.searchParams.set(name, value);
  return url.toString();
}

// ---------------------------------------------------------------- tokens

interface AccessPayload {
  u: string;
  g: string;
  exp: number;
}

async function tokensFor(store: Store, grantId: string, record: { user_id: string; client: string }, secret: string, now: number) {
  const access = seal(ACCESS_PREFIX, { u: record.user_id, g: grantId, exp: Math.floor(now / 1000) + ACCESS_TTL_SECONDS } satisfies AccessPayload, secret);
  const refresh = `${REFRESH_PREFIX}${randomBytes(32).toString("base64url")}`;
  const refreshRecord: RefreshRecord = { grant: grantId, user_id: record.user_id, client: record.client };
  await store.cacheSet({ key: refreshKey(refresh), tool: "oauth", output: refreshRecord, ttlSeconds: REFRESH_TTL_SECONDS });
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_SECONDS, refresh_token: refresh, scope: SCOPE };
}

async function readGrantIndex(store: Store, userId: string): Promise<string[]> {
  const entry = await store.cacheGet(grantIndexKey(userId));
  return Array.isArray(entry?.output) ? (entry.output as string[]) : [];
}

export async function exchangeCode(
  store: Store,
  form: URLSearchParams,
  secret: string,
  now = Date.now(),
) {
  const code = form.get("code") ?? "";
  const entry = code.startsWith(CODE_PREFIX) ? await store.cacheGet(codeKey(code)) : null;
  const record = entry?.output && typeof entry.output === "object" ? (entry.output as CodeRecord) : null;
  // `hits` is incremented atomically on read: anything but the first read is a replay.
  if (!record || entry?.hits !== 1) {
    if (record) await expire(store, codeKey(code));
    throw new OAuthError("invalid_grant", "The authorization code is invalid, expired or already used.");
  }
  await expire(store, codeKey(code));

  const clientId = form.get("client_id") ?? "";
  if (sha(clientId) !== record.client || form.get("redirect_uri") !== record.redirect_uri) {
    throw new OAuthError("invalid_grant", "client_id or redirect_uri does not match the authorization request.");
  }
  const verifier = form.get("code_verifier") ?? "";
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || !safeEqual(sha(verifier), record.challenge)) {
    throw new OAuthError("invalid_grant", "PKCE verification failed.");
  }

  const grantId = randomBytes(16).toString("base64url");
  const grant: GrantRecord = { user_id: record.user_id, client: record.client, client_name: record.client_name, created_at: new Date(now).toISOString() };
  await store.cacheSet({ key: grantKey(grantId), tool: "oauth", output: grant, ttlSeconds: REFRESH_TTL_SECONDS });
  const index = [grantId, ...(await readGrantIndex(store, record.user_id))].slice(0, 50);
  await store.cacheSet({ key: grantIndexKey(record.user_id), tool: "oauth", output: index, ttlSeconds: 60 * 60 * 24 * 365 });
  return tokensFor(store, grantId, record, secret, now);
}

export async function refreshTokens(store: Store, form: URLSearchParams, secret: string, now = Date.now()) {
  const token = form.get("refresh_token") ?? "";
  const entry = token.startsWith(REFRESH_PREFIX) ? await store.cacheGet(refreshKey(token)) : null;
  const record = entry?.output && typeof entry.output === "object" ? (entry.output as RefreshRecord) : null;
  if (!record) throw new OAuthError("invalid_grant", "The refresh token is invalid or expired. Connect again.");
  if (entry?.hits !== 1) {
    // A rotated token was presented twice: treat it as stolen and end the grant.
    await expire(store, refreshKey(token));
    await expire(store, grantKey(record.grant));
    throw new OAuthError("invalid_grant", "The refresh token was already used. Connect again.");
  }
  await expire(store, refreshKey(token));
  const clientId = form.get("client_id");
  if (clientId && sha(clientId) !== record.client) throw new OAuthError("invalid_grant", "client_id does not match this refresh token.");

  const grantEntry = await store.cacheGet(grantKey(record.grant));
  if (!grantEntry?.output) throw new OAuthError("invalid_grant", "Access was removed. Connect again.");
  // Keep the grant alive for as long as the newest refresh token.
  await store.cacheSet({ key: grantKey(record.grant), tool: "oauth", output: grantEntry.output, ttlSeconds: REFRESH_TTL_SECONDS });
  return tokensFor(store, record.grant, record, secret, now);
}

/** Resolve an access token to a user id, or null when it is forged, expired or its grant was removed. */
export async function verifyAccessToken(store: Store, token: string, secret: string, now = Date.now()): Promise<{ userId: string; grantId: string } | null> {
  const payload = open<AccessPayload>(ACCESS_PREFIX, token, secret);
  if (!payload || typeof payload.u !== "string" || typeof payload.g !== "string" || payload.exp * 1000 <= now) return null;
  const grant = await store.cacheGet(grantKey(payload.g));
  const record = grant?.output && typeof grant.output === "object" ? (grant.output as GrantRecord) : null;
  if (!record || record.user_id !== payload.u) return null;
  return { userId: payload.u, grantId: payload.g };
}

/** The apps a user has connected, newest first. */
export async function listGrants(store: Store, userId: string): Promise<{ id: string; client_name: string; created_at: string }[]> {
  const grants = [];
  for (const id of await readGrantIndex(store, userId)) {
    const entry = await store.cacheGet(grantKey(id));
    const record = entry?.output && typeof entry.output === "object" ? (entry.output as GrantRecord) : null;
    if (record && record.user_id === userId) grants.push({ id, client_name: record.client_name, created_at: record.created_at });
  }
  return grants;
}

/** Remove one connected app, or all of them (account deletion, "disconnect everything"). */
export async function revokeGrants(store: Store, userId: string, grantId?: string): Promise<number> {
  const index = await readGrantIndex(store, userId);
  const targets = grantId ? index.filter((id) => id === grantId) : index;
  for (const id of targets) await expire(store, grantKey(id));
  const rest = index.filter((id) => !targets.includes(id));
  await store.cacheSet({ key: grantIndexKey(userId), tool: "oauth", output: rest, ttlSeconds: 60 * 60 * 24 * 365 });
  return targets.length;
}

// ---------------------------------------------------------------- metadata

export function authorizationServerMetadata(base: string) {
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/api/oauth/token`,
    registration_endpoint: `${base}/api/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: CLIENT_AUTH_METHODS,
    scopes_supported: [SCOPE],
    service_documentation: `${base}/docs`,
  };
}

/**
 * RFC 9728 metadata for the MCP endpoint. `base` is the origin the client
 * connected to; `issuer` (the authorization server) defaults to it and is the
 * configured app address when the client came in on the bare domain.
 */
export function protectedResourceMetadata(base: string, path: string, issuer: string = base) {
  return {
    resource: `${base}${path}`,
    authorization_servers: [issuer],
    bearer_methods_supported: ["header"],
    scopes_supported: [SCOPE],
    resource_name: "Tact MCP",
    resource_documentation: `${issuer}/docs`,
  };
}
