# Contributing

Thanks for helping. Bug reports, fixes, new skills and docs are all welcome.

## Suggest a workflow or report a bug

[Propose a workflow template](https://github.com/Clujkeebs/tact/issues/new?template=workflow.yml) or [report a reproducible bug](https://github.com/Clujkeebs/tact/issues/new?template=bug.yml).
Describe a fictional example, the intended outcome, the check that would prove it, minimum permissions and when to stop. These are suggestions for review. No issue installs a template or authorizes execution.

[Suggest a real site](https://github.com/Clujkeebs/tact/issues/new?template=reference.yml) with a first-party URL, original dated observations and any known rights information. Maintainers [review the source](docs/reference-review.md) before any inclusion. No attachments.

Review the title and every answer before submitting. Your GitHub identity and anything you post are public. Never include private prompts, workspace content, logs, keys, customer data or attachments. Report security problems privately via [SECURITY.md](SECURITY.md). The pull request licence below applies to code contributions.

## Before you start

- Run it locally: see [SELF_HOSTING.md](SELF_HOSTING.md). It needs no database and no account.
- For anything bigger than a small fix, open an issue first so we can agree on the approach.

## Making a change

```bash
npm install
npm run typecheck
npm run lint
npm test
```

All three must pass. Add a test for each behaviour you change: the suite in `tests/` uses Vitest and a temporary local store, so it needs no services.

- Keep a pull request to one change, with a description of what it fixes and how you checked it.
- New built-in skills go in `src/lib/agent/skills-*.ts`. Each needs a `when`, steps and a check a person can run.
- Never commit secrets, API keys, `.env.local` or anything under `.data/`.

## Licence of contributions

Tact is under the [Functional Source License](LICENSE.md). By opening a pull request you agree that your contribution is offered under the same licence.

## Security problems

Don't open a public issue. See [SECURITY.md](SECURITY.md).

### Offer permission for a site capture

Use the existing real-site form. In the rights field, identify the page you control,
link public terms allowing Tact to capture and display the page at phone and desktop
sizes, and list the credit and exclusions. No uploads. Maintainers review the terms
and both views before publishing. Without permission the site can still be considered
for a link and original notes.
