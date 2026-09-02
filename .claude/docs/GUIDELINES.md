# Guidelines

How this app gets built. Loaded into every Claude session via `.claude/CLAUDE.md`. Principles change rarely; status and next steps live in `.claude/docs/REVIEW.md` and `.claude/CLAUDE.md` instead.

## 1. Product principles

1. **The laundry moment is the north star.** A nudge that is right *and* welcome. Every feature exists to earn the right to send that notification. When in doubt, ask "does this make a nudge more right or more welcome?"
2. **Logging must cost one tap.** Never a confirmation dialog; offer Undo instead. The completion log is the training data, and friction rots it.
3. **Quiet by default.** At most one inline hint at a time, never a dialog for a suggestion, never stacked prompts. At most three individual nudges per morning, then a digest. Repeat nudges back off and go quiet; they never escalate. No app-icon badge. Carol's rule: don't inundate people with micro-tasks, in the app or in questions to her.
4. **Honest confidence.** Copy hedges when the estimate is thin ("Been about 9 days — laundry?") and states only when the evidence is strong ("Laundry day"). Percentages stay behind "Show the numbers." Never assert on thin data; Todoist retired Smart Schedule for exactly that.
5. **Explain, don't decorate.** Every nudge can show its work in one sentence. Structural devices (sections, numbers, pills) must encode something true about the content.
6. **Learned, not locked.** No fixed calendar schedules in v1. A seed is a starting guess that fades out; "Not yet" teaches slower; doing it early teaches faster; doing it when asked confirms; Skip restarts the cycle without teaching anything.
7. **No AI at runtime, no server, no accounts.** Authored data (templates, aliases, copy) beats inference wherever a human-written list will do. Everything works on a plane. The data model stays sync-ready for household sharing later.
8. **Don't overwhelm.** Today shows only what is due; the inventory lives in Tasks; empty sections hide; long sections collapse to counts. "All caught up" is the normal resting state.
9. **Never fake data.** No sample completions, no invented history, nothing fabricated into the engine (build `creditAt` only with `completionFromNudge`).
10. **Be honest about the market.** Two indie apps already learn intervals from history. Never claim "no app does this." The wedge is the bundle: learned tasks inside a real to-do list, hedged copy, explanation, and the engine's specific properties.
11. **Cue-less chores are the showcase.** Filters, sheets, plants, car, calls, bills, refills. An overflowing hamper beats any estimate.

## 2. Engineering conventions

- **The engine is pure.** `src/engine/` never calls `Date.now`, `Math.random`, or `new Date`; every time-dependent function takes `now`. Deterministic, no mutation of inputs, JSON-safe outputs. Built test-first from `.claude/docs/engine-spec.md` (including the skip addendum); the spec's numbers are pinned by tests computed from `DEFAULT_TUNING`, not hard-coded.
- **One clock.** `src/services/clock.ts` is the only file that reads the system time. The scheduler reads it once per run. Dev builds carry a time-travel offset.
- **The log is the truth.** Completion and nudge-event tables are append-only. Deletion and undo are tombstones. No row is ever physically deleted. Engine output is recomputed, never cached; the only persisted derived state is what was handed to the OS (`nudge_registrations`).
- **Ids and rows.** UUID v7 generated from the clock; `device_id` on every user-data row; `updated_at` on tasks; absolute times everywhere (no "for N ms").
- **Data layer.** Raw expo-sqlite behind a five-method `SqlDb` interface and hand-written repositories; no ORM. Migrations are numbered TypeScript functions tracked by `PRAGMA user_version`, forward-only, never edited once shipped, guarded by a schema-snapshot test.
- **State.** One Zustand store. Every mutation lives in `src/store/actions.ts` and does three things in order: write SQLite in a transaction, patch the store, run the scheduler. Screens read the store and call actions; they never import sqlite or notifications.
- **Scheduler.** One idempotent function: read the clock once, settle fired nudges, fold feedback, call the engine per task, snap to the check-in slot, build the plan (rung 0 plus up to two follow-ups per task, budget 60, weekly catch-all, three-per-morning cap), diff against the OS, register the difference. Running it twice makes no OS calls the second time.
- **Notifications.** Local only. Deterministic identifiers. Done opens the app in v1; Not yet and Snooze are background actions. Never request exact alarms. Never the time-sensitive entitlement (free signing cannot grant it).
- **Copy.** All user-facing strings live in `src/copy/`, keyed by tier and situation, so the adaptive copy table in the brief is the code. Cadence is never "I".
- **Tests.** Jest via `npm test`. Engine: the spec's scenarios plus property tests (due score monotone in time, next nudge never in the past, one outlier moves a weekly estimate under 1%, order-independence). Repositories: real SQLite in Node against fresh migrations. Scheduler: fake clock, fake ids, fake notification port.
- **Repo hygiene.** LF line endings (`.gitattributes`). Generated `ios/` and `android/` are never committed; every native tweak is a config plugin. Expo SDK 57: read the versioned docs (see `.claude/AGENTS.md`) before writing platform code. Commits are authored as Carol (repo-local git config); nothing is pushed without a remote she set up.
- **Name.** The working title is not final and collides on the App Store. Don't bake it into user-facing copy or the bundle identifier until Carol picks a name.

## 3. Working with Carol

- **Ask at forks, with a recommendation.** When there is a real product choice or an opportunity she might not have seen, ask; put the recommended option first. Batch questions (at most four at a time) rather than trickling them.
- **Record decisions, don't reopen them.** Decisions live in the design brief and `.claude/docs/REVIEW.md`. If something already decided seems wrong, say why once and let her decide.
- **Keep the brief in sync.** When the design changes, update the published brief and `.claude/docs/REVIEW.md` in the same session.
- **Start of session:** read `.claude/docs/REVIEW.md` for her answers and the checklist, then `.claude/CLAUDE.md` for status, then continue from "next step."
- **Offer feature ideas** when they arise, tiered (v1 / v2 / later / reject) with a one-line why.
- **Report honestly.** If tests fail, say so with the output. If something was skipped, say that. If a claim (market, platform, pricing) is unverified, label it.
