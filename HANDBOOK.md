# Handbook

Everything a developer needs to carry this project forward without any AI assistant in the loop.
Regenerated 7 December 2026 on top of commit `2c66683`, and committed the same day with that day's
work (§5). Every command below was run while it was written; each carries its result and that date.

---

## 1. What this is

A to-do and reminder app for phones whose recurring tasks **learn their own cadence**. You never
type "every 14 days". You tap Done when you do the thing, and the app infers from that log how
often it really happens, then nudges you when it is probably due, in copy that hedges when the
evidence is thin: *"Been about 9 days — laundry?"* One-off to-dos with a real due date sit in the
same list and skip the inference entirely.

It is built for a household of three people: Carol, who writes the code; her brother, who
originated the idea and owns the template catalogue, the aliases and the nudge copy; and Carol's
boyfriend, the first daily user on Android. It is local-only — no server, no accounts, no
analytics, no machine-learning model. Design began 1 September 2026; the engine was finished
2 September.

"Cadence" is a **working title** and it collides badly on the App Store. It has not been replaced
yet. See §5 and §8.

---

## 2. If you only read one page

1. **`npm run check` is the gate.** Typecheck, then lint, then tests. It must be green before a
   commit. It was green on 7 December 2026.
2. **The engine is the product, and it is the only real code.** `src/engine/tempo.ts` (622 lines)
   with 313 tests across seven suites and 100% coverage. Nothing else in `src/` is real yet.
3. **The engine is pure and must stay pure.** It never calls `Date.now`, `Math.random` or
   `new Date`; every time-dependent function takes `now` as an argument. That is what makes any
   completion log replayable and the whole thing testable.
4. **`.claude/docs/engine-spec.md` is the contract — and since 7 December it is ahead of the
   code.** Three decided changes (a new merge window, a seed-trust rule, a `RangeError` for a
   non-finite `now`) are written into it and marked **"decided 7 Dec, not yet built"**. Everything
   not so marked describes the code as it is. Build those three test-first, then remove the marks.
5. **The numbers in the tests are literals on purpose.** Change one tunable and between 2 and 26
   tests go red (measured 11 September 2026 across all fifteen). That is the design: a tuning
   change must fail loudly, then you update the spec's worked numbers and the literals together.
6. **Never run `npm audit fix --force`.** It downgrades `expo` from 57 to 46. §8, problem 2, has
   what the remaining security alerts are; only one of them reaches the app.
7. **Nothing here has ever been built for a phone.** No native build, no `eas.json`, no store
   listing, no device install — by choice. The engine is proven by tests alone.
8. **Read the versioned Expo docs before writing platform code**:
   `https://docs.expo.dev/versions/v57.0.0/` for the exact module. The engine needs none of this.
9. **Generated `ios/` and `android/` are never committed.** Every native tweak is an Expo config
   plugin in `app.json`.
10. **Every decision lives in `.claude/docs/REVIEW.md` with its reason, and nothing ambiguous is
    decided silently.** Carol's standing rule (7 December): any choice with more than one
    reasonable answer is hers, code choices included. Write it into REVIEW.md as a question with a
    recommendation and wait; §6 lists what is decided and what is open.

---

## 3. Run it, test it, ship it

All results below are from 7 December 2026 on Windows 10, Node v24.18.0, npm 10.5.0.

| Command | What it does | Result, 7 Dec 2026 |
|---|---|---|
| `npm install` | Installs dependencies | Succeeded ("up to date, audited 1042 packages"); leaves `package.json` and `package-lock.json` unchanged. After the 7 December lockfile update it prints "40 vulnerabilities (35 moderate, 5 high)" — no critical — and suggests `npm audit fix --force`: **do not run that** (§8, problem 2). npm counts each dependency path, so its numbers run higher than GitHub's alert count. |
| `npm run typecheck` | `tsc --noEmit` | **Pass** — exit 0, no output |
| `npm run lint` | `expo lint` | **Pass** — exit 0, no findings |
| `npm test` | Jest, all engine suites | **Pass** — 7 suites, 313 tests, ~1.9 s |
| `npm run check` | typecheck → lint → test, the gate | **Pass** — 7 suites, 313 tests |
| `npm test -- --coverage` | Coverage report | **Pass** — 100% statements, branches, functions and lines. Writes a gitignored `coverage/` directory. |

