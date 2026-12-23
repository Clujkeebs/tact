# Connections

A connection lets the assistants signed into one Tact account read a few public facts about one GitHub repository and branch. It is off by default. This page is for the owner of the deployment. The design notes are in [portable-github.md](portable-github.md).

## What an assistant can read

The account holder approves a grant on `/dashboard/connections` and ticks each read. One grant covers one public repository and one branch. It ends after 24 hours.

- `public_head`: the commit ID at the head of the saved branch. Always part of the grant.
- `repo_summary`: default branch, description, last push time, open issue count, star count, archived flag and license name.
- `open_pulls`: up to 10 open pull requests with number, title, author login, draft flag and last update time.
- `latest_release`: tag, name, publish time and prerelease flag, or `none`.
- `branch_checks`: the combined commit status, the number of statuses and check run conclusions by count.

## What an assistant cannot do

- Write anything. Every GitHub call is a GET.
- Read a private repository. The grant has no OAuth scopes, and Tact stops when GitHub reports any scope.
- Read file contents, issue text, comments, diffs, or another repository or branch.
- Choose a path, a query, a header, an account or a URL. It sends a read id and nothing else.
- See a provider session, a connected account id, a token or a response header.
- Use a read the account holder did not tick. Tact answers `consent_required`.

## Switch it on

Only the owner can do these steps. First approve data sharing, pricing and the subprocessor terms with Composio. Tact sends Composio a pseudonymous account ID and each read request.

1. Create a Composio project that is used for nothing else. Once the verifier from step 4 is set, connections started from the Composio dashboard cannot complete in that project.
2. In GitHub, register an OAuth app for it. Set the authorization callback URL to `https://backend.composio.dev/api/v3/toolkits/auth/callback`.
3. In the Composio project, create a GitHub auth configuration: OAuth2, your own developer credentials, the client ID and client secret of that app, the same redirect URL, and no scopes. Copy its ID. It starts with `ac_`.
4. In the Composio dashboard under Settings, General, Configuration, set the callback verifier URL to `https://<your site>/api/connections/github`. Use the public HTTPS address people sign in on.
5. Create a Composio API key for that project. Keep it on the server. A scoped key needs write access to three areas: session management, session tool execution and connected accounts. Composio's permission page does not list the call that completes an authorization, so run the live test below with the key you will use.
6. Set two environment variables on the server, then redeploy: `COMPOSIO_API_KEY` and `COMPOSIO_PUBLIC_GITHUB_CONFIG` (the `ac_` ID).

The feature stays off while either variable is missing. `/api/health` reports `features.github_branch_configured` as true once both are set. Never put either value in client code or in the repository.

Composio's documentation does not say whether a configuration with no scopes is accepted, and it says a toolkit can have scopes that are always requested. If you cannot save a configuration without scopes, stop. The feature cannot be enabled safely.

## Test before anyone else uses it

Before you deploy, run `npx vitest run tests/connections-catalogue.test.ts`. It uses a simulated provider and needs no network. Then test the live deployment:

1. Sign in and open `/dashboard/connections`. Enter a public repository and branch you own and tick every read.
2. On the GitHub screen, check that it asks for public data only. If it lists any permission, cancel and leave the feature off.
3. Return in the same browser. The page must say "Authorized in Tact". Choose "Test public branch" and compare the commit ID with GitHub.
4. In two MCP clients signed into the same account, call `setup` with `{"portable":{"action":"status"}}`. Then run each read, for example `{"portable":{"action":"read","read":"repo_summary"}}`, and compare every answer with GitHub.
5. From a different Tact account, check that the same calls answer `authorization_required`.
6. Choose "Remove Tact access" and check that both clients stop.

An `unverified` answer means a check failed. Leave the feature off until you know why.

## Switch it off

- For one account: choose "Remove Tact access" on `/dashboard/connections`. Tact forgets the selection and asks Composio to delete the connected account. The person can also revoke the OAuth app in their GitHub settings.
- For everyone: remove `COMPOSIO_API_KEY` or `COMPOSIO_PUBLIC_GITHUB_CONFIG` from the server and redeploy. Every read then answers `disabled` and no new link can start.
- For good: also delete the connected accounts, the API key and the auth configuration in Composio, and the OAuth app in GitHub. While the variables are missing, "Remove Tact access" only clears Tact's own record.

## Limits

- Tested with a simulated provider only. No live call to Composio or GitHub has been verified.
- Rate limits are counted per server process, not across instances. One account can run at most 36 reads an hour per process: 12 of `public_head` and 6 of each other read. Each read is 4 or 5 requests to Composio.
- The last event is a short local receipt, not an audit log.
- Names with a dot and branch names with a slash are not accepted. The repository name must match GitHub's spelling, letter case included.
- A grant that runs out after 24 hours is forgotten by Tact, but its connected account stays in the Composio project until you delete it there.
- To change the allowed reads, the account holder removes access and connects again.
