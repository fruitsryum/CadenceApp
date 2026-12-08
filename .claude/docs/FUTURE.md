# Future features — the parking lot

Everything we might build after v1, in one place, so ideas are captured without growing v1. The design brief's backlog (https://claude.ai/code/artifact/63ecad6d-a16a-4254-a6f1-ea9d7b637387, "Feature backlog") is the source of truth for what is *in* v1, v1.1 and v2; this file repeats those rows for context and adds everything beyond them. Each row has a tier and a one-line why. Decided or rejected items are marked so nobody reopens them by accident.

**How to use it.** Add ideas at the bottom of the relevant section (or under "Unsorted"), with the who/why. Claude re-tiers them at the next session and records the reasoning here. Moving something *into* v1 is Carol's call and goes through `REVIEW.md`.

**Tiers.** `v1` = must ship for the app to be worth using (locked on 1 Sept 2026) · `v1.1` = after 30 days of dogfood · `v2` = after household sharing exists · `later` = someday · `rejected` = tempting but wrong for this product (with the reason, so it is not re-proposed).

---

## 1. Accounts, backend and sync

The whole of v1 is local-only by decision (no accounts, no server, no cloud). The data model is already sync-ready (UUID v7 ids, `device_id` on every row, `updated_at` on tasks, tombstones instead of deletes, append-only logs). Everything below is what that readiness is *for*.

| Tier | Feature | Pitch, and why it sits here |
|---|---|---|
| v2 | **Household sharing** | Invite by link; shared tasks; everyone's completions union into one log so the task learns the *household's* cadence. Needs accounts and a backend. Not started until v1.1 exits and someone outside the founders has asked for it. |
| v2 | **Accounts** | Sign in with Apple / Google, or email magic link. Needed only for sharing; a solo user never sees a sign-in screen. Sign in with Apple is mandatory on iOS once any third-party sign-in exists. |
| v2 | **Backend** | Smallest thing that syncs append-only logs: options are a hosted Postgres with row-level security (Supabase-style), a single small server (PocketBase-style) on a $5 VPS, or a sync engine over SQLite (PowerSync / ElectricSQL-style). Choose when v2 starts; the merge rule is fixed already: rows union, tasks last-writer-wins by `updated_at`, tombstones win. |
| v2 | **Multi-device for one person** | Same account on phone and tablet. Falls out of sync for free; listed so it is not forgotten as a *reason* to do sync before sharing. |
| v2 | **Sync conflict rules written down** | Same task edited on two phones offline; two "Done" taps for one doing (clustering already merges them); undo of a completion that the other phone has already learned from. A one-page rules doc before any sync code. |
| v2 | **Server-side backup** | Once a backend exists, every account is backed up by construction. Until then the JSON export is the backup (v1). |
| v2 | **"Who did it last" and a fairness tally** | Rides on sharing with no new data. Points and shame stay out. |
| v2 | **Partner alert on a missed task** | Galarm's buddy reminder: if a shared task goes quiet, the other person gets one low-key note. The concrete sharing use case from the market comparison. |
| v2 | **Assignment and rotation** | Per-task owner, or rota for roommates. Carol answered REVIEW.md 17/18 on 3 Sept: households choose their own shape (partners or roommates), so the rota is a per-group setting, off by default, and a task may have several owners. |
| v2 | **Sign-off before complete** | Carol's idea (REVIEW.md B18): a per-task or per-list setting where every owner must log before the task counts as done. Off by default, because it turns a one-tap log into a wait; each person's tap is still a completion row, so the task learns from the first one. |
| later | **End-to-end encryption of synced logs** | A completion log is a full activity record. Encrypt client-side before it leaves the phone if the app ever has users who are not the three founders. |
| later | **Cloud backup without sharing** (single writer) | Push the JSON export to the user's own iCloud Drive / Google Drive automatically. Different from the *rejected* "cloud-drive sync": one writer, no merging. Worth it only if people lose phones before v2 exists. |
| later | **Import from other apps** | Todoist / TickTick / Things / SinceWhen / CycleTap exports → tasks (and completions where the export has them). Only after someone outside the household wants to switch. |
| rejected | **Cloud-drive sync without a server** | iCloud needs the paid program, Drive needs OAuth, and a two-writer file is exactly the merge problem v2 has to solve properly. (Brief.) |
| rejected | **Analytics SDK / telemetry** | All measurement is on-device and exported by hand; a trust-based reminder app does not phone home. (Brief.) |