Node 22.13 or newer is required (`engines` in `package.json`). CI uses Node 22; this machine runs
Node 24 and both work.

**Commands that do not terminate** — *not run while writing this*:

| Command | What it does | How to stop it |
|---|---|---|
| `npx expo start` | Metro dev server on port 8081; press `a`, `i` or `w` to open a platform | `Ctrl+C` |
| `npm run web` / `npm run android` / `npm run ios` | The same server, opening straight onto one platform | `Ctrl+C` |

Port 8081 is Expo's default and is pinned nowhere in the repo.

**Continuous integration.** `.github/workflows/check.yml` runs `npm ci` then `npm run check` on
every pull request and every push to `main`. Its last run, on the push of 7 December 2026, passed.
There is exactly one definition of the gate — `package.json` — so CI and your machine cannot
drift apart.

**Building and shipping: nothing is configured, deliberately.** There is no `eas.json`, no native
build, no store listing, no release process. When that starts, three things must happen first, in
this order: pick the real name (§5), set the bundle identifier (decided: `com.tran.<name>`, §6),
and write the Expo config plugin that strips the push-notification entitlement so free Apple
signing works. Nothing in the repo does any of this yet.

**Accounts and keys needed:** none, today. Everything above runs offline on a clone. GitHub push
access is needed to contribute; the GitHub CLI (`gh`) is how the Dependabot pull requests in §8
were listed. An Apple Developer account ($99/year) is needed only for TestFlight, which the
founders have deliberately not bought yet.

---

## 4. How it is put together

```
src/engine/          The whole product, today. Pure TypeScript, no I/O, no clock.
  tempo.ts           622 lines: the cadence-inference engine, "Tempo".
  __tests__/         7 suites, 2,814 lines, 313 tests, 100% coverage.
src/app/             expo-router: a file here is a route.
  _layout.tsx        Theme provider and the tab bar.
  index.tsx          "Today" — a placeholder.
  tasks.tsx          "Tasks" — a placeholder.
src/components/      app-tabs (native tabs), app-tabs.web, themed-text, themed-view.
src/constants/       theme.ts — colours, spacing, fonts.
src/hooks/           Colour-scheme and theme hooks.
src/types/           css.d.ts, so `tsc` can see the CSS side-effect import.
.claude/docs/        The specification, guidelines, decisions, future ideas, research notes.
.github/workflows/   check.yml — the CI gate.
app.json             Expo config: name, slug, URL scheme, icons, plugins.
```

**The entry point** is `src/app/_layout.tsx`, reached through `expo-router/entry` (the `main`
field in `package.json`). Routes are files under `src/app/`.

**How data is meant to move** — this is the design, and only the engine exists:

```
  Done taps  ──►  completion log (SQLite, append-only)
                      │
                      ▼
              src/engine/tempo.ts        ◄── EXISTS (three decided changes not yet built)
              getSchedule(task, log, feedback, now)
                      │  returns: interval, confidence, due score, next nudge time
                      ▼
              the scheduler               ◄── NOT BUILT
              reads the clock once, settles every nudge that fired,
              snaps each to the check-in slot, hands a plan to the OS
                      │
                      ▼
              local notifications ──► Done / Not yet / Snooze ──► back into the log
```

**Deliberately absent, and named in the conventions so you build to them** (see §7):
`src/services/clock.ts`, `src/db/`, `src/store/`, `src/copy/`. Do not invent different homes for
these; the conventions were chosen for reasons.

**The three files a change most often touches.** An engine change is always a change to all
three, in the same commit: `src/engine/tempo.ts`, `.claude/docs/engine-spec.md`, and the matching
suite in `src/engine/__tests__/`.

**The engine's shape, in one paragraph.** A task's completions are clustered into *sessions* (taps
within a window count as one doing). The gaps between sessions give a **median** interval — robust,
so a single six-week lapse cannot move a weekly estimate — and a robust spread. A new task borrows
a *seed* guess that fades to nothing by the twelfth real gap. The nudge fires half a "wobble" past
the typical gap. A completion made from a nudge is credited at the instant the nudge claimed the
task was due, not at the tap, which is what stops a compliant user's estimate drifting later
forever. `.claude/docs/engine-spec.md` §4 has the formulas.

