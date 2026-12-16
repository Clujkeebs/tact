# Security

## Report a vulnerability

Email **support@tactmcp.com** with "Security" in the subject. Please don't open a public issue.

Include what you found, how to reproduce it, and what an attacker could do with it. We'll confirm we received it and tell you when a fix ships. Please give us a reasonable time to fix a problem before you talk about it publicly.

## In scope

- The hosted service at tactmcp.com, including `/mcp`, `/api` and OAuth sign-in.
- The code in this repository, run as described in [SELF_HOSTING.md](SELF_HOSTING.md).

Testing that degrades the service for other people (load tests, spam, social engineering) is out of scope.

## How Tact protects keys and data

API keys are stored only as keyed hashes (HMAC with a server-side pepper), OAuth access tokens expire after an hour, and each account's rules, memory and lessons are scoped to that account. The details are in [docs/REFERENCE.md](docs/REFERENCE.md#security).
