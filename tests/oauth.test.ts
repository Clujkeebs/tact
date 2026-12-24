import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  OAuthError,
  authenticateClient,
  clientSecretFor,
  consentToken,
  exchangeCode,
  issueCode,
  listGrants,
  parseAuthorize,
  refreshTokens,
  registerClient,
  revokeGrants,
  validRedirectUri,
  verifyAccessToken,
  verifyConsentToken,
} from "../src/lib/oauth";
import { LocalStore } from "../src/lib/store/local";

const SECRET = "test-secret-test-secret-test-secret";
const store = () => new LocalStore(mkdtempSync(join(tmpdir(), "tact-oauth-")));
const verifier = "v".repeat(64);
const challenge = createHash("sha256").update(verifier).digest("base64url");
const REDIRECT = "https://app.example.com/callback";

function request(clientId: string, extra: Record<string, string> = {}) {
  return new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT,
    response_type: "code",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "xyz",
    ...extra,
  });
}

async function connect(s: LocalStore, userId = "user-1") {
  const { client_id } = registerClient({ client_name: "Example", redirect_uris: [REDIRECT] }, SECRET);
  const { params, client } = parseAuthorize(request(client_id), SECRET);
  const code = await issueCode(s, userId, params, client);
  const form = new URLSearchParams({ grant_type: "authorization_code", code, client_id, redirect_uri: REDIRECT, code_verifier: verifier });
  return { client_id, code, form };
}

describe("oauth clients", () => {
  it("accepts https, loopback and app schemes, and refuses script schemes and fragments", () => {
    expect(validRedirectUri("https://a.example/cb")).toBe(true);
    expect(validRedirectUri("http://127.0.0.1:3334/cb")).toBe(true);
    expect(validRedirectUri("cursor://anysphere.cursor-mcp/oauth")).toBe(true);
    expect(validRedirectUri("http://evil.example/cb")).toBe(false);
    expect(validRedirectUri("javascript:alert(1)")).toBe(false);
    expect(validRedirectUri("https://a.example/cb#frag")).toBe(false);
  });

  it("ignores the port of a local return address, and nothing else about it", () => {
    // What VS Code registers. When its usual port is taken it comes back on another one.
    const { client_id } = registerClient(
      { client_name: "Visual Studio Code", redirect_uris: ["https://vscode.dev/redirect", "http://127.0.0.1/", "http://127.0.0.1:33418/", "http://localhost:4000/callback?app=1"] },
      SECRET,
    );
    const back = (redirect_uri: string) => parseAuthorize(request(client_id, { redirect_uri }), SECRET).params.redirect_uri;
    for (const uri of ["http://127.0.0.1:33418/", "http://127.0.0.1:52001/", "http://localhost:4999/callback?app=1", "https://vscode.dev/redirect"]) {
      expect(back(uri)).toBe(uri);
    }
    for (const uri of [
      "http://127.0.0.1:52001/other",
      "http://localhost:52001/",
      "http://[::1]:52001/",
      "http://localhost:4999/callback?app=2",
      "http://user@127.0.0.1:52001/",
      "http://127.0.0.1:52001/#x",
      "http://127.0.0.1:80@evil.example/",
      "http://127.0.0.1.evil.example/",
      "https://127.0.0.1/",
      "https://vscode.dev:8443/redirect",
    ]) {
      expect(() => back(uri), uri).toThrow(/return address/);
    }
  });

  it("rejects a tampered client_id and a redirect that was not registered", () => {
    const { client_id } = registerClient({ redirect_uris: [REDIRECT] }, SECRET);
    expect(() => parseAuthorize(request(`${client_id}x`), SECRET)).toThrow(OAuthError);
    expect(() => parseAuthorize(request(client_id, { redirect_uri: "https://evil.example/cb" }), SECRET)).toThrow(/return address/);
    expect(() => registerClient({ redirect_uris: [REDIRECT], token_endpoint_auth_method: "private_key_jwt" }, SECRET)).toThrow(OAuthError);
  });

  it("requires PKCE with S256", () => {
    const { client_id } = registerClient({ redirect_uris: [REDIRECT] }, SECRET);
    expect(() => parseAuthorize(request(client_id, { code_challenge: "" }), SECRET)).toThrow(/PKCE/);
    expect(() => parseAuthorize(request(client_id, { code_challenge_method: "plain" }), SECRET)).toThrow(/PKCE/);
  });

  it("ties consent to the user and the exact request", () => {
    const { client_id } = registerClient({ redirect_uris: [REDIRECT] }, SECRET);
    const { params } = parseAuthorize(request(client_id), SECRET);
    const token = consentToken("user-1", params, SECRET);
    expect(verifyConsentToken(token, "user-1", params, SECRET)).toBe(true);
    expect(verifyConsentToken(token, "user-2", params, SECRET)).toBe(false);
    expect(verifyConsentToken(token, "user-1", { ...params, state: "other" }, SECRET)).toBe(false);
    expect(verifyConsentToken(token, "user-1", params, SECRET, Date.now() + 16 * 60_000)).toBe(false);
  });
});