---

## 5. Where things stand — 7 December 2026

**Done.**
- The engine, complete against its spec as it stood until 7 December, including skip events.
  313 tests, 100% coverage.
- Tooling: strict TypeScript, ESLint, the `check` gate, CI on every PR and push.
- The Expo starter template has been stripped out; the two tabs are deliberate placeholders.
- Private GitHub repo `fruitsryum/CadenceApp`, branch `main`, Dependabot on.
- 27 commits; the last, `2c66683` on 7 December 2026, added the answer page and the
  never-assume-ambiguity rule.
- On 7 December Carol answered most of the review sheet's section I and G5 (listed in §6); the
  answers are applied to REVIEW.md, the spec, GUIDELINES, FUTURE.md and the design brief.

**Committed 7 December, after `2c66683`:** this file and the applied answers (REVIEW.md,
engine-spec.md, GUIDELINES.md, FUTURE.md, CLAUDE.md, PROJECT.md, `answer-page.html`, the new
`.claude/docs/research/dependabot-triage-2026-12-07.md`), then a separate lockfile-only commit
with the security updates (§8, problem 2). Run `git log` yourself before trusting this.

**Half-done.**
- **Three engine changes are decided and specified but not built** (REVIEW.md I2, I3, G5): the
  merge window from the 75th percentile of raw gaps (and from the seed while there are fewer than
  four), dropping a seed the data contradicts by more than 2.5×, and a `RangeError` for a
  non-finite `now`. Each is marked in `engine-spec.md`, with the tests to add listed before
  scenario 33. I2's last three details were settled on 7 December (REVIEW.md K2). Done would be: each
  built test-first, the marks removed, the spec's worked numbers re-derived.
- **The screens.** `Today` and `Tasks` render a title and one line of text. Their real contents
  are fully specified in the design brief. Carol chose to mock four screens first (Today, the
  notification, task detail, first run) and build after; the mockups wait on her brother's
  answers (REVIEW.md J, B, I6, I11).
- **The name.** Two rounds of candidates are checked against both app stores and the `.app`/`.com`
  registries (REVIEW.md B1). **Two are clean on both storefronts and both domains: Oftish and About
  Due**; the choice between them is taste. None is chosen. Done would be: a name picked, a
  trademark search at <https://tmsearch.uspto.gov>, and `app.json`'s `name`, `slug` and `scheme`
  plus `package.json`'s `name` changed before the first device build.
- **Dependabot pull requests.** #1, #2, #3 and #5 are superseded by the 7 December lockfile update
  and should close themselves (unverified until they do); #4 (zod 4 + Expo SDK 58) fails CI and
  stays open, unmerged (§8, problem 2).

**Not started.** Everything in v1 after the engine: the clock, ids, the backtest harness, the
SQLite data layer and migrations, the scheduler, every real screen, notifications, export/import.

**The next step**, per the review sheet's "Next, in order" (7 December): Carol invites her
brother to answer Part 1 of the questions; she answers K4 (whether the engine changes wait for the
designs); then the four-screen mockups;
then v1 in this order — `src/services/clock.ts`, UUID v7 ids, the backtest harness, the three
decided engine changes, SQLite repositories and forward-only migrations, the scheduler, the
screens. No code task in the repo is marked TODO or FIXME.

---

## 6. Decisions and why

D1–D9 were taken 1 September, G1–G4 and D on 2 September, B answers on 3 September, and I and G5
on 7 December. **D1–D9 live in the published design brief, a web page outside this repository**
(linked in §9) — they are summarised here because a clone alone would otherwise lose them.

