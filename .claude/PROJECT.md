# Project profile

Read by the skills in `g:/SoftwareDev/my-claude-skills`. Values here are authoritative; anything
missing is detected from the repo.

Handbook row added 11 Sep 2026. Otherwise verified 6 Sep 2026: identity via `git config --local`, `git branch --show-current` and
`git remote -v`; scripts and the Expo version from `package.json`; documents, and the absence of
`eas.json`, `src/services/`, `src/store/` and `src/db/`, via `ls`; test invariants from
`src/engine/__tests__/*.ts`; house rules from `.claude/docs/GUIDELINES.md`; the dev-server port
from `npx expo start --help`.

## Identity

| Key | Value |
|---|---|
| Product name | Cadence — **a working title**, and it collides on the App Store. Keep it out of the bundle identifier and user-facing copy until a name is picked (REVIEW.md B1; Oftish recommended). |
| Repo directory | `g:/SoftwareDev/CadenceApp` |
| Owner | Carol (developer). Her brother originated the idea and owns templates, aliases and copy. |
| Git author | `fruitsryum` / `110247054+fruitsryum@users.noreply.github.com`, set repo-locally and **decided on 6 Sep 2026** — it matches the GitHub account that owns this repo. Every commit in the history is authored this way except `501990e`, which briefly used `Carol Tran` before the decision was made. Earlier wording claiming `Carol Tran` / `ctran.touyen@gmail.com` was set here, and that older commits carried `touyen4fun@gmail.com`, was wrong on both counts: no commit has ever carried either address. The sibling repo IWantThePoints uses `Carol Tran` deliberately; these differ on purpose. The machine global identity is someone else's — leave it alone. |
| Working branch | `main` |
| Remote | `https://github.com/fruitsryum/CadenceApp.git` (private) |
| Commit trailer | Use whatever trailer the harness supplies. |

## Documents

| Key | Path |
|---|---|
| Handbook | `HANDBOOK.md` — repo root, beside the README: the document a developer follows with no AI in the loop |
| Review sheet | `.claude/docs/REVIEW.md` |
| Answer page | https://claude.ai/artifact/RDJ3khW8r8jvjCw1CCo6oQ — source `.claude/docs/answer-page.html`. Answerers: Carol (Part 2 is hers) and her brother, who needs an Editor invite by email to save. |
| Guidelines | `.claude/docs/GUIDELINES.md` |
| Status file | `.claude/CLAUDE.md` — holds the dated status paragraph |
| Research / findings | `.claude/docs/research/` |
| Spec | `.claude/docs/engine-spec.md` — the engine contract, built test-first |
| Feedback inbox | none |

Design brief (published artifact):
`https://claude.ai/code/artifact/63ecad6d-a16a-4254-a6f1-ea9d7b637387`

## Verify gate

1. `npm run check`

| Key | Value |
|---|---|
| Single check script | `npm run check`, in `package.json`: `npm run typecheck` (`tsc --noEmit`), then `npm run lint` (`expo lint`), then `npm test` (`jest`). |
| Scratch directory | not needed — the gate produces no build output |
| Real native check | **none.** No `eas.json`, no native build configured; the preflight report has no native-check line for this repo. |

## Tests and coverage

| Key | Value |
|---|---|
| Test command | `npm test` (`jest`, `jest-expo` preset) |
| Projects / platforms | single project |
| Coverage command | `npm test -- --coverage` |
| Enforced thresholds | **none.** `package.json` sets only `{"preset": "jest-expo"}`. The engine's 100% line and branch coverage is a standard the project holds to, not a gate that fails; setting a threshold is Carol's call. |
| Coverage scope | not restricted by config |
| Test file conventions | Engine tests live in `src/engine/__tests__/` (7 files, BDD-style `given/when/then` names). The spec's worked numbers are literals on purpose so a tuning change fails loudly; `DEFAULT_TUNING` is frozen, asserted at `helpers-and-clustering.test.ts:105`. Invariants under test: confidence stays in [0, 1] and spread within its clamps over random logs; `nextNudgeAt` is never in the past (`schedule-and-due.test.ts:287`, `feedback-and-actions.test.ts:357`); a settled feedback survives a JSON round-trip; `shouldNudge` never flips back to false as time advances; event order does not change the result, checked over all 24 orderings of a four-event log. |

## House rules

What a fresh session would otherwise get wrong. From `.claude/docs/GUIDELINES.md` §1 for "never
fake data" and §2 for the rest; the alert detail under the npm-audit rule is from
`.claude/CLAUDE.md`.

**About code that exists (`src/engine/`):**

- **The engine is pure.** `src/engine/` never calls `Date.now`, `Math.random`, or `new Date`;
  every time-dependent function takes `now`. Deterministic, inputs unmutated, outputs JSON-safe,
  so any log can be replayed and backtested.
- **Never fake data.** No sample completions, no invented history. Build `creditAt` only with
  `completionFromNudge`.

**Decided conventions for v1 code** (`src/services/`, `src/store/` and `src/db/` are absent as of
6 Sep 2026; build to these):

- **One clock.** `src/services/clock.ts` will be the only file that reads system time; the
  scheduler reads it once per run.
- **The log is the truth.** Completion and nudge-event tables are append-only; deletion and undo
  write tombstones; every row stays, because the log is the training data.
- **Migrations forward-only,** never edited once shipped, guarded by a schema-snapshot test.
- **Parameterized SQL only.** The JSON import is the one untrusted input: validate against a
  schema, cap the size, reject non-finite numbers and unknown kinds, import in one transaction.

**Repo-wide:**

- **Never `npm audit fix --force`.** It downgrades Expo. Sixteen Dependabot alerts were open on
  7 Dec 2026, all transitive: only `decode-uri-component` (via `expo-router`) reaches the app;
  the rest are build, dev-server or test tooling. K1 (7 Dec) fixed twelve, plus three findings
  only `npm audit` listed, with an in-range lockfile update; the Expo SDK 57 patch upgrade (K5, 8 Dec) cleared `zod`, `glob` 13,
  `uuid` and `terser`; K6 (8 Dec) vendored the patched `decode-uri-component` (`vendor/`, retire at SDK 58), forced `minimatch` 11 under `@expo/fingerprint`, and dismissed Jest's `glob` 7 alert. Detail in
  `.claude/docs/research/dependabot-triage-2026-12-07.md`.
- **Generated `ios/` and `android/` are never committed.** Every native tweak is a config plugin.
- LF line endings, enforced by `.gitattributes`.

## Platform

| Key | Value |
|---|---|
| Stack and version | Expo SDK 57 (`expo ~57.0.18`), React Native, TypeScript strict |
| Versioned docs to read before platform code | `https://docs.expo.dev/versions/v57.0.0/` — the exact versioned page for the module in question. The pure engine and its tests need none. |
| Install command | `npm install` |
| Dev server port | 8081 — Expo's default (`expo start --help`), pinned nowhere in the repo. `npm run web` is `expo start --web`. |
