# Put You At

A daily browser game: place your friends on a 0–100 line and send one link to
the group chat. `SPEC.md` is the source of truth for product, design and
architecture. Read the relevant section before changing anything.

## Standing rules

- The secrecy rule (`SPEC.md`, "The secrecy rule") outranks every other requirement.
- Never invent players, answers, averages, activity or testimonials, including in demos that could be deployed.
- Run all Python with `uv`. Never call `pip` or a bare `python`.
- Write the test first for scoring, day rollover, secrecy and seat claims.
- Check every screen at 360, 390 and 768 px wide, with reduced motion on and off.
- Do not add features, dependencies or screens the spec does not name. Propose them instead.
- Keep secrets in Wrangler, never in the repository.
- If the spec is silent or contradicts itself, ask the owner instead of guessing.

## Milestones

Build in order and stop at each gate. Do not start a milestone until the owner
has approved the one before it. Milestone 1 is approved by the owner on their phone.

**Current: milestone 3, built. Waiting for its first deploy and the three-chat gate.** Milestones 1 and 2 were approved on December 26, 2026.

## Definition of done

A milestone is done when its checks in `SPEC.md` pass in CI and it runs on a
preview link. Report any check that needs a real device or real people as
unverified until the owner confirms it.

## Commands

| Command | Does |
| --- | --- |
| `pnpm install` | Install |
| `pnpm dev` | Run locally |
| `pnpm typecheck` | Type check |
| `pnpm test` | Unit and API tests. The API tests use Cloudflare's local D1 |
| `pnpm e2e` | Browser tests against the real Worker and a fresh local database, at 360, 390 and 768 px, with reduced motion on and off |
| `pnpm dev:api` | Run the Worker, API and built site locally. First run the setup below |
| `pnpm db:generate` | Write a migration after changing `schema.ts` |
| `pnpm build` | Production build |

Local API setup, once:

```bash
cp .dev.vars.example .dev.vars
pnpm build && pnpm db:migrate
node db/seed.ts 2026-12-28 60 --drafts > seed.local.sql
pnpm exec wrangler d1 execute putyouat --local --file seed.local.sql
```

`@playwright/test` is pinned to the version whose browser is preinstalled in Claude Code cloud sessions. Change both together.

## Deploying

The **Deploy** workflow on GitHub is run by hand. It needs the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and at least one question marked `approved`.

## Code map

- `packages/shared`: pure rules (scoring, day and coat, name spacing, name checks, message text).
- `packages/shared/src/round.ts`: `viewRound` is the secrecy rule. Every crew response goes through it; never return a placement or another person's answer any other way.
- `packages/shared/src/api.ts`: Zod bodies, imported as `@putyouat/shared/api` so Zod stays out of the site until it is needed.
- `apps/worker/src/crews.ts`: every crew query, keyed by crew ID.
- `apps/worker/src/retry.ts`: `once` makes a write safe to repeat. A new write must save its key in the same batch as its changes.
- `apps/worker/src/deletion.ts`: removes a player. Any new table that refers to a player must be added here and to its test.
- `apps/worker/src/limits.ts`: rate limits. `RATE_LIMITS=off` is for local browser tests only.
- `apps/worker/src/pages.ts` and `draw.ts`: link previews. They only read, and never show a value.
- `apps/web/src/Crew.tsx`: joining, reveals, placing and the crew page, in that order.
- `apps/web/src/Placer.tsx`: dragging. It writes to the page directly; do not move marker positions into React state.
- `content/questions.json`: starter questions, all approved by the owner on December 26, 2026. New ones start as `draft`.