| # | Decision | Why |
|---|---|---|
| D1 | One daily check-in time. Every learned nudge snaps to a slot (how, see I4). | Predictable, batches nudges for free, never wakes anyone. One badly timed nudge gets an app muted at the OS level, and nothing recovers from that. |
| D2 | Nudge, then +1 day, +3 days, then quiet, plus a weekly "it's been quiet" catch-all. | Without a server the list handed to the phone is the whole product while the app is closed. Three rungs keep it alive without nagging. |
| D3 | **Done** on a notification opens the app; Not yet and Snooze run in the background. | A background button does not reach app code when the app has been killed. A lost *Done* is corrupt training data; a lost *Not yet* is nothing. |
| D4 | At most three individual nudges per morning, then one digest. | Returning from a two-week trip must not produce a burst. |
| D5 | Pay Apple the $99 only when the brother wants the app daily. | TestFlight is the first thing in the plan that genuinely needs it; nothing in v1 development does. |
| D6 | First run is a template multi-select with "when did you last do it?" chips. **Never fake completions.** | Four live tasks with correct anchors in twenty seconds. Sample data would teach the engine invented rhythms. |
| D7 | A one-tap "early / on time / late" rating, dogfood builds only. | A completion twenty hours after a nudge is ambiguous; without ratings the headline metric cannot tell an engine problem from slow logging. |
| D8 | A private GitHub repo, immediately. | The MacBook cannot build anything without a remote. *Done 3 September.* |
| D9 | No fixed calendar schedules ("every Tuesday") in v1. | v1 is the only window to find out whether learned cadence alone is enough. A lock-cadence flag waits for a tester to ask. |
| — | Pulled into v1 on 1 Sept: Skip this cycle, Areas/tags, Bulk log, an Android widget. | Each was small and wanted. Later reshaped: the widget is "v1 if time allows" and display-only (I8); Bulk log became a conditional long-press (I12). |
| — | The engine thinks in continuous days; the UI speaks human units ("weekly", "about a month"). | The maths must not leak into the copy. |
| D / G2 | Today shows at most three "Now" rows with "and N more"; "Coming up" is a count that expands; Tasks is grouped by Area; one "Next up: plants, around Thursday" line under "All caught up". (The "groups collapsed" default was changed by I12.) | Carol's concern that a long list is discouraging. The inventory stays one tap away — only what Today shows *at rest* changed. |
| D-dup | Duplicate names get one quiet inline hint while typing, never a dialog, plus "Merge into…" in Edit. Authored aliases and plain word matching; no AI at runtime. | Two tasks for one chore each see half the completions and learn a cadence twice as long as the truth. |
| G1 | **Snooze teaches the engine nothing**; only "Not yet" stretches the estimate (+15%, capped at 2×). | Simulated: snoozing one day per cycle drifted a weekly estimate to 10.75 days after 24 cycles. A snooze means "yes, but not now". The code was renamed to match: `notYetSinceCompletion`, `stretchPerNotYet`, action `'notYet'`. |
| G3 | The three-per-morning cap, the digest and the snooze presets are all v1. | The cap is what makes "at most three reminders a day" true from the first build. |
| G4 | Tooling clean-up done before the data layer. | Type-check had never run against the tests. |
| G5 | The backtest harness is the first piece of v1; the engine throws `RangeError` on a non-finite `now`; migration 001 has an append-only `nudge_ratings` table. (7 Dec) | The harness is also the Stats screen's prediction-error metric; a `NaN` clock should fail loudly, not propagate; D7's ratings had no table. |
| I1 | A Done counts as "from a nudge" by **state, not surface**: any Done while the cycle has a delivered nudge (or is due), before the next check-in, is credited at expected-due, whichever button or row was tapped. (7 Dec) | Done on the 9:00 notification opens the app, and the laundry gets done at 19:00 from the Today row. Counting that as self-started drifts a weekly task to 11 days in 24 cycles. |
| I2 | The merge window comes from the **75th percentile** of raw gaps, and from the seed while there are fewer than four. *Specified, not built.* (7 Dec) | With the median, Saturday-plus-Sunday laundry learned "every 3.5 days" and per-load logging "every 0.83 days" — the one real engine weakness found. |
| I3 | A new tunable, `seedTrustRatio` 2.5: once a real gap exists, a seed the data contradicts by more than 2.5× leaves the interval blend; the Why card offers "Update the guess?". *Not built.* (7 Dec) | A "weekly" guess on a quarterly chore otherwise produced five false nudges a cycle for two cycles. |
| I4 | Snapping picks the earliest check-in slot at or after expected-due minus half the tolerance, not the first after the ideal nudge. (7 Dec) | Forward-only snapping nudged a daily task every other day and every-2-days plants every third. |
| I7 | First run asks "When do you usually get to chores? Mornings / Evenings / Weekends" (9:00, 18:30, or Saturday 10:00 with chore-day snapping, pulled from v1.1 into v1); Snooze on a notification is task-relative (weekly or slower: this weekend; daily: tonight). (7 Dec) | At 9:00 on a weekday nobody has done the laundry, so the honest reply is always "later", and a daily snoozer was nagged more than someone who ignored the app. |
| I8 | The Android widget, if it ships, is display-only; a tap opens Today. Tap-to-log moves to the v1.1 spike. (7 Dec) | A widget tap on a killed app may take the same lossy background path D3 rejected. |
| I9 | "Still on your list?" rides on any digest and the weekly catch-all, plus at most one low-priority notification per task per week, trimmed first. (7 Dec) | As "digest only" it could reach nobody: a digest exists only when four nudges collide. |
| I10 | First-run chips add "A few days ago", rename Skip to "Can't remember"; if more than three picks are already due, the last step says so and only the top three notify the first morning. (7 Dec) | Otherwise a new user's first notification is a buttonless digest. |
| I12 | Task groups start expanded and collapse once a group passes six tasks or the list passes twenty, remembering each collapse; Bulk log becomes a long-press "Log several as done earlier…" only if the log-only week shows backdated batches, else v1.1. (7 Dec) | Eight tasks in four collapsed groups showed no task names at all; Today's row circles already log several at once. |
| I13 | No due-score bar on rows until the Today mockup decides it; rows carry the status line only. (7 Dec) | The bar reads as "100%, overdue" on the morning a nudge fires. |
| B2 | Bundle identifier derived from Carol's surname and the name: `com.tran.<name>`, once B1 is picked. (7 Dec) | Changing it later means everyone reinstalls and loses data. |
| B6 / B9 | The boyfriend's phone is a Pixel 10, probably Android 17; each person expects about 40 tasks. (7 Dec) | Android 13+ needs the runtime notification permission; 40 is the threshold where Tasks needs search (K3). |
| B12 | Sub-daily tasks (medication twice a day) are out of v1, probably for good. | Session clustering merges same-day taps, so twice a day would be learned as once a day. |
| B13 | Diagnostics exports are exchanged by hand (AirDrop, WhatsApp) through dogfood. | Accounts and a backend are weeks of work and a security surface, against the no-server principle. |
| B15/B16 | Apple account in Carol Tran's name; the app is a household tool for now. | Individual enrollment is fastest; "household tool" sets when the $99 is paid. |
| B17/B18 | A household picks its own shape; per-task ownership with several owners is v2; "everyone signs off before it counts" is a per-task setting, **off by default**. | Shared completions union into one log, so a shared task learns the household's cadence whoever did it. Build the v1 completion row so an owner and an actor can be added later. |
| B19 | `LICENSE` stays "all rights reserved". | Keeps every option open while private; the production dependency tree is all permissive, so nothing forces a choice. |
| I5 | After two skips in a row, one inline hint, "Pause until spring?" (never a dialog); a paused task registers nothing; resuming writes a skip at the resume instant. (7 Dec, after first being marked for discussion) | A weekly lawn task skipped all winter otherwise costs 25 nudges and 25 skips, and on resume the October completion would make it instantly due. |
| K2 | The I2 window's details: with fewer than four raw gaps and no seed, the 4 h floor; the 75th percentile by linear interpolation (PERCENTILE.INC); no 36 h ceiling for slow tasks unless dogfood shows Saturday/Sunday pairs more than 24 h apart. (7 Dec) | Keeps today's behaviour where there is no evidence, moves smoothly as gaps arrive, and changes the rule once, on evidence. |
| K3 | Tasks gets a filter-as-you-type field in v1. (7 Dec) | Each person expects about 40 tasks, exactly where the brief said search should be revisited. |
| K1 | Twelve Dependabot alerts, and three more that only `npm audit` listed (cross-spawn, ws, source-map-js), fixed by one local `npm update` inside existing version ranges; the four Expo-pinned alerts wait for Expo. (7 Dec) | Clears the critical and every fixable high with a lockfile-only change the gate can verify; forcing majors under Expo could break a device build the gate never runs. One local commit instead of four pull-request merges avoids lockfile conflicts between them. |
| 6 Sep | Commits are authored `fruitsryum`, set repo-locally. | It matches the GitHub account that owns the repo. The machine's global git identity belongs to someone else — leave it alone. |
| 7 Dec | **Never assume an ambiguity**: every choice with more than one reasonable answer goes to Carol as a written question with a recommendation; work that does not depend on it carries on. | Carol does not want choices made on her behalf. (GUIDELINES §3.) |

