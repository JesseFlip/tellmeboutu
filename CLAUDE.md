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

**Current: milestone 1, planned and not started.**

## Definition of done

A milestone is done when its checks in `SPEC.md` pass in CI and it runs on a
preview link. Report any check that needs a real device or real people as
unverified until the owner confirms it.

## Commands

None yet. Add each command here when it exists and has been run.
