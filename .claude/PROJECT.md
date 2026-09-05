# Project profile

Read by the skills in `g:/SoftwareDev/Claude-Skills`. Values here are authoritative; anything
missing gets detected from the repo instead. Verified against the repo on 4 Sept 2026.

## Identity

| Key | Value |
|---|---|
| Product name | Cadence — **working title, not final**, and it collides on the App Store. Keep it out of the bundle identifier and user-facing copy until a name is picked (see REVIEW.md B1; Oftish recommended). |
| Repo directory | `g:/SoftwareDev/CadenceApp` |
| Owner | Carol (developer). Her brother originated the idea and owns templates, aliases and copy. |
| Git author | `Carol` / `touyen4fun@gmail.com`, set repo-locally. The machine's global identity belongs to someone else — never read or write it. |
| Working branch | `main` |
| Remote | `https://github.com/fruitsryum/CadenceApp.git` (private) |
| Commit trailer | Whatever trailer the harness requires. Never pin a model version. |

## Documents

| Key | Path |
|---|---|
| Review sheet | `.claude/docs/REVIEW.md` |
| Guidelines | `.claude/docs/GUIDELINES.md` |
| Status file | `.claude/CLAUDE.md` |
| Research / findings | `.claude/docs/research/` |
| Spec | `.claude/docs/engine-spec.md` — the engine contract, built test-first |
| Feedback inbox | none |

Design brief (published artifact):
`https://claude.ai/code/artifact/63ecad6d-a16a-4254-a6f1-ea9d7b637387`

## Verify gate

1. `npm run check`

| Key | Value |
|---|---|
| Single check script | `npm run check` — defined, and composes `npm run typecheck` (`tsc --noEmit`), `npm run lint` (`expo lint`) and `npm test` (`jest`) |
| Scratch directory | not needed — the gate produces no build output |
| Real native check | **none.** There is no `eas.json`; no native build is configured yet. Do not state a native-build caveat for this repo, and do not invent a command. |

## Tests and coverage

| Key | Value |
|---|---|
| Test command | `npm test` (`jest`, `jest-expo` preset) |
| Projects / platforms | single project — do **not** apply the merged-across-projects rule here |
| Coverage command | `npm test -- --coverage` |
| Enforced thresholds | **none configured.** `package.json` sets only `{"preset": "jest-expo"}`. The engine's 100% line and branch coverage is a standard the project holds itself to, not a gate that fails. Treat a coverage target as a decision for Carol, not an existing rule. |
| Coverage scope | not restricted by config |
| Test conventions | Engine tests live in `src/engine/__tests__/` (7 files). The spec's worked numbers are literals **on purpose** so a tuning change fails loudly; the formulas are checked against `DEFAULT_TUNING` alongside. Property tests cover the invariants: due score monotone in time, next nudge never in the past, order-independence, JSON-safety under random tuning. |

## House rules

What a fresh session would otherwise get wrong. From `.claude/docs/GUIDELINES.md` §2.

- **The engine is pure.** `src/engine/` never calls `Date.now`, `Math.random`, or `new Date`.
  Every time-dependent function takes `now`. Deterministic, no mutation of inputs, JSON-safe
  outputs — because the whole design rests on being able to replay and backtest it.
- **One clock.** `src/services/clock.ts` is the only file that reads system time. The scheduler
  reads it once per run.
- **The log is the truth.** Completion and nudge-event tables are append-only; deletion and undo
  are tombstones. No row is ever physically deleted, because the log is the training data.
- **Parameterized SQL only.** Never string-build a statement. The JSON import is the one
  untrusted input: validate against a schema, cap the size, reject non-finite numbers and
  unknown kinds, import in one transaction.
- **Never `npm audit fix --force`.** The two open moderate alerts are known transitive Expo
  advisories cleared only by SDK 57 patch releases; the forced fix downgrades Expo.
- **Generated `ios/` and `android/` are never committed.** Every native tweak is a config plugin.
- **Never fake data.** No sample completions, no invented history. Build `creditAt` only with
  `completionFromNudge`.
- **Migrations are forward-only** and never edited once shipped, guarded by a schema-snapshot
  test.
- LF line endings, enforced by `.gitattributes`.

## Platform

| Key | Value |
|---|---|
| Stack and version | Expo SDK 57 (`expo ~57.0.18`), React Native, TypeScript strict |
| Versioned docs to read before platform code | `https://docs.expo.dev/versions/v57.0.0/` — read the exact versioned page for the module in question before writing any notifications, SQLite, router, config-plugin or native-build code. The pure engine and its tests do not need this. |
| Install command | `npm install` |
| Dev server port | not applicable — no web build is driven here |