**Still open**, by number in the review sheet: **B1** (the name) — blocks the first device build;
**B3–B5, B8, B10, B11** (product shape, some with a recommendation awaiting confirmation); **I6** (the button labels: "Too soon / Later"
recommended); **I11** (learn before building: a two-week text-message test); **J** (mock the
screens first, and with what tool); **K4** (whether the three engine changes wait for the
designs). Questions marked "Part 1" on the answer page
are the brother's as well as Carol's.

---

## 7. Rules of the house

Each rule with its reason, because a rule without one gets argued away by the next person.

**The engine (`src/engine/`), which exists:**

- **It is pure.** No `Date.now`, no `Math.random`, no `new Date`. Every time-dependent function
  takes `now`. Inputs are never mutated; outputs are JSON-safe. *Why:* any exported log can be
  replayed through it, which makes backtesting and exhaustive testing possible at all.
- **Never fake data.** No sample completions, no invented history. Build a `creditAt` only with
  `completionFromNudge()`. *Why:* fabricated events become real training data and silently corrupt
  every estimate downstream.
- **The spec's worked numbers are literals in the tests on purpose.** *Why:* a tuning change must
  fail loudly rather than silently recompute itself into agreement.
- **Spec and code change in the same commit,** and a decided-but-unbuilt rule is marked as such in
  the spec. *Why:* the spec is the contract; an unmarked difference is indistinguishable from a bug.

