# TODO

Open work for Tact. Check-ins and Claude Duet read this file first and work it from the top.
Tick an item with [x] when it is done. `finish` returns new lines here when a run is left partial.

## Waits on you
- [x] User: say yes to the cloud scheduled task 'Tact: keep cooking (every 3h)' on Clujkeebs/tact so Tact keeps working when no chat is open (tact-mcp)
- [ ] User: create a Tact API key on the dashboard and export TACT_API_KEY in ~/.zshrc so Freebuff connects (tact-mcp)
- [ ] Onboarding email to the accounts that signed up but never connected (14 of 16 on 17 Dec: they never added Tact to any client; both who connected kept using it): needs your yes, a Resend account and the domain DNS
- [ ] Porkbun: add an ALIAS (or CNAME) record for tactmcp.com pointing to nyow2dtw.up.railway.app, so the bare domain loads
- [ ] Glama: claim glama.ai/mcp/servers/Clujkeebs/tact and add a test API key so it gets graded
- [x] Say yes to the directory submissions (approved 17 Dec; 5 sent, see DIRECTORIES.md)
- [ ] Post the X and Reddit drafts in drafts/2026-12-17-posts.md: approved 18 Dec; no X or Reddit connector, so paste them yourself
- [ ] On or after 24 Dec 2026, submit Tact to awesome-claude-code (60k stars). It needs the repo to be 14 days old (created 10 Dec) or have 100 stars (0 now), and only a person can use its web form: github.com/hesreallyhim/awesome-claude-code/issues/new?template=recommend-resource.yml. Display Name: Tact. Link: https://github.com/Clujkeebs/tact. Author: Clujkeebs, https://github.com/Clujkeebs. Description: "MCP server that manages Claude Code: hands it your rules, skills, past lessons and a checked plan on every task, and learns from each finished run." Tick every checklist box except the last one
- [ ] Tell Tact what "grokbot" is (a link is enough): nothing verifiable was found, so it was not built from

## Agent work
- [x] Go starter in design_cli (stdlib only, compiled in a test)
- [x] Rust starter in design_cli (cargo is available; same shape as the go starter)
- [x] Run the fish completion in a test (parses with fish --no-execute and completes the right words; skips where fish is absent)
- [x] Context across apps and CLIs: start returns a handoff when another client left work open on the project (memory, rules and checkpoints were already shared per account)
- [x] Permission modes in start: plan only, ask first, full auto (said in the request)
- [ ] Redesign the template library ("designs and templates are still bad")
- [x] Rewrite the homepage around an editable prompt preview with examples, tailored checks and a handoff to the optimizer
- [ ] Ads: wire up the X ads plan in ADS_PLAYBOOK.md once you approve a budget
- [ ] B2B: a team plan with shared rules, skills and memory across seats
- [x] Growth on X: posts drafted and approved (drafts/2026-12-17-posts.md)
- [x] Start: stop matching the ui.pagination skill and a test-count metric for "list on ..." requests