## 2. Notifications and nudging

| Tier | Feature | Pitch, and why it sits here |
|---|---|---|
| v1.1 | **Silent "Done" from the notification** | Spike the killed-app cases on both phones; if a background Done never loses a completion, upgrade it from "opens the app" (D3). |
| v1.1 | **"Keep bugging me" per task** | Only if dogfood shows more than a quarter of nudge-driven completions come after the second follow-up, or one task in five becomes a zombie (REVIEW.md E6). |
| v1 | **"Chore days" snapping** | Snap a nudge forward to the next Sat/Sun when it falls within the task's tolerance. No learning; batches nudges onto the day you act. Pulled into v1 on 7 Dec (REVIEW.md I7): it serves the first-run "Weekends" answer to "When do you usually get to chores?". |
| v1.1 | **"Log several as done earlier…"** | A long-press on Today that replaces Bulk log (REVIEW.md I12, decided 7 Dec). Built in v1 only if the log-only week shows backdated batches; otherwise here. |
| v1.1 | **"Pause this task?" watchdog** | Offered when the snooze-to-done ratio passes 2. |
| v1.1 | **Optional evening slot** | A second check-in time, only if testers ask (D1 kept one slot on purpose). |
| v2 | **Opt-in daily digest mode** | One "Today: laundry, plants and a bill" instead of a stack. Pays off above ~5 nudges a day. |
| v2 | **Lead-time reminders for one-offs** | "Remind me 3 days before." Right for passports, wrong for errands; a trivial field. |
| v2 | **Vacation / pause mode** | Pause everything until a date; on return the engine excludes the gap. The median already absorbs one long absence, so v1 can wait. |
| v2 | **"Still doing this?" check** | At three times the interval with no log, one last nudge asks Archive / Keep. Zombie tasks erode trust. (v1 has the milder "Still on your list?" section.) |
| v2 | **Preferred-time learning** | Deliver at the hour and weekday you historically do that task. Needs ~5 completions per task to mean anything. |
| v2 | **Sensitivity dial** | Per-task Earlier / Normal / Relaxed. Only if testers say "too early" and the Why card shows the engine was right. |
| v1.1 (only if a tester asks) | **Lock-cadence flag** | Pins the learned interval and disables learning for one task (D9, REVIEW.md H3). |
| v2 | **Calendar rules** | "Every Tuesday," "the 1st." What every other to-do app has; wait for explicit requests (D9). |
| later | **Quiet hours and Focus-mode awareness** | Already implied by the single check-in slot; only matters if a delivery window ever replaces it. |
| rejected | **Minute-scale nagging (auto-snooze every 5–30 min)** | Due does this for timed one-offs; for learned nudges it is the opposite of "quiet by default". A "keep reminding me" toggle for *timed one-offs* only if a tester asks. |
| rejected | **SMS / WhatsApp delivery, sticky or full-screen prompts, escalation** | Persistence that escalates is the failure mode the engine is built to avoid. |

## 3. Engine and learning

The spec's appendix lists the upgrade paths that keep the one-sentence explanation. Each is gated on dogfood evidence, never on curiosity.