**Conventions for the v1 code that does not exist yet — build to these:**

- **One clock.** `src/services/clock.ts` will be the only file that reads system time; the
  scheduler reads it once per run and passes that one value to every engine call. *Why:* two
  clock reads in one run produce two different answers, and tests need a fake clock.
- **The log is the truth.** Completion and nudge-event tables are append-only. Deletion and undo
  write tombstones; no row is ever physically deleted. *Why:* the log is the training data, and
  append-only rows make household sync a migration rather than a rewrite.
- **Migrations are forward-only,** numbered, never edited once shipped, guarded by a
  schema-snapshot test. *Why:* an edited migration means one phone's database no longer matches
  another's.
- **The scheduler settles every fired notification, in time order**, persists the *snapped* fire
  time it handed to the OS, and reads "due now" from `isDue`. *Why:* folding only the newest fired
  nudge under-counts and re-nudges immediately on open (engine-spec §7).
- **Parameterized SQL only.** The JSON import is the one untrusted input: validate it against a
  schema, cap its size, reject non-finite numbers and unknown kinds, and import in one
  transaction. *Why:* it is the only place a hostile or corrupt file reaches the database.
- **Recompute, never cache.** Engine output is derived on demand; the only persisted derived state
  is what was handed to the operating system. *Why:* a cache can disagree with the log, and then
  nobody knows which is right.
- **No deep-link handlers in v1.** *Why:* the one advisory that ships in the app is harmless only
  while nothing parses an untrusted URL (§8, problem 2).

**Repo-wide:**

- **Never `npm audit fix --force`.** *Why:* §8, problem 2.
- **`ios/` and `android/` are never committed.** Every native tweak is an Expo config plugin.
  *Why:* both machines run Expo's prebuild; committed native folders diverge immediately.
- **LF line endings,** enforced by `.gitattributes`. *Why:* the project spans Windows and macOS.
- **Read the versioned Expo docs before platform code.** *Why:* SDK 57 changed APIs; memory of
  earlier SDKs is wrong often enough to cost an afternoon.
- **The working title stays out of the bundle identifier and user-facing copy** until a name is
  picked. *Why:* a bundle identifier is effectively permanent.
- **Ask, don't assume.** A choice with more than one reasonable answer goes into REVIEW.md as a
  numbered question with a recommendation, recommended option first; the answer is recorded in
  the question's heading with its date. *Why:* Carol's rule, 7 December 2026.
- **`npm run check` is green before every commit.**

---

## 8. Known problems

