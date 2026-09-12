# Handbook

Everything a developer needs to carry this project forward without any AI assistant in the loop.
Written 11 September 2026 against commit `e634a4a`, and revised the same day. Every command below
was run while it was written; each carries its result and that date.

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
analytics, no machine-learning model.

"Cadence" is a **working title** and it collides badly on the App Store. It has not been replaced
yet. See §5 and §8.

---

## 2. If you only read one page

1. **`npm run check` is the gate.** Typecheck, then lint, then tests. It must be green before a
   commit. It was green on 11 September 2026.
2. **The engine is the product, and it is finished.** `src/engine/tempo.ts` (622 lines) with 313
   tests across seven suites and 100% line and branch coverage. Nothing else in `src/` is real
   yet.
3. **The engine is pure and must stay pure.** It never calls `Date.now`, `Math.random` or
   `new Date`; every time-dependent function takes `now` as an argument. That is what makes any
   completion log replayable and the whole thing testable.
4. **`.claude/docs/engine-spec.md` is the contract.** The code was built from it test-first. If
   you change engine behaviour, change the spec in the same commit or the two silently diverge.
5. **The numbers in the tests are literals on purpose.** Change one tunable and between 2 and 26
   tests go red, depending which (measured 11 September 2026 across all fifteen). That is the
   design: a tuning change must fail loudly, then you update the spec's worked numbers and the
   literals together. A small red count is normal, not a broken run.
6. **Never run `npm audit fix --force`.** It downgrades `expo` from 57 to 46. §8, problem 2, has
   what the two open advisories actually are and why they stay open — they are not the same kind
   of problem, and one of them ships inside the app.
7. **Nothing here has ever been built for a phone.** No native build, no `eas.json`, no store
   listing, no device install — by choice. The engine is proven by tests alone.
8. **Read the versioned Expo docs before writing platform code**:
   `https://docs.expo.dev/versions/v57.0.0/` for the exact module. SDK 57 changed a lot. The
   engine and its tests need none of this.
9. **Generated `ios/` and `android/` are never committed.** Every native tweak is an Expo config
   plugin in `app.json`.
10. **The design decisions live in `.claude/docs/REVIEW.md`**, with the reasons. Read §6 here
    first, then that file. Do not reopen a decision without reading why it was taken.

---

## 3. Run it, test it, ship it

All results below are from 11 September 2026 on Windows 10, Node v24.18.0, npm 10.5.

| Command | What it does | Result, 11 Sep 2026 |
|---|---|---|
| `npm install` | Installs dependencies | Succeeded, and leaves the tree clean. Until 11 Sep it added three `engines` lines to `package-lock.json` on every run, because the lockfile was never regenerated after `engines` was added to `package.json` on 2 September; the regenerated lockfile shipped in the same commit that added this file. If `git status` shows a dirty lockfile now, the cause is something else. |
| `npm test` | Jest, all engine suites | **Pass** — 7 suites, 313 tests, ~1.7 s |
| `npm run typecheck` | `tsc --noEmit` | **Pass** — exit 0, no output |
| `npm run lint` | `expo lint` | **Pass** — exit 0, no findings |
| `npm run check` | typecheck → lint → test, the gate | **Pass** (see §8, problem 1, for one flake observed under heavy CPU load) |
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
every pull request and every push to `main`. Its last run passed in 53 s on 6 September 2026.
There is exactly one definition of the gate — `package.json` — so CI and your machine cannot
drift apart.

**Building and shipping: nothing is configured, deliberately.** There is no `eas.json`, no native
build, no store listing, no release process. The app has never been built for a device. When that
starts, three things must happen first, in this order: pick the real name (§5), derive the bundle
identifier from it, and write the Expo config plugin that strips the push-notification entitlement
so free Apple signing works. Nothing in the repo does any of this yet.

