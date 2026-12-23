# One public GitHub repository and branch

The dashboard under Connections controls one grant: one public repository, one branch and the reads the account holder ticked. In an authenticated MCP client call `setup` with `{"portable":{"action":"status"}}` alone. The answer lists the allowed reads under `reads` and the whole catalogue under `available`. After browser authorization, `{"portable":{"action":"read_public_head"}}` returns the commit ID for the saved branch, and `{"portable":{"action":"read","read":"repo_summary"}}` runs one allowed catalogue read. Clients cannot choose another URL, path, query, header, account, action or ref. Native plugins remain per-host metadata. A local authorization is not evidence that GitHub is reachable.

## Catalogue

The list lives in `src/lib/portable/catalogue.ts`. Every entry is data: an id, a label, the consent sentence, a path builder, fixed query values, a byte ceiling, a response schema and a mapper. Every call is a GET on the saved repository and branch through the no-scope grant.

| Read | GitHub path | Output |
| --- | --- | --- |
| `public_head` | `/repos/{owner}/{repo}/git/ref/heads/{branch}` | `sha` |
| `repo_summary` | `/repos/{owner}/{repo}` | `default_branch`, `description` cut to 200 characters, `pushed_at`, `open_issues`, `stars`, `archived`, `license` |
| `open_pulls` | `/repos/{owner}/{repo}/pulls` | `pulls`: at most 10, each with `number`, `title` cut to 120 characters, `author`, `draft`, `updated_at`. `more` says whether others exist |
| `latest_release` | `/repos/{owner}/{repo}/releases/latest` | `release` is `found` or `none`. When found: `tag`, `name`, `published_at`, `prerelease` |
| `branch_checks` | `/repos/{owner}/{repo}/commits/heads/{branch}/status`, then the same path ending in `check-runs` | `sha`, `state`, `statuses`, and `check_runs` with `total`, `counted`, `conclusions` and `unfinished` |

A `read` call answers with one status:

- `observed`: the read ran. The answer carries `read`, `repo`, `branch`, `data` and an `authority` note.
- `consent_required`: the account holder did not tick this read. The answer names it in `read`.
- `unknown_read`: the id is not in the catalogue.
- `authorization_required`: no grant, a grant that is not confirmed, or one that expired.
- `limit`: the hourly budget for this read is used up.
- `unverified`: a check failed. Nothing from GitHub is returned.
- `disabled`: the deployment has no provider configuration.

## Rules that every read keeps

- `public_head` is the grant itself. It is always allowed and Tact tests it when the browser returns. Each other read needs its own tick. A grant saved before reads existed allows `public_head` only. To change the reads, remove access and connect again.
- Before each read Tact asks GitHub for `/rate_limit` and requires an empty `X-OAuth-Scopes` header. It requires the same empty header on every answer that follows. A missing header fails the read.
- Everything GitHub returns must name the saved repository, or the read fails: by its full name where GitHub sends one, otherwise by its API address. Where the body carries a `private` flag (repository, pull requests, combined status) it must be false. Check runs must belong to the commit in the combined status. An empty list names nothing and is returned as empty.
- Response ceilings: 32,768 bytes for `public_head`, `repo_summary`, the status half of `branch_checks` and every control call. 1,048,576 bytes for `open_pulls` and the check run list. 524,288 bytes for `latest_release`. The larger ceilings exist because lists do not fit in the first one: in GitHub's documented example responses, read in December 2026, one pull request in a list is about 21 KB of JSON and one check run about 2.5 KB. The ceilings are headroom chosen here, not GitHub limits. A larger response fails the read.
- Each request times out after 5 seconds. The provider session is closed after every read, also when the read fails.
- Each read has its own hourly budget per account: 12 for `public_head`, 6 for each other read. The count is per process.
- Each read writes the last event, for example `read_repo_summary` or `read_open_pulls_failed`. A failed `public_head` read writes `read_failed`, as it did before. The last event is a short-lived local receipt, not an immutable audit log.
- Titles, names and descriptions are written by GitHub users. Tact removes control and invisible characters, masks email addresses and tokens with a known prefix, cuts the text and returns it with an `authority` note that marks them as untrusted.
- No answer contains a provider session, a connected account id, a provider credential or a response header, and no email or token field from GitHub is copied. Masking free text is a pattern match: it can miss an unusual address or a token without a known prefix.

## What the answers mean

- GitHub defines the latest release as the most recent release that is not a draft and not a prerelease. By that definition a repository with only prereleases has no latest release, so expect `none`. A 404 becomes `none` only after the saved branch still reads as public.
- GitHub reports the combined state `pending` when a commit has no statuses. Read `statuses` and `check_runs` together.
- `check_runs` counts one page of at most 100 runs. When `counted` is below `total` the count is partial.
- GitHub's REST API [treats every pull request as an issue](https://docs.github.com/en/rest/issues/issues), so `open_issues` can include open pull requests.
- The repository name is compared exactly as GitHub spells it, letter case included. A renamed or moved repository fails the read.

GitHub documents each of these endpoints as usable without authentication or the listed permissions when only public resources are requested: [repositories](https://docs.github.com/en/rest/repos/repos), [pull requests](https://docs.github.com/en/rest/pulls/pulls), [releases](https://docs.github.com/en/rest/releases/releases), [commit statuses](https://docs.github.com/en/rest/commits/statuses), [check runs](https://docs.github.com/en/rest/checks/runs) and [Git references](https://docs.github.com/en/rest/git/refs). For check runs it adds that OAuth app tokens need the `repo` scope on a private repository. These pages were read in December 2026. None of this was confirmed with a live no-scope grant.

## Deployment gate

Keep disabled until the service owner approves data sharing, pricing, the subprocessor terms, callback log redaction and an isolated project with a dedicated GitHub OAuth configuration. Use server-only COMPOSIO_API_KEY and set COMPOSIO_PUBLIC_GITHUB_CONFIG to the approved configuration ID only after inspecting its requested scopes. Never enable a default write-capable grant. Require [no OAuth scopes](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps) and confirm the authorization screen. If the provider requests more or strips the empty X-OAuth-Scopes response header, leave disabled. The owner steps are in [connections.md](connections.md).

Set the project's [callback identity verifier](https://docs.composio.dev/reference/api-reference/connected-accounts) to the canonical HTTPS site at `/api/connections/github`. The browser must return within ten minutes with the same signed-in user and flow cookie. Tact checks the actual grant before reading a branch. Per-call [sessions](https://docs.composio.dev/docs/sessions/connections) pin the connected account. The [proxy](https://docs.composio.dev/docs/extending-sessions/proxy-execute) is server-only and limited to GET for scope inspection and the catalogue paths on the approved repository and branch. Fixed query values travel in the proxy's `parameters` list. Session credentials stay out of the client.

Test in an approved isolated environment with two authenticated clients, check the same public SHA, run each allowed read and compare it with GitHub, disconnect, and verify both stop. Removing access clears Tact's selection and attempts removal of the connected account. A grant that runs out after 24 hours is forgotten without that removal, so its connected account stays at the provider until someone deletes it there. Provider OAuth authorization may persist after expiry or removal. Revoke in GitHub settings too. The rate limit is per process. No live interoperability has been verified: the catalogue was tested with a simulated provider only. Whether the provider passes a top-level JSON array, a body near the larger ceilings or the scope header on a 404 through unchanged is not confirmed. Each of those fails closed as `unverified`.

Every session requests `instant: false`. Tact requires the same user ID and a disabled Instant setting in the session response before linking or reading. No prepaid fallback is allowed. See [Instant tools](https://docs.composio.dev/docs/instant-tools).