describe("oauth tokens", () => {
  it("exchanges a code once, and the access token resolves to the user", async () => {
    const s = store();
    const { form } = await connect(s);
    const tokens = await exchangeCode(s, form, SECRET);
    expect(tokens.token_type).toBe("Bearer");
    expect((await verifyAccessToken(s, tokens.access_token, SECRET))?.userId).toBe("user-1");
    await expect(exchangeCode(s, form, SECRET)).rejects.toThrow(/already used/);
  });

  it("refuses a wrong verifier, client or redirect", async () => {
    const s = store();
    const a = await connect(s);
    a.form.set("code_verifier", "w".repeat(64));
    await expect(exchangeCode(s, a.form, SECRET)).rejects.toThrow(/PKCE/);
    const b = await connect(s);
    b.form.set("redirect_uri", "https://evil.example/cb");
    await expect(exchangeCode(s, b.form, SECRET)).rejects.toThrow(/does not match/);
  });

  it("expires access tokens and rejects forged ones", async () => {
    const s = store();
    const tokens = await exchangeCode(s, (await connect(s)).form, SECRET);
    expect(await verifyAccessToken(s, tokens.access_token, SECRET, Date.now() + 61 * 60_000)).toBeNull();
    expect(await verifyAccessToken(s, tokens.access_token, "another-secret")).toBeNull();
    expect(await verifyAccessToken(s, `${tokens.access_token}x`, SECRET)).toBeNull();
  });

  it("rotates refresh tokens and ends the grant when one is replayed", async () => {
    const s = store();
    const { form, client_id } = await connect(s);
    const first = await exchangeCode(s, form, SECRET);
    const refresh = new URLSearchParams({ grant_type: "refresh_token", refresh_token: first.refresh_token, client_id });
    const second = await refreshTokens(s, refresh, SECRET);
    expect(second.refresh_token).not.toBe(first.refresh_token);
    expect(await verifyAccessToken(s, second.access_token, SECRET)).not.toBeNull();
    await expect(refreshTokens(s, refresh, SECRET)).rejects.toThrow(OAuthError);
  });

  it("lists connected apps and revokes access at once", async () => {
    const s = store();
    const tokens = await exchangeCode(s, (await connect(s)).form, SECRET);
    const grants = await listGrants(s, "user-1");
    expect(grants).toHaveLength(1);
    expect(grants[0].client_name).toBe("Example");
    expect(await listGrants(s, "user-2")).toHaveLength(0);
    expect(await revokeGrants(s, "user-1", grants[0].id)).toBe(1);
    expect(await verifyAccessToken(s, tokens.access_token, SECRET)).toBeNull();
    const refresh = new URLSearchParams({ grant_type: "refresh_token", refresh_token: tokens.refresh_token });
    await expect(refreshTokens(s, refresh, SECRET)).rejects.toThrow(/removed/);
  });
});

describe("clients that hold a secret (Claude's custom connector registers this way)", () => {
  const CLAUDE = "https://claude.ai/api/mcp/auth_callback";

  it.each(["client_secret_post", "client_secret_basic"])("registers %s and returns a secret", (method) => {
    const registered = registerClient({ client_name: "Claude", redirect_uris: [CLAUDE], token_endpoint_auth_method: method }, SECRET);
    expect(registered.token_endpoint_auth_method).toBe(method);
    expect(registered).toMatchObject({ client_secret: clientSecretFor(registered.client_id, SECRET), client_secret_expires_at: 0 });
  });

  it("issues no secret to a public client", () => {
    expect(registerClient({ redirect_uris: [CLAUDE] }, SECRET)).not.toHaveProperty("client_secret");
  });

  it("completes the code exchange with the secret in a Basic header", async () => {
    const s = store();
    const { client_id, form } = await connect(s);
    form.delete("client_id");
    const basic = `Basic ${Buffer.from(`${encodeURIComponent(client_id)}:${encodeURIComponent(clientSecretFor(client_id, SECRET))}`).toString("base64")}`;
    const tokens = await exchangeCode(s, authenticateClient(form, basic, SECRET), SECRET);
    expect(tokens.access_token).toMatch(/^tca_/);
  });

  it("completes the code exchange with the secret in the form", async () => {
    const s = store();
    const { client_id, form } = await connect(s);
    form.set("client_secret", clientSecretFor(client_id, SECRET));
    const tokens = await exchangeCode(s, authenticateClient(form, null, SECRET), SECRET);
    expect(tokens.access_token).toMatch(/^tca_/);
  });

  it("refuses a wrong secret and a header that disagrees with the form", async () => {
    const s = store();
    const { client_id, form } = await connect(s);
    expect(() => authenticateClient(new URLSearchParams({ ...Object.fromEntries(form), client_secret: "tcs_wrong" }), null, SECRET)).toThrow(/Client authentication failed/);
    const other = `Basic ${Buffer.from(`someone-else:${clientSecretFor(client_id, SECRET)}`).toString("base64")}`;
    expect(() => authenticateClient(form, other, SECRET)).toThrow(/differ/);
  });
});