**Accounts and keys needed:** none, today. Everything above runs offline on a clone. GitHub push
access is needed to contribute; an Apple Developer account ($99/year) is needed only for
TestFlight, which the founders have deliberately not bought yet.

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
.claude/docs/        The specification, guidelines, decisions and future ideas. See §9.
.github/workflows/   check.yml — the CI gate.
app.json             Expo config: name, slug, URL scheme, icons, plugins.
```

**The entry point** is `src/app/_layout.tsx`, reached through `expo-router/entry` (the `main`
field in `package.json`). Routes are files under `src/app/`.

**How data is meant to move** — this is the design, and only the first box exists:

```
  Done taps  ──►  completion log (SQLite, append-only)
                      │
                      ▼
              src/engine/tempo.ts        ◄── EXISTS AND IS FINISHED
              getSchedule(task, log, feedback, now)
                      │  returns: interval, confidence, due score, next nudge time
                      ▼
              the scheduler               ◄── NOT BUILT
              reads the clock once, settles nudges that fired,
              snaps each to the daily check-in hour, hands a plan to the OS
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

## 5. Where things stand — 11 September 2026

**Done.**
- The engine, complete against its spec, including skip events. 313 tests, 100% coverage.
- Tooling: strict TypeScript, ESLint, the `check` gate, CI on every PR and push.
- The Expo starter template has been stripped out; the two tabs are deliberate placeholders.
- Private GitHub repo `fruitsryum/CadenceApp`, branch `main`, Dependabot on.
- 24 commits. Working tree clean. Last commit 6 September 2026.

**Half-done.**
- **The screens.** `Today` and `Tasks` render a title and one line of explanatory text. Their real
  contents are fully specified in the design brief, and the visual layer has never been drawn.
  Done would be: the four screens in §J of the review sheet mocked, then built.
- **The name.** Two rounds of candidates have been checked against both app stores and the
  `.app`/`.com` registries and written into review sheet B1 — ten plain words and phrases on
  3 September, twenty-seven coined and invented words on 11 September. Almost everything short is
  taken. **Two candidates are clean on both storefronts and both domains: Oftish and About Due**;
  the choice between them is taste, not availability. Round two added no fully clean name — its
  four (Oftin, Whenso, Nellow, Solsta) all have `.com` gone. None is chosen; the "Your pick" line
  is still blank. Done would be: a name picked, a trademark search run at
  <https://tmsearch.uspto.gov>, and `app.json`'s `name`, `slug` and `scheme` plus `package.json`'s
  `name` all changed before the first device build.

**Not started.** Everything in v1 after the engine: the clock, ids, the SQLite data layer and
migrations, the backtest harness, the scheduler, every real screen, notifications, export/import.

**The next step**, per the review sheet's own ordering: the v1 data layer — `src/services/clock.ts`,
UUID v7 ids, a replay/backtest harness, then SQLite repositories and forward-only migrations, then
the scheduler, then screens. It does not depend on the name.

**Caveat on the numbers above.** `git log` ended at 6 September, but this handbook was written
during a session that had not yet committed its own work — this file, the README pointer, the
profile row, the regenerated lockfile, and corrections to `REVIEW.md`, `GUIDELINES.md` and
`CLAUDE.md` were all uncommitted when it was written. Run `git log` and `git status` yourself
before trusting the dates.

---

## 6. Decisions and why

Decisions D1–D9 were taken 1 September, G1–G4 on 2 September, the rest as dated. **D1–D9 live in
the published design brief, which is a web page outside this repository** (linked in §9) — they
are summarised here because a clone alone would otherwise lose them.