| Tier | Feature | Pitch, and why it sits here |
|---|---|---|
| v1 | **Replay / backtest harness** | Replay any exported log through the engine and report prediction error (median of expected-due − actual ÷ interval). The brief lists it as a v0 exit criterion; it is not built yet (REVIEW.md G5 recommends it as the first piece of v1). Cheap and it makes every exported log a regression test. |
| v1 | **Three-per-morning cap, digest, snooze presets** | Decided 2 Sept (REVIEW.md G3): all in v1, not v1.1. The cap is what makes "at most three reminders a day" true from the first build. |
| decided | **Snooze vs "Not yet" semantics** | Decided 2 Sept (REVIEW.md G1): Snooze teaches nothing; only "Not yet" stretches. Spec, engine and tests updated. Revisit only if the H2 tripwire fires (a quarter of nudge-driven completions coming from long snoozes); the candidate fix is "long snoozes credit at the snoozed time", never short ones. |
| v2 | **Quantile nudge** | Fit a skewed gap distribution (log-normal / Weibull) and nudge at a chosen quantile ("within 8 days, 70% of the time"). Revisit if dogfood gaps are visibly skewed. |
| v2 | **Proper censoring of "not yet"** | Kaplan–Meier-style use of censored gaps instead of the flat +15% stretch, if the stretch ever feels ad hoc. |
| v2 | **Drift / change-point detection** | If "weekly became every nine days" turns out common, a state-space estimate beats the 12-gap window. |
| v2 | **Weekly recap** | "Laundry moved from 7 to 9 days." Turns the log into a story; needs weeks of data. |
| later | **Seasonality** | Lawn in summer, furnace filter in winter. Needs a year of data per task; a 365-day seed plus Skip covers it until then. |
| later | **Cross-task priors from templates** | Template-level typical spreads ("plants are irregular, bills are metronomic") as a better prior than the flat 0.35. Authored data, no ML. |
| later | **AI or ML for alias matching** | Carol asked on 3 Sept (REVIEW.md D-dup) whether AI would beat authored aliases for duplicate detection. Not in v1 or v2: cloud models cost per call and need a server and a network (principle 7); an on-device embedding model adds tens of megabytes for a marginal gain on a forty-entry catalogue. Reconsider only if dogfood shows duplicates slipping past the aliases and word matching, measured from the diagnostics exports. |
| rejected | **Sub-daily cadences** | Session clustering makes them wrong by design; medication twice a day is a different product. (Decided; the create screen says so.) |
| rejected | **Exponential smoothing alone / habit-strength scores** | One lapse wrecks a mean; strength scores measure adherence, not cadence. (Spec appendix.) |

## 4. Design and UI upgrades

v1 uses stock components and no design system on purpose (one part-time developer). These are the upgrades once the screens exist and the copy has been used for a month.

| Tier | Feature | Pitch, and why it sits here |
|---|---|---|
| v1 | **Due-score bar on rows; due meter with "typical" and "nudge" ticks** | Already in the brief; listed so the visual language is designed once. |
| v1.1 | **Design tokens** | Spacing, type scale, three semantic colours (calm / due / overdue) in one file, so a later visual refresh is a token change, not a rewrite. |
| v1.1 | **Haptics and a Done animation** | The one-tap Done is the product's moment of satisfaction; a subtle tick + haptic, no confetti. |
| v1.1 | **App icon and name** | Blocked on the rename (REVIEW.md B1). Placeholder icon until then. |
| v1.1 | **Empty-state and "All caught up" art** | The normal resting state must not look like a dead app. One illustration, one line of copy. |
| v2 | **Custom typography and a proper dark theme pass** | Only once the brother's copy is final; type choices change line lengths. |
| v2 | **History visualisation, tolerance band** | The v1 History strip is dots plus "about every N days" (brief backlog "History and stats, lite"); drawing the tolerance band around each expected due is the v2 work. |
| v2 | **Tablet and landscape layouts** | Two-pane Today/Tasks on iPad and large phones. Low priority for a phone-first reminder app. |
| later | **Themes / accent colours** | Cosmetic; after everything above. |
| later | **Localisation** | Copy tables are keyed by tier and situation already, so this is translation plus date/duration formatting. Only when there is a non-English user. |
| later | **Accessibility audit** | VoiceOver / TalkBack labels on the due meter, reduced-motion variants, larger Dynamic Type sizes. Targets are 44 pt from day one; the audit is the second pass. |
| rejected | **Gamification (streaks, badges, confetti)** | Streaks punish the natural variance the engine is built to accept. The honest reward is "done 14 times this year". (Brief.) |

## 5. Platforms, widgets and integrations

