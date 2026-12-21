# Conversion and licensing review draft

## What can ship today

The repository is source-available. LICENSE.md restricts competing use and
grants Apache 2.0 for the applicable version on its second anniversary.
CONTRIBUTING.md offers contributions under the same license, without an
explicit assignment of rights. The release history contains five commit
author labels, three touching src/lib/agent. These counts do not prove
ownership. Verify contributor agreements and employer rights before any
license change. No license or entitlement change is proposed for existing code.

* Keep the MCP runtime, bin/tact.mjs and agent logic under current terms.
  The CLI uses Tact endpoints. It is not a clean standalone distribution.
* THIRD_PARTY.md and src/data/imported-skills.json identify 3,098 imported
  records with Apache-2.0, MIT or BSD labels. The labels alone do not
  establish exact redistribution terms. Exclude these records, the template
  gallery, photos, icons, fonts and generated files from the candidate.
* package-lock.json contains 12 direct runtime dependencies. The
  parse-cache-control 1.0.1 entry lacks a license field. Check its exact
  tarball and the full dependency closure before any redistribution.
  Existing public/fonts/licenses notices are not permission for all assets.

## Proposed open candidate, pending approval

Start a clean, dependency-free brief interchange schema with fields for
audience, intended action, assumptions, checks and observed results. Write
fresh synthetic valid and invalid examples. Never copy Tact implementation,
customer content or imported assets. A user should be able to validate
a brief offline without a service account. A separate license decision is
required before distribution. This document grants no additional rights.

Hosted Free includes account features and memory today. Keep those available.
Pro and Builder sell higher quotas and limits. Future paid value could include
managed team sync, longer history, maintained integrations, team approval
policies and support. Treat these as proposals and preserve existing access.

## Small acquisition experiment

Test the result-first README against the existing introduction with two
opted-in groups in isolated demos. Give each the same fictional task. Count
one activation per participant when a first distinct, retained run has a
successful finish with qualifying reported evidence and the reviewer sees
the requested artifact work. Use hasRecordedEvidence as a filter, never as
independent verification. A repeat requires a second distinct successful
run on another day within seven days. Count each run once. Exclude duplicate
finishes, staff, test traffic and self-hosted sessions from hosted measures.

Compare activation per eligible participant and repeat per activated
participant after both cohorts have seven days. Keep aggregate tallies only,
suppress small cells and report missing follow-ups explicitly. No prompts,
emails, IDs, tracking links, cookies or new instrumentation. Stop if the
changes encourage oversharing or false completions. Revert the copy on harm.
No test has been run on visitors and there is no attribution claim.

## Before releasing an open artifact

1. Inventory every file, source revision, author, copyright and rights basis.
2. Obtain a written license choice and contributor clearance from rights holders.
3. Check the exact archive, notices, trademarks and dependency inventory.
4. Validate sample fixtures offline, run secret checks and record the digest.
5. Require separate approval for publication, any listing and any measurement.