| # | Decision | Why |
|---|---|---|
| D1 | One daily check-in time (default 9:00). Every learned nudge snaps forward to the next slot. | Predictable, batches nudges for free, never wakes anyone. One badly timed nudge gets an app muted at the OS level, and nothing recovers from that. |
| D2 | Nudge, then +1 day, +3 days, then quiet, plus a weekly "it's been quiet" catch-all. | Without a server the list handed to the phone is the whole product while the app is closed. Three rungs keeps it alive without nagging. |
| D3 | **Done** on a notification opens the app; Not yet and Snooze run in the background. | A background button does not reach app code when the app has been killed. A lost *Done* is corrupt training data; a lost *Not yet* is nothing. |
| D4 | At most three individual nudges per morning, then one digest. | Returning from a two-week trip must not produce a burst. |
| D5 | Pay Apple the $99 only when the brother wants the app daily. | TestFlight is the first thing in the plan that genuinely needs it; nothing in v1 development does. |
| D6 | First run is a template multi-select with "when did you last do it?" chips. **Never fake completions.** | Four live tasks with correct anchors in twenty seconds. Sample data would teach the engine invented rhythms. |
| D7 | A one-tap "early / on time / late" rating, dogfood builds only. | A completion twenty hours after a nudge is ambiguous; without ratings the headline metric cannot tell an engine problem from slow logging. |
| D8 | A private GitHub repo, immediately. | The MacBook cannot build anything without a remote. *Done 3 September.* |
| D9 | No fixed calendar schedules ("every Tuesday") in v1. | v1 is the only window to find out whether learned cadence alone is enough. A lock-cadence flag waits for a tester to ask. |
| — | Pulled into v1 on 1 Sept: Skip this cycle, Areas/tags, Bulk log, an Android widget. | Each is small and each was wanted. The widget was later demoted to "v1 if time allows, otherwise v1.1" — native, Android-only code for one developer (REVIEW.md H3; FUTURE.md §5). |
| — | The engine thinks in continuous days; the UI speaks human units ("weekly", "about a month"). | The maths must not leak into the copy. |
| D (list) | Today shows at most three "Now" rows with "and N more"; "Coming up" is a count that expands; Tasks is grouped by Area, collapsed with counts; one "Next up: plants, around Thursday" line under "All caught up". | Carol's concern that a long list is discouraging. The inventory is still one tap away — only what Today shows *at rest* changed. |
| D-dup | Duplicate names get one quiet inline hint while typing ("Looks like *Wash and fold clothes*"), never a dialog, plus "Merge into…" in Edit. Authored aliases and plain word matching; no AI at runtime. | Two tasks for one chore each see half the completions and learn a cadence twice as long as the truth. Duplicates corrupt the learning, so this is not cosmetic. |
| G1 | **Snooze teaches the engine nothing**; only "Not yet" stretches the estimate (+15%, capped at 2×). | Simulated: snoozing one day per cycle and then completing drifted a weekly estimate to 8.05 days after 7 cycles and 10.75 after 24. A snooze means "yes, but not now" — convenience, not evidence. The code renamed accordingly: `notYetSinceCompletion`, `stretchPerNotYet`, action `'notYet'`. |
| G3 | The three-per-morning cap, the digest and the snooze presets are all v1, not v1.1. | The cap is what makes "at most three reminders a day" true from the first build. |
| G4 | Tooling clean-up done before the data layer. | A typed engine whose types were never checked. Type-check had never run against the tests. |
| B12 | Sub-daily tasks (medication twice a day) are out of v1, probably for good. | Session clustering merges same-day taps into one doing, so twice-a-day would be learned as once a day. That is a different product. |
| B13 | Diagnostics exports are exchanged by hand (AirDrop, WhatsApp) through dogfood. | Accounts and a backend are weeks of work and a security surface, against the no-server principle, for three people who can send a file. |
| B15/B16 | Apple account in Carol Tran's name; the app is a household tool for now. | Individual enrollment is fastest and becomes the publisher identity. "Household tool" sets when the $99 is paid. |
| B17/B18 | A household picks its own shape. Per-task ownership with several owners is v2; a rota is a per-group setting; "everyone signs off before it counts" is a per-task setting, **off by default**. | Shared completions union into one log, so a shared task learns the household's cadence whoever did it, and "who" is metadata on the completion — no new data model. Sign-off is deliberately off because it turns a one-tap log into a wait. Constrains the v1 schema: build the completion row so an owner and an actor can be added later. |
| B19 | `LICENSE` stays "all rights reserved" and grants nothing. | Keeps every option open while the repo is private. Decide before anything public or paid; the whole production dependency tree is permissive, so nothing forces the choice. |
| 6 Sep | Commits are authored `fruitsryum`, set repo-locally. | It matches the GitHub account that owns the repo. The machine's global git identity belongs to someone else — leave it alone. |

**Still open**, by number in the review sheet: **B1** (the name) and **B2** (bundle identifier),
both blocking the first device build; **B3–B6**, **B8–B11** (product shape, some with a
recommendation awaiting confirmation); **G5** (three small items: the backtest harness, a
`RangeError` for a non-finite `now`, and where the D7 ratings are stored — its second bullet is
the name, listed above as B1); **I1–I13**, thirteen
wiring-and-default questions from the 3 September re-review, of which **I1** (which completions
count as "from a nudge"), **I2** (a doing that spans a weekend) and **I6** (the button labels)
are the three that matter; and **J** (which screens to mock and with what tool).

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