| Tier | Feature | Pitch, and why it sits here |
|---|---|---|
| v1 | **Android home-screen widget** | Display-only: the next three due tasks, and a tap opens Today through the launcher (decided 7 Dec, REVIEW.md I8). Last in the v1 build order; "v1 if time allows, otherwise v1.1" because it is native, Android-only code for one developer (REVIEW.md H3). |
| v1.1 | **Tap-to-log on the widget** | A tap on a killed app may take the same background path D3 rejected for Done, so it is spiked next to silent Done (REVIEW.md I8). |
| v2 | **Deep-link logging** | A URL that logs a task, so Siri Shortcuts, NFC stickers on the washing machine, Tasker or Home Assistant can hit it. Works under free signing. |
| v2 | **App-icon quick actions** | Long-press the icon to log the three most frequent tasks. Cheap once usage shows which tasks those are. |
| v2 | **Natural-language quick add** | "Sheets every 2 weeks" parsed by a small offline grammar. No model, no network. |
| later | **iOS widgets and lock-screen quick log** | Needs a Swift extension and App Store distribution to reach anyone but Carol. |
| later | **Siri / App Intents; Android Assistant** | Native intents; deep links plus notification buttons get 80% of the value first. |
| later | **Apple Watch / Wear OS** | A separate target and (on iOS) a paid account; phone buttons already give one-tap logging. |
| later | **Web / PWA client** | The only fee-free way onto the brother's iPhone, but iOS web apps cannot schedule local notifications; logging-only until a server exists. |
| later | **Desktop (Mac Catalyst / Windows via RN)** | No reason until sync exists; the phone is where the tap happens. |
| later | **Calendar feed (ICS) / calendar export** | Expected dates shift with every completion; a static file is stale immediately. Maybe as a read-only "next expected" feed once sync exists. |
| later | **Supplies link** | Logging "replace filter" offers a "buy filters" to-do ahead of next time. Template data that belongs after the library is stable. |
| later | **Location-aware nudges** | Hold home chores until you are home. A permission and battery ask that clashes with "we only look at your taps". |
| rejected | **Smart-plug / IoT auto-logging** | Tiny audience, integration hell, and it removes the deliberate tap that is both the training signal and the moment of satisfaction. |
| rejected | **LLM-powered anything at runtime** | Per-request cost and a key proxy contradict a $0 local-only app; authored aliases and an offline grammar cover the forms that occur. |

## 6. Data, insights and export

| Tier | Feature | Pitch, and why it sits here |
|---|---|---|
| v1 | **JSON export / import; diagnostics export** | The phone is the only copy in a local-only app. Also how the three of you exchange logs during dogfood. |
| v1 | **Stats screen (lite)** | Laundry-moment rate, false-nudge rate, snooze-to-done, per-task prediction error, all from the three append-only tables. The brief's metrics table is the spec. |
| v2 | **CSV export** | For the one user who wants a spreadsheet. |
| later | **Time-machine view** | Scrub a task's history and watch the estimate move; the engine is pure so it is a slider over `now`. A debugging tool first, a delight second. |

## 7. Monetisation and distribution

| Tier | Feature | Pitch, and why it sits here |
|---|---|---|
| v1.1 | **Apple Developer Program ($99)** | When the brother uses it daily and Android has run 2–3 weeks without a data-loss bug (D5). TestFlight is the first thing that needs it. |
| v2 | **App Store / Play listing** | Only if REVIEW.md B16 says "business". Needs the name, icon, screenshots, privacy labels ("data not collected" is true for v1). |
| later | **Paid household tier** | The only thing worth charging for is sync hosting once a server exists. One-time unlock or a small subscription; decide with real hosting costs. |
| rejected | **Ads** | A hard no for a trust-based reminder app. |

## 8. Engineering and operations (not features, but future work)

| Tier | Item | Why |
|---|---|---|
| v1 | **GitHub repo + CI** (test, typecheck, lint on every push) | D8; the MacBook cannot build until there is a remote, and a red lint/typecheck should be impossible to miss. |
| v1 | **EAS Build (Android) + EAS Update channel** | The boyfriend's install path; JavaScript fixes ship over the air. |
| v1.1 | **Crash reporting, opt-in and privacy-respecting** | Only if a tester hits a crash nobody can reproduce; the diagnostics export may be enough for three people. |
| v1.1 | **Release checklist** | Migration snapshot test green, export/import round-trip, notification smoke test on both phones, version bump. |
| v2 | **Schema versioning for sync** | Migrations already forward-only; sync adds a wire schema that must tolerate an older phone. |

## Unsorted — add here

- (Carol / brother: one line each, with who wants it and why. Claude tiers them next session.)
-
-