1. **One suite-level Jest failure, seen once, not reproduced.** On 11 September the first run of
   `npm run check` reported "1 failed, 6 passed" with **204 tests passed and zero failures** — a
   whole suite never executed, while four other processes saturated the CPU. Every later run has
   been clean (most recently three on 7 December). Cause unknown; most likely a Jest worker dying
   under load. If a suite count drops with no assertion failures, re-run before believing it.

2. **Security alerts: every one is fixed or dismissed with a reason, and one fix is a vendored copy.** On
   7 December GitHub listed sixteen Dependabot alerts (1 critical, 4 high), all in packages Expo
   and its tools pull in. Triage: `.claude/docs/research/dependabot-triage-2026-12-07.md`.
   - **Fixed the same day (REVIEW.md K1):** twelve of them, plus three that only `npm audit`
     listed (cross-spawn, ws, source-map-js), by one `npm update` inside the version ranges the
     packages already allow — a lockfile-only commit, gate green. No critical remains; `npm audit`
     reports 40 (35 moderate, 5 high).
   - **8 December (REVIEW.md K5):** five new tooling alerts appeared. An in-range `npm update` and
     the Expo SDK 57 patch upgrade (`npx expo install --fix`, still SDK 57) cleared them along with
     `zod`, `glob` 13 and `uuid`; gate green, Android and iOS bundles export. `npm audit`: 34
     (31 moderate, 3 high, no critical).
   - **Later on 8 December (REVIEW.md K6):** `decode-uri-component`, the only one that reaches the
     app (`expo-router` → `query-string` 7), is the patched 0.5.1, copied as CommonJS into
     `vendor/decode-uri-component/` (upstream is ESM-only, and `query-string` 7 uses `require()`)
     and wired in by `package.json` (a `file:` dependency plus an override). Its test sits beside it.
     `minimatch` is forced to 11 under `@expo/fingerprint` by an override. Jest's `glob` 7 alert
     was dismissed on GitHub as tolerable risk (no fix exists that does not break Jest 29).
     `npm audit`: 23 moderate, no high, no critical.
   - **When moving to Expo SDK 58:** delete `vendor/decode-uri-component/`, its `file:` dependency
     and both overrides, then reinstall — `expo-router` 58.0.34 no longer uses `query-string`.
     Read the SDK 58 versioned docs first.
   - **Dependabot pull requests:** #1, #2, #3, #7 and #9 are superseded by the updates and should
     close themselves (unverified until they do). #4 and #8 move to Expo SDK 58 — #4 fails CI at
     `npm ci` because its lockfile is out of sync; neither is merged, since SDK 58 is a deliberate
     upgrade, not a Dependabot merge.
   - `npm audit fix --force` still offers to downgrade Expo to 46: never run it.

3. **Dependabot's own update runs sometimes fail in the Actions tab** (the latest, 1 December 2026,
   failed). They are Dependabot trying to produce upgrades; the `check` workflow is the one that
   matters, and its last run on `main` passed on 7 December.

4. **The name collides and is still in the code.** `app.json` carries `name: "CadenceApp"`,
   `slug: "CadenceApp"` and `scheme: "cadenceapp"`, and `package.json` is `cadenceapp`. The App
   Store already has several apps called Cadence, including a medication reminder marketed on
   almost this product's premise, and Cadence Design Systems holds the trademark. The slug and the
   URL scheme are as sticky as the bundle identifier once anything is published.

5. **A known hole in the snooze design, left open deliberately — with two mitigations someone
   still has to build.** G1 says a snooze teaches nothing. The case it gets wrong: someone whose
   true rhythm is nine days, who snoozes two days every cycle and taps **Done on the snoozed
   notification**, teaches the engine nothing ever, because a completion from a nudge is
   credited at the expected-due instant. Agreed mitigations, **not implemented**: put *Not yet*
   before *Later* on a snoozed notification, and count in the diagnostics export the nudge-driven
   completions that came from a snooze longer than a quarter of the task's interval. **Tripwire:**
   past a quarter of nudge-driven completions over 30 days, revisit with "long snoozes credit at
   the snoozed time" — never short ones. Full text: `REVIEW.md` H2.