**Conventions for the v1 code that does not exist yet — build to these:**

- **One clock.** `src/services/clock.ts` will be the only file that reads system time; the
  scheduler reads it once per run and passes that one value to every engine call. *Why:* two
  clock reads in one run produce two different answers, and tests need a fake clock.
- **The log is the truth.** Completion and nudge-event tables are append-only. Deletion and undo
  write tombstones; no row is ever physically deleted. *Why:* the log is the training data, and
  append-only rows are what makes household sync a migration rather than a rewrite.
- **Migrations are forward-only,** numbered, never edited once shipped, guarded by a
  schema-snapshot test. *Why:* an edited migration means one phone's database no longer matches
  another's.
- **Parameterized SQL only.** The JSON import is the one untrusted input: validate it against a
  schema, cap its size, reject non-finite numbers and unknown kinds, and import in one
  transaction. *Why:* it is the only place a hostile or corrupt file reaches the database.
- **Recompute, never cache.** Engine output is derived on demand; the only persisted derived state
  is what was actually handed to the operating system. *Why:* a cache can disagree with the log,
  and then nobody knows which is right.

**Repo-wide:**

- **Never `npm audit fix --force`.** *Why:* §8, problem 2.
- **`ios/` and `android/` are never committed.** Every native tweak is an Expo config plugin.
  *Why:* both machines run Expo's prebuild; committed native folders diverge immediately.
- **LF line endings,** enforced by `.gitattributes`. *Why:* the project spans Windows and macOS.
- **Read the versioned Expo docs before platform code.** *Why:* SDK 57 changed APIs; memory of
  earlier SDKs is wrong often enough to cost an afternoon.
- **The working title stays out of the bundle identifier and user-facing copy** until a name is
  picked. *Why:* a bundle identifier is effectively permanent — changing it means everyone
  reinstalls and loses their data.
- **`npm run check` is green before every commit.**

---

## 8. Known problems

1. **One suite-level Jest failure, seen once, not reproduced.** On 11 September the first run of
   `npm run check` reported "1 failed, 6 passed" with **204 tests passed and zero failures** — a
   whole suite never executed. Four other processes were saturating the CPU at the time. Four
   subsequent runs on an idle machine were clean (313 tests, ~1.7 s each), and no error text was
   captured. Cause unknown; most likely a Jest worker dying under load. If you see a suite count
   drop with no assertion failures, re-run before believing it, and note it here.

2. **Two open moderate Dependabot alerts, both expected to stay open — but they are not the same
   kind of problem.**
   - `@expo/config-plugins` → `xcode` → `uuid` (missing buffer bounds check): **build tooling
     only.** This code never runs on a phone.
   - `expo-router` → `query-string` → `decode-uri-component` (denial of service on malformed
     percent-encoded input): **this one ships in the app bundle.** `expo-router` is a runtime
     dependency and is the app's entry point, and it uses `query-string` for URL parsing. The
     reason it is still safe to leave is not that the code is absent — it is that v1 registers no
     deep-link handlers and parses no untrusted URL, so nothing reaches the vulnerable path. If
     deep-link logging is ever added (it is in `FUTURE.md` §5), this alert must be re-examined
     first.

   Do not "fix" either. `npm audit fix --force --dry-run` reports *"Updating expo to 46.0.21"* —
   eleven major versions back from SDK 57. **Leave them.** They clear when Expo ships an SDK 57
   patch. Verified 11 September 2026.

3. **Dependabot's own update runs show as failing in the Actions tab.** Four failures as of
   6 September, all of them Dependabot trying and failing to produce a safe upgrade for the two
   advisories above. This is expected, not a broken build. The `check` workflow — the one that
   matters — passed.

4. **The name collides and is still in the code.** `app.json` carries `name: "CadenceApp"`,
   `slug: "CadenceApp"` and `scheme: "cadenceapp"`, and `package.json` is `cadenceapp`. The App
   Store already has several apps called Cadence, including a medication reminder marketed on
   almost exactly this product's premise, and Cadence Design Systems holds the trademark. The slug
   and the URL scheme are as sticky as the bundle identifier once anything is published.

