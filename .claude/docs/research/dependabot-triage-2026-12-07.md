# Dependabot triage — 7 December 2026

Sixteen open alerts on `fruitsryum/CadenceApp` (1 critical, 4 high, 8 moderate, 3 low), up from the two moderate ones recorded on 3 September. Fact-finding only: no dependency was changed.

**Method.** Alerts from `gh api repos/fruitsryum/CadenceApp/dependabot/alerts?state=open`; dependency paths from `npm explain <pkg>` and `npm ls <pkg> --all`; the newest version each existing range allows from `npm view '<pkg>@<range>' version` (npm 10.5.0, run 7 Dec). "Reaches the app" means the code is in what Metro bundles for a release build.

## Result

**One alert reaches the app; fifteen are build, dev-server or test tooling. Twelve can be cleared by refreshing the lockfile within ranges the packages already allow; four cannot without Expo moving or a forced cross-major override.**

| Alert | Sev. | Package (installed) | Pulled in by | Reaches the app? | Fix allowed by existing ranges? |
|---|---|---|---|---|---|
| #4 | critical | shell-quote 1.10.0 (fixed 1.11.0) | `react-native` → `react-devtools-core` | **No.** Only inside `dist/standalone.js`, the desktop DevTools app (checked: it is in `standalone.js.map`, not `backend.js.map`). The app loads only `backend.js`, and only `if (__DEV__ && enableDeveloperTools)` (`react-native/src/private/setup/setUpDefaultReactNativeEnvironment.js:27`). | Yes: `^1.6.1` allows 1.12.0 |
| #3 | high | brace-expansion 5.0.9 (fixed 5.0.10) | `@expo/config-plugins` / `@expo/config` → `glob` 13 → `minimatch` 10 | No — config and prebuild tooling | Yes: `^5.0.8` allows 5.1.3 |
| #6 | medium | brace-expansion 1.1.18, 9 nested copies (fixed 1.1.21) | ESLint, Jest (`minimatch` 3) | No — lint and test only | Yes: `^1.1.7` allows 1.1.22 |
| #5 | high | compression 1.8.1 (fixed 1.8.2) | `@expo/cli` | No — the dev server | Yes: `^1.7.4` allows 1.8.2 |
| #10–17 | 1 high, 4 medium, 3 low | node-forge 1.4.0 (fixed 1.4.1 / 1.4.3) | `@expo/cli` → `@expo/code-signing-certificates` | No — CLI code signing for updates | Yes: `^1.3.3` allows 1.4.4 |
| #9 | high | zod 3.25.76 (fixed only in 4.6.6) | `@expo/cli`; `eslint-config-expo` → `eslint-plugin-react-hooks` | No — CLI and lint | **No.** `@expo/cli` pins `^3.25.76` and no 3.x is fixed |
| #18 | medium | glob 13.0.6 (vulnerable 13.0.5–14.0.5; fixed 14.0.6) | `@expo/config`, `@expo/config-plugins` | No — config tooling. (The `glob` 7.2.3 copies under Jest are outside the range.) | **No.** `^13.0.0` tops out at 13.0.7, still in range |
| #1 | medium | uuid 7.0.3 (fixed 11.1.1) | `@expo/config-plugins` → `xcode` | No — prebuild tooling (known since 3 Sept) | **No.** `xcode` pins `^7.0.3` |
| #2 | medium | decode-uri-component 0.2.2 (fixed 0.5.0) | `expo-router` → `query-string` 7 | **Yes.** `expo-router` is the app's entry and parses URLs with `query-string`. Safe only while v1 registers no deep-link handlers (known since 3 Sept; REVIEW.md H1) | **No.** `query-string` 7 pins `^0.2.2` |

## What this means