6. **No fixed schedules (D9) is the decision most likely to bite.** Before 7 December, a weekly
   task done Tuesday morning had its nudge snapped to Wednesday 09:00 — useless for bins
   collected Tuesday. The decided I4 snapping (earliest slot at or after expected-due minus half
   the tolerance) puts a regular weekly task back on its own weekday, and chore-day snapping is
   now v1 (I7), but neither is built. Expect a lock-cadence flag to be asked for during dogfood;
   write down which tasks ask. `REVIEW.md` H3.

7. **The spec is ahead of the code.** `engine-spec.md` contains three decided changes marked "not
   yet built" (§5). Until they land, the spec's §5 and §6 numbers describe the code; the marked
   paragraphs describe the target.

8. **Expo Go's limits are only partly verified.** Local notifications work in Expo Go on SDK 57
   (only remote push needs a development build) — that much is documented. Whether notification
   *categories and action buttons* render in Expo Go has never been tested here. Assume a
   development build is needed as soon as the scheduler exists.

9. **The gate never exercises a real build.** `npm run check` is typecheck, lint and unit tests:
   all JavaScript. A native dependency mismatch can pass it and fail the first real build. There
   is no native check because no native build is configured.

10. **Two documents live outside this repository.** The design brief (republished 7 December,
    version 11) and the answer page where Carol and her brother tap answers are both web pages on
    claude.ai (§9). If either link dies, or AI access ends: REVIEW.md is the record — every
    decision is copied into it, and anyone can answer an open question by typing under its `>`
    line. The page's source is `.claude/docs/answer-page.html`, but it only saves answers when
    published on claude.ai. §6 here is the only copy of D1–D9 inside the repo; consider exporting
    the brief to PDF and committing it.

---

## 9. Where to look

Everything below is tracked in git and survives a clone.

| File | What it holds |
|---|---|
| [README.md](README.md) | The product in a page, and how the inference works in plain words. |
| [.claude/docs/engine-spec.md](.claude/docs/engine-spec.md) | **The engine contract.** Tunables, the full API, the algorithm section by section, edge cases, and the test plan with exact expected numbers. Decided-but-unbuilt changes are marked. |
| [.claude/docs/REVIEW.md](.claude/docs/REVIEW.md) | The founders' answer sheet: every question, the answers inline, each decision in its heading with a date. Its top paragraph says where things stand and what to do next. |
| [.claude/docs/GUIDELINES.md](.claude/docs/GUIDELINES.md) | The product principles and engineering conventions, including the security rules and how questions are asked. |
| [.claude/docs/FUTURE.md](.claude/docs/FUTURE.md) | The parking lot, tiered: accounts and sync, notification work, engine upgrades, design, platforms, monetisation. Read before proposing a feature. |
| [.claude/docs/answer-page.html](.claude/docs/answer-page.html) | Source of the answer page: the open questions as tap-to-answer cards. Its questions block mirrors REVIEW.md. |
| [.claude/CLAUDE.md](.claude/CLAUDE.md) | The dated status paragraph. The fastest way to learn what changed last. |
| [.claude/PROJECT.md](.claude/PROJECT.md) | Machine-readable project profile: identity, gate, test conventions, house rules. |
| [.claude/docs/research/dependabot-triage-2026-12-07.md](.claude/docs/research/dependabot-triage-2026-12-07.md) | The 7 December alert triage: which package reaches the app, which pull request fixes what. |
| [.claude/docs/research/rereview-2026-09-03.md](.claude/docs/research/rereview-2026-09-03.md) | The 3 September adversarial re-review: 39 findings, 33 reproduced, with the simulations behind sections I1–I13. |
| [.github/workflows/check.yml](.github/workflows/check.yml) | CI. Heavily commented, including what it deliberately does not cover. |

**Outside the repository:** the design brief, which specifies every screen, the adaptive copy
table, the notification design, the data schema and the roadmap —
<https://claude.ai/code/artifact/63ecad6d-a16a-4254-a6f1-ea9d7b637387>; and the answer page —
<https://claude.ai/artifact/RDJ3khW8r8jvjCw1CCo6oQ>. See §8, problem 10.

---

## 10. Notes from people

*This section belongs to whoever works on the project. Nothing regenerates or rewrites it. Leave
what you learned the hard way here — the afternoon you lost, the thing the docs got wrong, the
command that actually worked.*