5. **A known hole in the snooze design, left open deliberately — with two mitigations someone
   still has to build.** Decision G1 says a snooze teaches the engine nothing. The case it gets
   wrong: someone whose true rhythm is nine days, who snoozes two days every cycle and then taps
   **Done on the snoozed notification**, teaches the engine nothing *ever*, because a completion
   made from a nudge is credited at the expected-due instant — the recorded gap stays 7 days
   forever. Two cheap mitigations were agreed and are **not implemented**: put *Not yet* before
   *Later* on a snoozed notification and in the snooze sheet, so the teaching path is the obvious
   one; and count, in the diagnostics export, nudge-driven completions that came from a snooze
   longer than a quarter of the task's interval. **Tripwire:** if that passes a quarter of all
   nudge-driven completions over 30 days, revisit with "long snoozes credit at the snoozed time"
   — never short ones, or the anti-drift guard is lost. Full text: `REVIEW.md` H2.

6. **The decision most likely to bite: no fixed schedules (D9).** A weekly task done Tuesday
   morning has its nudge point Tuesday afternoon, which the check-in snap pushes to Wednesday
   09:00 — useless for bins collected Tuesday. The planned escapes are "chore days" snapping and
   a lock-cadence flag, neither built. Expect to add the flag during dogfood, and write down which
   tasks asked for it. `REVIEW.md` H3, and I4 for the related daily-task case.

7. **Expo Go's limits are only partly verified.** Local notifications work in Expo Go on SDK 57
   (only remote push needs a development build) — that much is documented. Whether notification
   *categories and action buttons* render in Expo Go has never been tested here. Assume a
   development build is needed as soon as the scheduler exists.

8. **The gate never exercises a real build.** `npm run check` is typecheck, lint and unit tests:
   all JavaScript. A native dependency mismatch can pass the gate and fail the first real build.
   There is no native check to run today because no native build is configured.

9. **The design brief is not in this repository.** It is a published web page (§9). If that link
   ever dies, the screen-by-screen design and the full reasoning behind D1–D9 go with it. §6 here
   is the only copy of the decisions inside the repo. Consider exporting it to PDF and committing
   it.

---

## 9. Where to look

Everything below is tracked in git and survives a clone.

| File | What it holds |
|---|---|
| [README.md](README.md) | The product in a page, and how the inference works in plain words. |
| [.claude/docs/engine-spec.md](.claude/docs/engine-spec.md) | **The engine contract.** Tunables with justifications, the full API, the algorithm section by section, edge cases, and a 33-scenario test plan with exact expected numbers. The code was built from this. |
| [.claude/docs/REVIEW.md](.claude/docs/REVIEW.md) | The founders' answer sheet: every question put to Carol, her answers inline, and the decisions with their reasoning. Sections G, H and I are the two adversarial reviews' findings. |
| [.claude/docs/GUIDELINES.md](.claude/docs/GUIDELINES.md) | Eleven product principles and the engineering conventions, including the security rules. |
| [.claude/docs/FUTURE.md](.claude/docs/FUTURE.md) | The parking lot, tiered: accounts and sync, notification work, engine upgrades, design, platforms, monetisation. Read before proposing a feature — it is probably already ranked. |
| [.claude/CLAUDE.md](.claude/CLAUDE.md) | The dated status paragraph. The fastest way to learn what changed last. |
| [.claude/PROJECT.md](.claude/PROJECT.md) | Machine-readable project profile: identity, gate, test conventions, house rules. |
| [.claude/docs/research/rereview-2026-09-03.md](.claude/docs/research/rereview-2026-09-03.md) | The 3 September adversarial re-review: 39 findings, 33 reproduced by an independent verifier, with the simulations behind sections I1–I13. |
| [.github/workflows/check.yml](.github/workflows/check.yml) | CI. Heavily commented, including what it deliberately does not cover. |

**Outside the repository:** the design brief, which specifies every screen, the adaptive copy
table, the notification design, the data schema and the roadmap —
<https://claude.ai/code/artifact/63ecad6d-a16a-4254-a6f1-ea9d7b637387>. See §8, problem 9.

---

## 10. Notes from people

*This section belongs to whoever works on the project. Nothing regenerates or rewrites it. Leave
what you learned the hard way here — the afternoon you lost, the thing the docs got wrong, the
command that actually worked.*
