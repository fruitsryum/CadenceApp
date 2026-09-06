# PROJECT.md — cut material, 6 Sep 2026

Cut from `g:/SoftwareDev/CadenceApp/.claude/PROJECT.md` during a `/tighten` pass because nothing
in the repo supports it. Nothing here is lost: pull any entry back if it turns out to be right.

## 1. "Next nudge never in the past" described as untested

**Cut, verbatim:**

> "Next nudge never in the past" is a spec claim without a dedicated test yet.

**Section:** `## Tests and coverage`, the *Test file conventions* row.

**Why:** refuted by the tests. `src/engine/__tests__/schedule-and-due.test.ts:287` is a dedicated
test — `it('then nextNudgeAt is never in the past, shouldNudge means "now", and null only when
none/done/quiet', ...)` — whose line 291 asserts `s.nextNudgeAt === null || s.nextNudgeAt >= now`
inside a fast-check property, and `feedback-and-actions.test.ts:357` asserts the same across five
explicit states. `.claude/docs/GUIDELINES.md` §2 already listed "next nudge never in the past"
among the engine's property tests. The row now carries the invariant with both citations.
