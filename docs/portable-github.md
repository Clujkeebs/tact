# One public GitHub branch

The dashboard under Connections controls one public branch check. In an authenticated MCP client call `setup` with `{"portable":{"action":"status"}}` alone. After browser authorization, `{"portable":{"action":"read_public_head"}}` returns a commit ID for that saved branch. Clients cannot choose another URL, account, action or ref. Native plugins remain per-host metadata. A local authorization is not evidence that GitHub is reachable.

## Deployment gate

Keep disabled until the service owner approves data sharing, pricing, the subprocessor terms, callback log redaction and an isolated project with a dedicated GitHub OAuth configuration. Use server-only COMPOSIO_API_KEY and set COMPOSIO_PUBLIC_GITHUB_CONFIG to the approved configuration ID only after inspecting its requested scopes. Never enable a default write-capable grant. Require [no OAuth scopes](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps) and confirm the authorization screen. If the provider requests more or strips the empty X-OAuth-Scopes response header, leave disabled.

Set the project's [callback identity verifier](https://docs.composio.dev/reference/api-reference/connected-accounts) to the canonical HTTPS site at `/api/connections/github`. The browser must return within ten minutes with the same signed-in user and flow cookie. Tact checks the actual grant before reading a branch. Per-call [sessions](https://docs.composio.dev/docs/sessions/connections) pin the connected account. The [proxy](https://docs.composio.dev/docs/extending-sessions/proxy-execute) is server-only and limited to GET for scope inspection and the approved branch. Session credentials stay out of the client.

Test in an approved isolated environment with two authenticated clients, check the same public SHA, disconnect, and verify both stop. Removing access clears Tact's selection and attempts removal of the connected account. Provider OAuth authorization may persist after expiry or removal. Revoke in GitHub settings too. The last event is a short-lived local receipt, not an immutable audit log. The rate limit is per process. No live interoperability has been verified.

Every session requests `instant: false`. Tact requires the same user ID and a disabled Instant setting in the session response before linking or reading. No prepaid fallback is allowed. See [Instant tools](https://docs.composio.dev/docs/instant-tools).