- **Nothing new reaches a phone.** The critical and high alerts are in tools that run on the developer's machine: the Expo CLI and dev server, config plugins, ESLint, Jest, and the desktop React DevTools. Their risk is to the machine running `expo start` or a build, from hostile input to those tools, not to anyone using the app.
- **Twelve alerts** (#3–6, #10–17) clear with a lockfile refresh inside the existing ranges (for example `npm update shell-quote brace-expansion compression node-forge`). No `package.json` change and no override, and Dependabot's own security-update PRs would do the same. Not run here, by instruction; whether `npm update` reaches every nested copy is unverified until it runs.
- **Four alerts** (#1, #2, #9, #18) need Expo to move its own pins (`zod` 4, `glob` 14, a newer `xcode`, `query-string` 8 or later) in an SDK 57 patch or a later SDK, or an npm `overrides` entry forcing a major version under packages that did not ask for it. The forced route risks breaking the Expo CLI or router in ways the gate would not catch, since the gate does not build the app.
- **`npm audit fix --force` stays banned:** it still offers to downgrade Expo.

The choice of fix is Carol's: REVIEW.md K1 and the answer page.

## Found later the same day: Dependabot's open pull requests

`gh pr list` shows five Dependabot pull requests open since October and November, never merged:

| PR | Opened | Change | `check` CI |
|---|---|---|---|
| #1 | 7 Oct | brace-expansion 1.1.18 → 1.1.21 (the nested ESLint/Jest copies, alert #6) | pass |
| #2 | 14 Oct | shell-quote 1.10.0 → 1.12.0 (alert #4, the critical) | pass |
| #3 | 17 Oct | compression 1.8.1 → 1.8.2 (alert #5) | pass |
| #5 | 15 Nov | node-forge 1.4.0 → 1.4.3 (alerts #10–17) | pass |
| #4 | 1 Nov | zod 3 → 4.6.7 **and expo to SDK 58** (`package.json` and the lockfile) | **fail**: `npm ci` stopped because the PR's lockfile is out of sync with its `package.json` (missing `@expo/metro-runtime@58.0.16`, `react-native-worklets@0.13.1`); no test ran |

So merging #1, #2, #3 and #5 is most of the lockfile refresh, already built and checked by CI; only brace-expansion 5.0.9 → 5.0.10 (alert #3) is not covered by an open PR. And Expo SDK 58 exists (seen in #4, 1 Nov); #4 itself cannot be merged as it stands, and a move to SDK 58 is a deliberate upgrade (read its versioned docs first, per AGENTS.md), not a Dependabot merge.

## Applied the same day: K1, option 1, by local update

Carol chose a single local update over merging the four pull requests. `npm update shell-quote
brace-expansion compression node-forge` gave shell-quote 1.12.0, compression 1.8.2 (which brings
its own copy of `debug`), node-forge 1.4.4, and brace-expansion 1.1.22 in all nine nested copies
and 5.1.4 at the root. `npm audit` then listed three findings Dependabot had not raised, all
tooling with in-range fixes, and Carol chose to include them: `cross-spawn` (critical; `expo` →
`@expo/fingerprint` → `@expo/spawn-async`), `ws` (high; `@expo/cli`, Metro's dev middleware and
Jest's `jsdom`), `source-map-js` (high; `postcss` under `@expo/metro-config`). `npm update
cross-spawn ws source-map-js` gave 7.1.2, 7.5.14 / 8.23.1 and 1.3.0. Only `package-lock.json`
changed, and `npm run check` stayed green (313 tests). After both updates `npm audit` reports 40
(35 moderate, 5 high, no critical), every high in the two Expo-pinned chains (`zod`;
`decode-uri-component` via `query-string` and `expo-router`).

## 8 December: the rescan, five new alerts, and the SDK 57 patch upgrade (REVIEW.md K5)

GitHub rescanned after the K1 update: the alerts it fixed closed. Five new moderate alerts appeared, all tooling, and Dependabot opened #7, #8 and #9.

| Alert | Package (installed) | Pulled in by | Reaches the app? | Outcome |
|---|---|---|---|---|
| #21, #23 | minimatch 10.2.6 (fixed 11.0.1 / 11.0.8) | `@expo/config`, `@expo/config-plugins`, `@expo/fingerprint` | No — config and build fingerprinting | Config copies now on 11.0.11; **`@expo/fingerprint` still pins `^10.2.6`, so both stay open** |
| #22 | glob 13.0.6 (fixed 13.0.7) | `@expo/cli`, `@expo/metro-config`, `@expo/config*`, `@expo/fingerprint` | No — CLI and config | glob 13 gone (14.0.8) |
| #25 | glob ≤ 14.0.5 (fixed 14.0.6) | the above, and `glob` 7.2.3 under Jest 29 | No — CLI, config, tests | 14.0.8 for Expo; **Jest's 7.2.3 keeps it open** until Jest 30 |
| #24 | terser 5.51.2 (fixed 5.51.3) | Metro's minifier | No — build time; the leak is of source maps given to terser | 5.51.4 |

**Step one (lockfile only, in range):** `npm update terser glob minimatch uuid @expo/config-plugins @expo/config @expo/fingerprint`. `@expo/config-plugins` 57.0.13 takes `xcode` 4, which dropped `uuid` (#1).

**Step two (Carol chose it in chat, K5):** `npx expo install --fix`, Expo's SDK 57 patch upgrade: 15 packages in `package.json` (`expo` ~57.0.34, `expo-router` ~57.0.32 …), still SDK 57. `@expo/cli` 57.0.35 no longer depends on `zod` and uses `glob` 14; `@expo/metro-config` 57.0.14 replaced `glob` with `tinyglobby`. `expo install` also added the `expo-image` and `expo-web-browser` config plugins to `app.json`: both no-ops as added (read in source). Then `npm update zod` (only `eslint-plugin-react-hooks` still needs it, declaring `^3.25.0 || ^4.0.0`) gave 4.6.7, closing #9.

**Checked:** `npm run check` green (313 tests); `npx expo export --platform android` and `--platform ios` built; `npx expo install --check` up to date; `npm audit` 34 (31 moderate, 3 high, no critical). New transitive package worth naming: `2g` 1.0.1 (structured logging, maintained by an Expo team member), under `@expo/cli` → `@expo/ws-tunnel`, dev tooling.

**Still open:** #2 and #20 `decode-uri-component` — the one in the app bundle; `expo-router` 57.0.32 still uses `query-string` 7, so it waits for SDK 58 (PR #8 is that move and is not merged); safe only while v1 registers no deep-link handlers (REVIEW.md H1). #21, #23 `minimatch` 10 and #25 `glob` 7: tooling.

## 8 December, later: the last three (REVIEW.md K6)

Carol: "fix these all". None had an in-range fix; each was asked separately and the recommendation taken.

- **`decode-uri-component` (#2, #20) — vendored.** Fixed releases (0.4.0+) are `"type": "module"` with only an ESM default export; `query-string` 7.1.3 does `const decodeComponent = require('decode-uri-component')` and calls it, so overriding to 0.5.1 would hand it a namespace object. `vendor/decode-uri-component/` is upstream 0.5.1 (read in full from `npm pack`) with `export default` turned into `module.exports`, plus its MIT licence and adjusted types. Wiring: `"decode-uri-component": "file:./vendor/decode-uri-component"` in `dependencies` and `"overrides": {"decode-uri-component": "$decode-uri-component"}` — npm 10.5.0 resolved a bare `file:` override relative to `query-string`'s folder and left an "Invalid Version" lockfile entry. Measured with `'%E0'.repeat(n) + '%'`: 0.2.2 took 7.3 s at n = 500, 33 s at 1 000, 146 s at 2 000; the vendored copy about 1 ms. Test: `vendor/decode-uri-component/index.test.js`. **Correction to the question asked:** `expo-router` 58.0.34 has no `query-string` dependency, so SDK 58 does fix this; the earlier check read older 58.x releases.
- **`minimatch` 10.2.6 (#21, #23) — forced to 11.** `"overrides": {"@expo/fingerprint": {"minimatch": "^11.0.11"}}`; the stale lock entry had to be removed before npm applied it. That exposed `@typescript-eslint/typescript-estree` 8.69 (`^10.2.2`); `npm update` of the `@typescript-eslint/*` packages to 8.75 (in range, `minimatch ^11.0.1`) cleared it. `createFingerprintAsync('.', {ignorePaths: [...]})` ran.
- **`glob` 7.2.3 under Jest 29 (#25) — dismissed** as `tolerable_risk` with a comment. Jest 30's `@jest/reporters` uses `glob` ^10.3.10 (still ≤ 14.0.5); glob 14's CommonJS build sets `__esModule` with no default export, so Jest 29's `_interopRequireDefault(require('glob')).default.sync` would throw.

**Checked:** `npm run check` green (318 tests, 8 suites); `npx expo export` Android and iOS; `npx expo install --check` up to date; `npm audit` 23 moderate, 0 high, 0 critical.
