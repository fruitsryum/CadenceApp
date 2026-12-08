# Tempo — final implementation spec

A robust cadence-inference engine for learned reminders. Pure TypeScript, one module (`tempo.ts`, about 620 lines including doc comments), no I/O, no React, no storage, no `Date.now()`; every time-dependent function takes `now` (assumed finite: the app's one clock guarantees it; the engine does not validate it). All timestamps are epoch milliseconds; all durations are milliseconds.

This is Design 0 ("Tempo") with the judges' fixes applied and the praised ideas from Designs 1 and 2 grafted in:

| Concern raised by the judges | Resolution in this spec |
|---|---|
| Seed never retires (window-capped weight leaves a permanent ~14% bias) | Seed weight **fades linearly to zero as the gap window fills** (`s(k) = pseudoGaps · (1 − k/maxGaps)`). No new tunable, no cliff. |
| Nudge-feedback ratchet (compliant user drifts the estimate upward forever) | Completions made *from a nudge* are credited at the **expected-due instant the nudge represented** (`creditAt`), not at the tap. Pure compliance has a fixed point; "not yet" teaches "slower", self-initiated completions teach "faster", a snooze teaches nothing. Not the circular "nudge instant" rule of Design 1. |
| Passive users re-nudged every 24 h forever; back-off keyed on actions only | Back-off keyed on **delivered nudges** (`nudgesSinceCompletion`), settled by wall clock from `pendingNudgeAt` — no delivery callback needed (iOS-safe). Spacing scales with irregularity. Per-cycle budget (`maxNudgesPerCycle`) then quiet; **snooze always re-arms** (an explicit promise is always kept). |
| `shouldNudge` could disagree with `nextNudgeAt` | `shouldNudge` is *defined as* `nextNudgeAt !== null && nextNudgeAt <= now`. They cannot disagree. `isDue` is exposed separately for badges. |
| Fixed 4 h cluster window doesn't scale to monthly double-logs | Adaptive threshold `clamp(clusterFrac · median(rawGaps), clusterMinMs, clusterMaxMs)` (Design 1). |
| `dueScore` flat at 0 for most of the cycle; weak for sorting | Piecewise-linear ramp: 0 at anchor, 0.5 at expected due, 1.0 at the nudge point, unbounded past it (Design 2's contract). |
| "Already did it, forgot to log" | Backdated completions are first-class (`at < now`, no `creditAt`). |
| Unbounded storage | `appendCompletion` trims to `3 · maxGaps` events (derived, not a tunable). |
| Honest UI copy | `kind` gains `'blended'` (Design 2's `source`), and `confidence` maps to a nudge `tone` (Design 1). |

---

## 1. Overview

**The model is the log.** Per task, the app stores a completion log (`CompletionEvent[]`) and a small `FeedbackState`. Nothing else is learned or accumulated; every output is a deterministic function of `(task, completions, feedback, now, tuning)`.

**The math is boring on purpose.**

1. **Sessions.** Completions closer together than an adaptive threshold are one *doing* (two loads of laundry 2 h apart). A session has a `creditAt` (when this doing is credited — its first completion, or the expected-due instant if it was done from a nudge) and an `endAt` (its last completion).
2. **Cadence.** The interval is the **median** of the most recent 12 session gaps (end of one doing → credit of the next). Irregularity is **MAD × 1.4826 / median**, a robust coefficient of variation (`relSpread`).
3. **Cold start.** A seed interval counts as `pseudoGaps` (2) phantom gaps whose weight fades linearly to zero as the 12-gap window fills. Spread is always shrunk toward a prior of 0.35 with weight 2 (MAD is meaningless at k ≤ 3).
4. **Nudge point.** Expected due = anchor + effective interval. The nudge fires **half a robust standard deviation later** — metronomic tasks are pinged within ~5% of their rhythm, chaotic ones get up to 50% grace.
5. **Feedback.** "Not yet" is right-censored evidence ("you're early"): each one stretches the effective interval 15% (linear, capped 2×) until the next completion, when the stretch is discarded because the realized gap is now real data. A snooze is "yes, but not now": it moves the next nudge to the chosen instant and teaches nothing (decided 2 Sept 2026, REVIEW.md G1). Re-nudges back off linearly in units of the task's own tolerance, and stop after 5 per cycle; a snooze always re-arms.
6. **One-offs** with an explicit `dueAt` skip inference; the same Schedule shape, spacing, budget and snooze machinery apply; any completion marks them done.

One-sentence user explanation: *"We take the median of your recent gaps, wait about half your typical wobble past it, and each 'not yet' stretches it 15%; if you do it when we ask, we keep the schedule; if you do it early, we speed up; if you say 'not yet', we slow down."*

---

## 2. Tunables

Fifteen tunables. Each is named, defaulted, and justified in one line. `DEFAULT_TUNING` is deep-frozen; every public function accepts an optional `tuning` override.

**Decided 7 Dec 2026, not yet built** (REVIEW.md I2, I3; `tempo.ts` and its tests still implement the rules below this note): a sixteenth tunable, `seedTrustRatio` (default 2.5, §4.3), and a new merge-window rule (§4.1 step 3). Each lands test-first; until then the numbers in §5 and §6 describe the code as it is.

```ts
export interface Tuning {
  /** Floor of the session-merge threshold. Completions closer than this are always one doing. Default 4 h. */
  clusterMinMs: number;
  /** Session-merge threshold as a fraction of the task's median raw gap — scales merging up for slow tasks
   *  (a monthly chore double-logged 20 h apart is one doing). Default 0.15. */
  clusterFrac: number;
  /** Ceiling of the session-merge threshold: events more than a day apart never merge by scale alone. Default 24 h. */
  clusterMaxMs: number;
  /** Only the most recent N session gaps feed the estimator: bounds memory and lets the median follow cadence
   *  drift within ~N/2 completions. Also the point at which the seed has fully retired. Default 12. */
  maxGaps: number;
  /** Prior strength: a seed is worth this many phantom gaps at k = 0; the spread prior has this weight;
   *  confidence half-saturates here. One knob, one meaning. Default 2. */
  pseudoGaps: number;
  /** Prior relative spread assumed before data can speak ("chores are moderately irregular"). Default 0.35. */
  defaultRelSpread: number;
  /** Floor on relative spread: a metronomic log (MAD = 0) must not yield a zero-width nudge window. Default 0.10. */
  relSpreadFloor: number;
  /** Ceiling on relative spread: grace never exceeds the interval itself, so chaotic tasks still nudge. Default 1.0. */
  relSpreadCeil: number;
  /** How many robust standard deviations past expected-due the first nudge fires. 0 would nudge while half
   *  of past gaps were still running; 0.5 waits out the typical wobble. Default 0.5. */
  nudgeLatenessZ: number;
  /** Each "Not yet" since the last completion stretches the effective interval by this fraction
   *  (linear, not compounding). Weak evidence, small step. Snoozes do not count. Default 0.15. */
  stretchPerNotYet: number;
  /** Cap on the stretch factor: "not yet" is a hint, not a measurement; the real gap is learned at completion. Default 2.0. */
  maxStretchFactor: number;
  /** Minimum spacing between repeat nudges (actual spacing = max(this, tolerance) × nudges delivered this cycle).
   *  Also the one-off due-score ramp length and one-off re-nudge spacing. Default 24 h. */
  minRenudgeMs: number;
  /** Delivered nudges per cycle before the engine goes quiet until the user acts (in-app badge persists). Default 5. */
  maxNudgesPerCycle: number;
  /** Confidence at or above which nudge copy may be assertive ("Laundry time — you do it every 7 days"). Default 0.6. */
  confidentMin: number;
  /** Confidence at or above which copy suggests ("It's been about a week — time again?"); below is a question
   *  ("Did you do laundry recently?"). Default 0.45. */
  suggestMin: number;
}

export const HOUR = 3_600_000;
export const DAY = 86_400_000;

export const DEFAULT_TUNING: Readonly<Tuning> = Object.freeze({
  clusterMinMs: 4 * HOUR, clusterFrac: 0.15, clusterMaxMs: 24 * HOUR,
  maxGaps: 12, pseudoGaps: 2, defaultRelSpread: 0.35, relSpreadFloor: 0.10, relSpreadCeil: 1.0,
  nudgeLatenessZ: 0.5, stretchPerNotYet: 0.15, maxStretchFactor: 2.0,
  minRenudgeMs: 24 * HOUR, maxNudgesPerCycle: 5, confidentMin: 0.6, suggestMin: 0.45,
});

/** Mathematical convention, not a tunable: sigma ≈ 1.4826 × MAD for a normal distribution. */
export const MAD_TO_SIGMA = 1.4826;

/** Derived, not a tunable: raw completions kept per task. 3× the gap window so clustering losses never starve it. */
export const maxStoredCompletions = (t: Tuning = DEFAULT_TUNING): number => 3 * t.maxGaps;
```

**Preconditions (validated on entry for any non-default tuning; `RangeError` otherwise):** every field finite; `clusterMinMs > 0`; `clusterMaxMs >= clusterMinMs`; `clusterFrac >= 0`; `maxGaps` an integer `>= 1`; `pseudoGaps >= 0` (at 0 a seed carries no weight, so a task with no gaps is `'none'` even with a seed); `defaultRelSpread >= 0`; `relSpreadFloor > 0` (tolerance is never zero); `relSpreadCeil >= relSpreadFloor`; `nudgeLatenessZ >= 0` (at 0, or whenever the resulting ramp is shorter than 1 ms, the nudge point is expected-due itself and the due score jumps from 0.5 to 1 there, then rises at the one-off rate); `stretchPerNotYet >= 0`; `maxStretchFactor >= 1`; `minRenudgeMs > 0`; `maxNudgesPerCycle` an integer `>= 1`; `suggestMin <= confidentMin`.

---

## 3. API surface

```ts
// tempo.ts — pure inference engine. No I/O, no Date.now(), no Math.random(), no mutation of inputs.
// All state is plain JSON-safe data (no Infinity/NaN/undefined values are ever *stored*; optional
// fields are simply absent) and round-trips through JSON.parse(JSON.stringify(x)) unchanged.

export interface TaskSpec {
  id: string;
  /** Creation time; the scheduling anchor when there are no completions yet. */
  createdAt: number;
  /** Optional user/template seed cadence ("laundry ~7 days"). Ignored if not finite or <= 0. */
  seedIntervalMs?: number;
  /** Explicit one-off due date. When finite, ALL inference is bypassed (kind 'one-off'). */
  dueAt?: number;
}

export interface CompletionEvent {
  /** When the task was done. May be backdated (the "Did it earlier…" action). */
  at: number;
  /**
   * Present only for completions made FROM a nudge (notification action or in-app nudge banner):
   * the expected-due instant that nudge represented (Schedule.expectedDueAt at the time of the tap).
   * The estimator measures this session's gap to min(at, creditAt): doing the task when asked
   * confirms the schedule instead of feeding our own grace + your response latency back into it.
   * Build it with completionFromNudge(); never fabricate it. Absent for self-initiated/backdated completions.
   */
  creditAt?: number;
}

/** Bare numbers are accepted everywhere a log is read and mean { at: n }. */
export type CompletionInput = number | CompletionEvent;

export interface FeedbackState {
  /** "Not yet" actions since the last completion (snoozes are not counted). Drives the interval stretch. Reset by 'done' and 'skip'. */
  notYetSinceCompletion: number;
  /** Nudges DELIVERED since the last completion (settled from pendingNudgeAt by wall clock).
   *  Drives re-nudge back-off and the per-cycle budget. Reset by 'done' and 'skip'. */
  nudgesSinceCompletion: number;
  /** Explicit "ask again at" instant from a snooze. Cleared when the nudge at/after it is delivered. */
  snoozedUntil?: number;
  /** Delivery instant of the most recently delivered nudge. */
  lastNudgeAt?: number;
  /** The notification the app has scheduled (= the last Schedule.nextNudgeAt it acted on). Once
   *  now >= pendingNudgeAt the engine treats it as delivered. Do NOT persist it if the app did not
   *  actually schedule anything (e.g. notifications denied). */
  pendingNudgeAt?: number;
}

export const INITIAL_FEEDBACK: Readonly<FeedbackState> =
  Object.freeze({ notYetSinceCompletion: 0, nudgesSinceCompletion: 0 });

export type NudgeAction = 'done' | 'snooze' | 'notYet' | 'skip'; // 'notYet' is the "Not yet" button (named 'dismiss' until 2 Sept); 'skip': see the addendum
export type NudgeTone = 'question' | 'suggest' | 'confident';

export type EstimateKind =
  | 'one-off'    // explicit dueAt; no inference
  | 'none'       // no observed gaps and no seed: nothing to schedule
  | 'seed-only'  // 0 observed gaps; running on the seed
  | 'blended'    // 1..maxGaps-1 observed gaps with a seed still weighing in
  | 'observed';  // observed gaps only (no seed, or the seed has fully retired)

export interface CadenceEstimate {
  kind: EstimateKind;
  /** Blended central cadence (ms); null for 'none' and 'one-off'. */
  intervalMs: number | null;
  /** Blended, clamped relative spread (robust CV); null for 'none'/'one-off'. */
  relSpread: number | null;
  /** relSpread × intervalMs; null for 'none'/'one-off'. */
  toleranceMs: number | null;
  /** Observed session gaps actually used (post-clustering, windowed). */
  gapCount: number;
  /** Weight of the seed in the interval blend, in phantom gaps (0 when absent or retired). */
  seedWeight: number;
  /** 0..1 = evidence × regularity. Informational; drives `tone`. 0 for 'none'; 1 for 'one-off'. */
  confidence: number;
  tone: NudgeTone;
}

export type ScheduleStatus =
  | 'none'       // nothing to schedule
  | 'done'       // one-off that has a completion
  | 'waiting'    // nextNudgeAt is in the future (not yet at the nudge point, or backing off)
  | 'nudge-now'  // nextNudgeAt === now: show a nudge now
  | 'snoozed'    // an explicit snooze is pending
  | 'quiet';     // per-cycle nudge budget exhausted; badge only until the user acts

export interface Schedule {
  estimate: CadenceEstimate;
  status: ScheduleStatus;
  /** End of the last completion session (or the last skip, if later; see the addendum), or createdAt if none; null for 'none'. */
  anchorAt: number | null;
  /** 1 + stretchPerNotYet × notYetSinceCompletion, capped. 1 for one-offs. */
  stretchFactor: number;
  effectiveIntervalMs: number | null;   // intervalMs × stretchFactor
  effectiveToleranceMs: number | null;  // relSpread × effectiveIntervalMs
  /** anchorAt + effectiveIntervalMs, or dueAt for one-offs. */
  expectedDueAt: number | null;
  /** expectedDueAt + nudgeLatenessZ × effectiveToleranceMs, or dueAt for one-offs. */
  idealNudgeAt: number | null;
  /** >= 0, monotone non-decreasing in now. 0.5 = expected due (recurring); 1.0 = nudge point; > 1 overdue. */
  dueScore: number;
  /** dueScore >= 1. Use for badges/sorting; independent of snooze/budget. */
  isDue: boolean;
  /** Show a nudge right now. DEFINED AS nextNudgeAt !== null && nextNudgeAt <= now. */
  shouldNudge: boolean;
  /** When to schedule the next local notification. Always >= now. null = nothing to schedule. */
  nextNudgeAt: number | null;
  /** Settled feedback with pendingNudgeAt = nextNudgeAt. Persist this after scheduling. */
  feedback: FeedbackState;
}

export interface Session { creditAt: number; endAt: number }

/** Normalize + sort + merge a completion log into sessions. Pure. See §4.1. */
export function clusterCompletions(log: readonly CompletionInput[], tuning?: Tuning): Session[];

/** Robust cadence estimate from already-clustered sessions (§4.2–4.3). Exported for UI copy and tests. */
export function estimateCadence(sessions: readonly Session[], seedIntervalMs?: number, tuning?: Tuning, skips?: readonly number[]): CadenceEstimate;

/** Fold a delivered pending nudge into the counters (§4.6). Idempotent. Called internally by getSchedule
 *  and applyNudgeAction; exported for tests. */
export function settleFeedback(feedback: FeedbackState, now: number): FeedbackState;

/** The one call the app makes on every app-open, completion and action: log in, schedule out. */
export function getSchedule(task: TaskSpec, completions: readonly CompletionInput[],
                            feedback: FeedbackState, now: number, tuning?: Tuning, skips?: readonly number[]): Schedule;

/** Reducer for notification/in-app actions (§4.7). Settles first; always clears pendingNudgeAt.
 *  'snooze' throws RangeError unless snoozeForMs is finite and > 0. */
export function applyNudgeAction(feedback: FeedbackState, action: NudgeAction, now: number,
                                 snoozeForMs?: number): FeedbackState;

/** Build the CompletionEvent for a completion made FROM a nudge: { at, creditAt: expectedDueAt }.
 *  For one-offs / kind 'none' creditAt is omitted. Use plain { at } for self-initiated or backdated completions. */
export function completionFromNudge(task: TaskSpec, completions: readonly CompletionInput[],
                                    feedback: FeedbackState, at: number, tuning?: Tuning, skips?: readonly number[]): CompletionEvent;

/** Throws RangeError unless every tunable satisfies the preconditions in section 2. Called on entry for any non-default tuning. */
export function validateTuning(t: Tuning): void;

/** Append an event, sort by `at`, drop non-finite `at`, trim to the newest maxStoredCompletions(tuning). Pure. */
export function appendCompletion(completions: readonly CompletionInput[], event: CompletionInput,
                                 tuning?: Tuning): CompletionEvent[];

/** Median (mean of the middle two for even n). Throws RangeError on empty input. */
export function median(xs: readonly number[]): number;
/** Median absolute deviation about `center` (unscaled). Throws RangeError on empty input. */
export function mad(xs: readonly number[], center: number): number;
/** Tone from confidence using tuning.confidentMin / suggestMin. */
export function nudgeTone(confidence: number, tuning?: Tuning): NudgeTone;
```

---

## 4. Algorithm

Notation: `clamp(x, lo, hi)`; `median` = mean of the middle two for even n. Durations in ms. `T` = tuning.

### 4.1 Sessionize (`clusterCompletions`)

1. Normalize: numbers → `{ at }`. Drop events with non-finite `at`. Drop `creditAt` if non-finite. Copy; never mutate.
2. Sort by `at` ascending (stable).
3. Adaptive merge threshold from the **raw** sorted `at`s: `rawGaps = diffs(at)`;
   `thr = rawGaps.length > 0 ? clamp(T.clusterFrac × median(rawGaps), T.clusterMinMs, T.clusterMaxMs) : T.clusterMinMs`.
   Weekly logs (median raw gap 7 d → 1.05 d) clamp to 24 h; a 12 h medication log (0.15 × 12 h = 1.8 h) clamps to 4 h and does not merge; a monthly chore double-logged 20 h apart merges.

   **Decided 7 Dec, not yet built (REVIEW.md I2):** the median collapses once half the raw gaps are within one doing (a Saturday load plus a Sunday load every week learns "every 3.5 days"; three loads a weekend, 0.83 days). The window becomes `clamp(T.clusterFrac × p75(rawGaps), T.clusterMinMs, T.clusterMaxMs)` with four or more raw gaps, and `clamp(T.clusterFrac × seed, T.clusterMinMs, T.clusterMaxMs)` with fewer, so a seeded task's first weekend stays one doing. Prototype numbers from the 3 Sept review: 20 h weekend → 6.17 d, three loads → 5.96 d, monthly double-log → 29.17 d, with no change to single weekly, weekly with a 42 d lapse, every-2-days, daily or the 12 h medication case. Details decided 7 Dec (REVIEW.md K2): with fewer than four raw gaps and no seed the window is `T.clusterMinMs` (today's behaviour for a new unseeded task); `p75` interpolates linearly between ranks (a spreadsheet's PERCENTILE.INC: position `0.75 × (n − 1)` in the sorted raw gaps); no 36 h ceiling for slow tasks for now, revisited only if dogfood shows Saturday/Sunday pairs more than 24 h apart.
4. Fold left: start a new session when `at − current.endAt > thr`; otherwise extend: `endAt = at`, `creditAt = min(creditAt, min(e.at, e.creditAt ?? e.at))`. A new session starts with `endAt = at`, `creditAt = min(at, e.creditAt ?? at)`. (A `creditAt` later than its own `at` is clamped to `at` before it takes part; §5.)
5. Return sessions ascending. Exact duplicates merge for free (gap 0 ≤ thr).

Because the threshold is a median of raw gaps, a single new completion moves it by at most one rank; only events whose spacing lies between the old and new threshold can re-cluster, and this is bounded, deterministic and covered by a test.

### 4.2 Gaps

For consecutive sessions `i−1, i`: `g_i = max(creditAt_i − endAt_{i−1}, T.clusterMinMs)`. Keep only the last `k = min(m − 1, T.maxGaps)` gaps.

*Why end → credit:* the wait for the next doing starts when the last doing **ended** (anchor), and ends when the next doing is **credited** — its first completion when self-initiated, or the expected-due instant when it was done from a nudge. `anchorAt` is always the last session's `endAt` (real time), never `creditAt`.

### 4.3 Robust estimate + pseudo-count blending (`estimateCadence`)

```
seed   = finite(seedIntervalMs) && seedIntervalMs > 0 ? seedIntervalMs : undefined
s(k)   = seed ? T.pseudoGaps × max(0, 1 − k / T.maxGaps) : 0          // seedWeight: 2 → 0 as the window fills

k = 0, s = 0   → kind 'none'      (intervalMs/relSpread/toleranceMs null, confidence 0, tone 'question')
k = 0, s > 0   → kind 'seed-only' intervalMs = seed; relRaw = T.defaultRelSpread
k ≥ 1:
  medGap = median(gaps);  obsCV = MAD_TO_SIGMA × mad(gaps, medGap) / medGap
  intervalMs = (k × medGap + s × seed) / (k + s)
  relRaw     = (k × obsCV + T.pseudoGaps × T.defaultRelSpread) / (k + T.pseudoGaps)
  kind       = s > 0 ? 'blended' : 'observed'

relSpread   = clamp(relRaw, T.relSpreadFloor, T.relSpreadCeil)
toleranceMs = relSpread × intervalMs
n           = k + s
evidence    = n / (n + T.pseudoGaps)
regularity  = 1 − min(relSpread, 1) / 2
confidence  = evidence × regularity                       // one-off: 1; none: 0
tone        = nudgeTone(confidence)
```

- **Seed trust (decided 7 Dec, not yet built; REVIEW.md I3):** once `k >= 1`, if `medGap / seed > T.seedTrustRatio` or `seed / medGap > T.seedTrustRatio` (default 2.5), `s = 0` in the interval blend; the spread prior is seed-independent already and stays. A "weekly" seed on a quarterly chore otherwise still says 7 d after a full cycle. The app's Why card then offers "Looks more like every ~3 months. Update the guess?" (one tap, no dialog).
- **Seed fade:** at k = 1 the seed weighs 1.833 gaps (data 35%); k = 3 → 1.5 (data 67%); k = 6 → 1.0 (86%); k = 12 → 0 (100%, kind 'observed'). Data weight `k / (k + s(k))` is continuous and strictly increasing in k — no cliff.
- **Spread shrinkage is permanent and seed-independent** (weight `pseudoGaps` toward 0.35): a seed says nothing about regularity, and the residual 2/(k+2) pull at large k is a mild regularizer against overconfidence, not a bias in the interval.
- **Median/MAD justification:** breakdown point 50% — gaps `[7,7,7,42,7,7,7]` leave both untouched. Recency comes from windowing, not decay weights (zero extra tunables).

### 4.4 "Not yet" stretch

```
stretchFactor         = min(T.maxStretchFactor, 1 + T.stretchPerNotYet × notYetSinceCompletion)   // one-off: 1
effectiveIntervalMs   = intervalMs × stretchFactor
effectiveToleranceMs  = relSpread × effectiveIntervalMs
```
A "not yet" is right-censored evidence ("the true gap this cycle exceeds our estimate"). A snooze is not: it means "yes, but not now", moves the next nudge to `snoozedUntil` and leaves the counter alone. **Decided 2 Sept 2026 (REVIEW.md G1)** after a simulation: with the original rule (snooze counted like "not yet") a user who snoozes one day every cycle and then completes from the snoozed nudge drifted a weekly estimate from 7 d to 8.05 d after 7 cycles, 9.26 d after 14 and 10.75 d after 24; with a non-teaching snooze it stays at exactly 7 d. The stretch lives only until the next completion: `'done'` resets the counter, because the realized gap then enters the median as a real measurement (keeping the stretch would double-count). If that completion was made from a nudge, its `creditAt` is the *stretched* expected-due instant, so the "slower" lesson is written into the log honestly (see §4.9).

### 4.5 Due math

```
Recurring (kind seed-only | blended | observed):
  anchorAt      = max(last session endAt (else task.createdAt), every skip)   // addendum: a skip restarts the cycle
  expectedDueAt = anchorAt + effectiveIntervalMs
  idealNudgeAt  = expectedDueAt + T.nudgeLatenessZ × effectiveToleranceMs
  dueScore      = now <= expectedDueAt
                    ? max(0, 0.5 × (now − anchorAt) / effectiveIntervalMs)
                    : 0.5 + 0.5 × (now − expectedDueAt) / (T.nudgeLatenessZ × effectiveToleranceMs)
  spacingMs     = max(T.minRenudgeMs, effectiveToleranceMs)

One-off (finite task.dueAt takes precedence over everything):
  if any finite completion exists → status 'done', dueScore 0, isDue false, nextNudgeAt null.
  expectedDueAt = idealNudgeAt = dueAt;  dueScore = max(0, 1 + (now − dueAt) / T.minRenudgeMs)
  spacingMs     = T.minRenudgeMs;  stretchFactor 1;  estimate.kind 'one-off', confidence 1, tone 'confident'

kind 'none': dueScore 0, isDue false, nextNudgeAt null, status 'none'.
isDue = dueScore >= 1
```
`dueScore` is continuous, monotone non-decreasing in `now`, exactly 0.5 at expected due (recurring) and exactly 1.0 at `idealNudgeAt` in both kinds, unbounded above — usable for list sorting throughout the cycle. Metronomic weekly task: nudge at 7 d + 0.5 × 0.7 d = 7.35 d. Chaotic task (relSpread 1.0): nudge at 1.5× its interval.

### 4.6 Delivery settlement (`settleFeedback`)

The engine assumes a scheduled notification was delivered once wall-clock time passes it; no delivery callback is required (iOS cannot run code at local-notification delivery).

```
if pendingNudgeAt is finite and pendingNudgeAt <= now:
  lastNudgeAt            = pendingNudgeAt
  nudgesSinceCompletion += 1
  drop pendingNudgeAt
  if snoozedUntil is set and snoozedUntil <= pendingNudgeAt: drop snoozedUntil   // the snooze promise was kept
else: unchanged
```
Idempotent (a second call at the same `now` is a no-op because `pendingNudgeAt` is gone).

### 4.7 Next nudge (`getSchedule`)

```
fb = settleFeedback(feedback, now);  N = fb.nudgesSinceCompletion
if kind 'none' or one-off 'done':           nextNudgeAt = null
else if fb.snoozedUntil is set:             nextNudgeAt = max(fb.snoozedUntil, now)      // explicit promise: overrides ideal, floor AND budget
else if N >= T.maxNudgesPerCycle:           nextNudgeAt = null                            // status 'quiet'
else:
  floor       = fb.lastNudgeAt == null ? −∞ : fb.lastNudgeAt + N × spacingMs          // linear back-off: 1, 2, 3 … spacings
  nextNudgeAt = max(idealNudgeAt, floor, now)

shouldNudge = nextNudgeAt !== null && nextNudgeAt <= now       // ⇔ nextNudgeAt === now
status      = none/done as above; else snoozedUntil set → (shouldNudge ? 'nudge-now' : 'snoozed');
              else nextNudgeAt === null → 'quiet'; else shouldNudge ? 'nudge-now' : 'waiting'
Schedule.feedback = { ...fb, pendingNudgeAt: nextNudgeAt ?? absent }
```
Invariants: `nextNudgeAt >= now` whenever non-null; `shouldNudge ⇔ nextNudgeAt === now`; for a fixed settled `FeedbackState` (no `pendingNudgeAt`), `shouldNudge` is monotone non-decreasing in `now`.

A metronomic weekly task ignored by the user is nudged at ideal, +1 d, +3 d, +6 d, +10 d (spacing 1 d × N), then goes quiet with the in-app badge still showing. An irregular monthly task (tolerance 10.5 d) is nudged at ideal, +10.5 d, +31.5 d, +63 d, +105 d — repeat nudges are as sparse as the task is uncertain.

**App contract.** On every app-open, completion and action: `s = getSchedule(...)`; if `s.shouldNudge` show the nudge in-app; cancel the task's pending local notification and, if `s.nextNudgeAt > now`, schedule one there; persist `s.feedback` as returned. When `s.nextNudgeAt === now` the in-app nudge *is* the delivery, so `pendingNudgeAt = now` must be persisted and settles on the next call; strip `pendingNudgeAt` only when nothing will reach the user (for example notifications are denied and `nextNudgeAt > now`). Which completions count as "from a nudge" is decided by **state, not surface** (decided 7 Dec, REVIEW.md I1): any Done on a recurring task whose current cycle has a delivered nudge (`nudgesSinceCompletion >= 1` after settlement, or `isDue`), landing before the next check-in slot, is built with `completionFromNudge(task, log, feedback, now)` whether it came from the notification, the Today row, the detail screen or a digest morning; a Done before `expectedDueAt` with no nudge delivered this cycle, and every backdated completion, is a plain `{ at }`. Without this rule a person who is nudged at 9:00 and taps the Today row at 19:00 drifts a weekly task from 7 d to 11 d in 24 cycles; with it the estimate holds at 7 d.

### 4.8 Action reducer (`applyNudgeAction`)

All branches first `fb = settleFeedback(feedback, now)` and drop `pendingNudgeAt` (the app reschedules from the next `getSchedule`).

- `'done'` → returns `INITIAL_FEEDBACK` (counters 0, no `snoozedUntil`, no `lastNudgeAt`, no `pendingNudgeAt`). The caller appends the completion event separately.
- `'snooze'` → requires finite `snoozeForMs > 0` (else `RangeError`). Returns `{ ...fb, snoozedUntil: now + snoozeForMs }`; the "not yet" counter is untouched, because a snooze is "yes, but not now" and teaches nothing (decided 2 Sept). Budget and back-off are bypassed while `snoozedUntil` is set; after it is delivered, `nudgesSinceCompletion` keeps counting, so a user who snoozes every nudge is always answered but never nagged beyond what they asked for.
- `'notYet'` (the "Not yet" button: "you're early"; named `'dismiss'` until 2 Sept) → `{ ...fb, notYetSinceCompletion + 1 }`. A not-yet leaves `snoozedUntil` in place: the snooze promise is still kept (pinned by a test, 3 Sept). Only wire this to an explicit action; a notification merely swiped away must call nothing (silence is not signal). If the task is already quiet it stays quiet; the stretch applies to `expectedDueAt` either way.

### 4.9 Anti-ratchet: crediting nudge-driven completions

Without a guard, a compliant user who completes L hours after each nudge records `interval + 0.5·tolerance + L` every cycle and the estimate drifts upward without bound (≈ +5%/half-window even with L = 0 under Design 1's "credit at the nudge instant" rule, +48%/year for weekly tasks). Tempo credits a nudge-driven completion at **`creditAt = expectedDueAt`** (the instant the nudge said the task fell due, including any stretch in force):

- **Complete from the nudge** → recorded gap = effective interval → fixed point; the schedule is confirmed, not inflated.
- **"Not yet", then complete from the re-nudge** → recorded gap = stretched interval (×1.15 per "not yet") → the estimate grows: "not yet" teaches *slower*, and it stops growing exactly when the user stops saying it.
- **Snooze, then complete from the snoozed nudge** → recorded gap = the unstretched effective interval → fixed point: "yes, but not now" says nothing about the cadence (test 33; 24 snooze-a-day cycles hold a weekly estimate at exactly 7 d).
- **Complete on your own before the nudge** (list, or backdated) → recorded gap = real time → the estimate shrinks: doing it early teaches *faster*.
- **Ignore nudges, then complete from a later one** → credited at the same expected due: silence is not signal.

The estimate therefore moves only when the user tells it something, and it converges from above (via early completions) and from below (via "not yet"). `min(at, creditAt)` guards against a stale/early `creditAt`.

---

## 5. Edge cases

- **Clustered events:** 2 h apart → one session; a burst of 6 logs in 3 h contributes zero gaps. Monthly chore logged twice 20 h apart → one session (adaptive threshold hits the 24 h ceiling). 12 h medication → threshold floors at 4 h, not merged.
- **Unsorted / duplicate / non-finite timestamps:** copied, sorted, duplicates fold, NaN/±Infinity `at` dropped, non-finite `creditAt` dropped. Bare numbers accepted as events.
- **Outlier lapse:** `[7,7,7,42,7,7,7]` d → interval 7 d, spread unchanged.
- **Metronomic log:** MAD = 0 → relSpread floors at 0.10.
- **Chaotic log:** observed CV > 1 → relSpread ceils at 1.0; the nudge still arrives at 1.5× the interval.
- **0 completions, no seed:** kind 'none'; 0 completions + seed: anchored at `createdAt`; 1 completion + seed: anchored at it, interval = seed; 1 completion, no seed: kind 'none'.
- **Exactly 1 gap:** spread = (0 + 2×0.35)/3 = 0.2333, not a razor-thin window.
- **Seed contradicts data:** seed 7 d vs observed 10 d → 8.06 d (k=1), 9.0 d (k=3), 9.57 d (k=6), 10 d (k=12, kind 'observed'). No cliff.
- **Cadence drift:** weekly → biweekly flips the median once 7 of 12 windowed gaps are new (6 of 12 gives the midpoint 10.5 d).
- **Long dormancy:** dueScore grows past 1, nextNudgeAt clamps to `now`, then back-off + budget prevent a nag storm.
- **Passive ignoring:** back-off (1, 2, 3, 4 spacings) then quiet after 5 delivered nudges; badge persists; any action re-arms as described.
- **Phone off / app closed:** delivery is settled by wall clock; the 5-nudge budget spans ≥ 10 spacings (≥ 10 days), so a weekend outage consumes at most one or two.
- **Snooze while quiet:** always honored (`nextNudgeAt = snoozedUntil`); after delivery the budget check resumes.
- **`snoozedUntil` in the past with no pending nudge:** `nextNudgeAt = now` (nudge-now), then settled and cleared on the next call.
- **Done after "not yet":** stretch vanishes; the realized gap (credited at the stretched due if done from the nudge) is now in the median — no double counting.
- **Backdated completion ("did it earlier"):** sorts into place, may move the anchor backward; no `creditAt`, so it teaches the real gap. If it lands within the threshold of an existing session it merges.
- **`creditAt > at` or before the previous session end:** `min(at, creditAt)` and the `clusterMinMs` gap floor neutralize it.
- **One-off with seed and/or completions:** `dueAt` wins; any completion → 'done'. `dueAt <= createdAt` → immediately due (dueScore ≥ 1), no NaN. `dueAt` non-finite → treated as absent (recurring).
- **Seed ≤ 0 / NaN / Infinity:** treated as absent.
- **Future-dated completion (clock skew):** kept; `now < anchorAt` → dueScore 0; self-corrects with time.
- **Same-instant double call:** determinism holds for identical inputs; a second call with the *returned* feedback at the same `now` settles the `pendingNudgeAt = now` nudge (one delivery per acted-on schedule).
- **Empty `median`/`mad`:** throw RangeError; the engine never calls them empty.
- **Purity:** no `Date.now`, `Math.random`, module state; inputs never mutated; all outputs JSON-safe.
- **Non-finite `now`:** not validated. `NaN` or `±Infinity` propagate into `dueScore`, `nextNudgeAt` and `feedback.pendingNudgeAt` without throwing (verified 2 Sept). The one-clock rule is the guard. **Decided 7 Dec, not yet built (REVIEW.md G5):** every public function that takes `now` throws `RangeError` when it is not finite, pinned by one test.
- **Overlapping sessions handed to `estimateCadence`** (a session whose `creditAt` precedes the previous session's `endAt`): the gap floors at `clusterMinMs`, as for a stale `creditAt`. `clusterCompletions` never produces such sessions.
- **Persisted-data hygiene (added 2 Sept):** non-finite or negative counters read as 0; non-finite or `null` `snoozedUntil` / `lastNudgeAt` / `pendingNudgeAt` read as absent; a key is never emitted with an `undefined` value. A non-finite `createdAt` cannot anchor a task: recurring with no completions and no skips -> `'none'`; one-off -> the anchor falls back to `dueAt`. `estimateCadence` sorts its sessions defensively.

---

## 6. Test plan (Jest; ordered)

All expected numbers below are derived from `DEFAULT_TUNING`. Policy (clarified 2 Sept): the worked numbers are pinned in the suites as **literals on purpose**, so a tunable change fails loudly and the literals are then updated together with this section; alongside them the suites check the formulas against the imported `DEFAULT_TUNING` (and against overrides in the tuning suite), so the two cannot silently diverge. `t0` is any fixed epoch. Use `toBeCloseTo(x, 6)` for non-integer ms values.

1. **Helpers.** `median([1,2,3,4]) = 2.5`; `median([7]) = 7`; `median([3,42,7]) = 7`; `median([])` throws RangeError; `mad([7,7,7,42], 7) = 0`; `mad([3,10,5,14,4], 5) = 2`; `nudgeTone(0.6) = 'confident'`, `nudgeTone(0.45) = 'suggest'`, `nudgeTone(0.4499) = 'question'`.
2. **Clustering, fixed floor.** `[t0, t0+2h, t0+3h, t0+50h]` → sessions `[{creditAt t0, endAt t0+3h}, {t0+50h, t0+50h}]`; same result for shuffled input and with a NaN inserted; input array not mutated (freeze it). Bare numbers and `{at}` objects give identical sessions.
3. **Clustering, adaptive threshold.** Monthly: `[0, 30d, 30d+20h, 60d, 90d]` → 4 sessions (the 20 h pair merges; median raw gap 29.58 d × 0.15 clamps to 24 h). Medication: 8 events 12 h apart → 8 sessions (0.15 × 12 h clamps up to 4 h; 12 h > 4 h). Weekly with one double-log 2 h apart → weekly sessions only; `gapCount` equals weekly gaps; no gap < 24 h.
4. **`creditAt` in sessions.** Session `[{at: t0+8d, creditAt: t0+7d}, {at: t0+8d+2h}]` after a session ending at `t0` → `creditAt = t0+7d`, `endAt = t0+8d+2h`, gap = 7 d. `creditAt > at` → credit = at. `creditAt` before the previous `endAt` → gap = `clusterMinMs`.
5. **Metronomic weekly.** 8 completions 7 d apart, no seed → kind 'observed', `intervalMs = 7d`, `relSpread = 0.10` (raw 0.7/9 = 0.0778 floored), `toleranceMs = 0.7d`, `gapCount 7`, `seedWeight 0`, confidence = 7/9 × 0.95 = 0.738889 → 'confident'; `expectedDueAt = last + 7d`, `idealNudgeAt = last + 7.35d`.
6. **Outlier robustness.** Gaps `[7,7,7,42,7,7,7]` d → identical `intervalMs`, `relSpread`, `toleranceMs` to test 5 (k = 7). Document in the test that the mean would be 12 d.
7. **Windowing / drift.** 14 completions 7 d apart then biweekly: after 6 biweekly gaps `intervalMs = 10.5d` exactly; after 7 → `14d`; with 8 biweekly gaps, altering the completion 13 gaps back changes nothing.
8. **Cold start, seed only.** `createdAt t0`, seed 7 d, no completions → kind 'seed-only', `intervalMs 7d`, `relSpread 0.35`, `toleranceMs 2.45d`, `seedWeight 2`, confidence 0.4125 → 'question'; `anchorAt = t0`, `expectedDueAt = t0+7d`, `idealNudgeAt = t0+8.225d`; `dueScore(t0+3.5d) = 0.25`, `dueScore(t0+7d) = 0.5`, `dueScore(t0+8.225d) = 1`; `shouldNudge` false at `t0+8.225d−1ms`, true at `t0+8.225d`.
9. **Seed fade trajectory.** Seed 7 d, observed 10 d gaps: k=1 → `137/17 d` (8.058824 d), kind 'blended', `seedWeight 1.8333`; k=3 → `9.0d` exactly (`seedWeight 1.5`); k=6 → `67/7 d` (9.571429 d); k=12 → `10d` exactly, kind 'observed', `seedWeight 0`; no seed → `10d` at every k. Assert data weight is strictly increasing over k = 1..12.
10. **Spread shrinkage at k=1.** Single 10 d gap, no seed → `relSpread = 0.233333`, `toleranceMs = 2.333333d`, confidence = 1/3 × 0.883333 = 0.294444 → 'question'.
11. **Irregular task.** Gaps `[3,10,5,14,4]` d → `intervalMs 5d`; obsCV = 1.4826 × 2 / 5 = 0.59304; `relSpread = (5 × 0.59304 + 0.7)/7 = 0.523600`; `toleranceMs = 2.618d`; `idealNudgeAt = anchor + 6.309d`; spacing = 2.618 d (> 1 d); confidence = 5/7 × 0.7382 = 0.527286 → 'suggest'. Metronomic weekly spacing = 1 d (tolerance 0.7 d < minRenudgeMs).
12. **Spread ceiling.** Gaps `[2,30,4,40,6,50]` d → median 18 d, MAD 15 d, obsCV 1.2355, raw 1.014 → `relSpread = 1.0`, `idealNudgeAt = anchor + 27d`. (Corrected 2 Sept: the original `[1,30,2,40,3,50]` has a 1-day gap that equals the 24 h clustering ceiling and therefore merges into a session, giving 5 gaps and a median of 30 d; that case is now a separate clustering test.)
13. **dueScore contract.** For tests 5, 8, 11 and a one-off: sweep `now` over 10k ascending points → non-decreasing; `dueScore(anchorAt) = 0`, `(expectedDueAt) = 0.5` (recurring), `(idealNudgeAt) = 1`, `(idealNudgeAt + 2×z×tol) = 2`; `now < anchorAt` → 0; `isDue ⇔ dueScore >= 1`.
14. **Stretch.** After 3 `'notYet'` actions → `stretchFactor 1.45`, `effectiveIntervalMs = 1.45 × intervalMs`, `expectedDueAt` moved accordingly; after 20 → exactly 2.0. One-off: stretch stays 1 after not-yets.
15. **Snooze scheduling.** Overdue weekly task, `'snooze'` 3 d at `now` → `snoozedUntil = now+3d`, `notYetSinceCompletion` unchanged at 0 (a snooze does not stretch), `pendingNudgeAt` absent; `getSchedule` → `nextNudgeAt = now+3d`, status 'snoozed', `feedback.pendingNudgeAt = now+3d`. `'snooze'` without `snoozeForMs`, with 0, or with NaN → RangeError. Snoozing at `now` a task whose `idealNudgeAt` is later than `now+3d` still yields `nextNudgeAt = now+3d`.
16. **Settlement.** `{pending: T}` at `now = T−1` → unchanged; at `now = T` → `lastNudgeAt T`, `N 1`, no pending; calling again → no-op. With `snoozedUntil = T` and `pending = T` → `snoozedUntil` cleared at `now >= T`. With `snoozedUntil = T+1d` and `pending = T` → `snoozedUntil` kept.
17. **Linear back-off then quiet (passive user).** Metronomic weekly, ideal at `T`. Simulate app opens: at `T+1h` with `{pending: T}` → `nextNudgeAt = T+1d` (floor `T + 1×1d`), status 'waiting', `feedback.pendingNudgeAt = T+1d`; then at `T+1d+1h` → `T+3d`; then `T+6d`; then `T+10d`; then at `T+10d+1h` → `N = 5`, `nextNudgeAt null`, status 'quiet', `isDue true`, `shouldNudge false`. Irregular task from test 11 → same ladder in 2.618 d units.
18. **Snooze re-arms quiet.** From the quiet state, `'snooze'` 2 d → `nextNudgeAt = now+2d`; after delivery (`N = 6`) → quiet again; a second snooze is again honored. `'notYet'` from quiet → still quiet, `stretchFactor` grows.
19. **shouldNudge/nextNudgeAt invariant.** Property test over seeded-random logs, feedback states and `now`: `nextNudgeAt === null || nextNudgeAt >= now`; `shouldNudge === (nextNudgeAt === now)`; `nextNudgeAt === null` only when status is 'none', 'done' or 'quiet'. For fixed feedback without `pendingNudgeAt`, `shouldNudge` never flips true→false over an ascending sweep.
20. **Done resets.** After 3 "not yet"s, a snooze and 2 delivered nudges, `applyNudgeAction('done')` → deep-equals `INITIAL_FEEDBACK`; appending the completion and calling `getSchedule` shows `stretchFactor 1` and the new gap inside the window.
21. **Anti-ratchet, compliance (fixed point).** Start with 13 completions 7 d apart. Run 24 cycles: at each cycle's `idealNudgeAt` deliver the nudge (`pending`), 26 h later append `completionFromNudge(...)` (assert `creditAt === expectedDueAt`) and apply `'done'`. Assert `intervalMs === 7d` exactly after every cycle. **Control:** identical run appending `{ at }` without `creditAt` → gaps 8.4333 d; `intervalMs = 8.4333d` after 7 cycles and `> 9.5d` after 24 — proving the guard is load-bearing.
22. **Learning slower via "not yet" (convergence).** 13 completions 5 d apart; each cycle the user says "not yet" to the first nudge, then completes from the back-off re-nudge (`completionFromNudge`, `creditAt = anchor + 5.75d`). After 7 cycles `intervalMs = 5.75d` exactly; after 14 cycles `6.6125d` exactly (each cycle records the stretched due). Then stop: the interval stays put (fixed point).
23. **Learning faster via self-initiation.** 13 completions 10 d apart; each cycle append `{ at: anchor + 7d }` (no nudge) → after 7 cycles `intervalMs = 7d`.
24. **Backdating.** Weekly task nudged at `anchor+7.35d`; user answers "did it 2 days ago" → `appendCompletion(log, { at: now−2d })` → `anchorAt = now−2d`, `expectedDueAt = now+5d`, no immediate re-nudge; the recorded gap is the true 5.35 d.
25. **One-off lifecycle.** `dueAt = t0+3d`, `createdAt t0`: kind 'one-off', confidence 1, tone 'confident', `dueScore(t0) = 0`, `(t0+2d) = 0`, `(t0+2.5d) = 0.5`, `(t0+3d) = 1`, `(t0+4d) = 2`; `shouldNudge` false at `dueAt−1ms`, true at `dueAt`; ignored → re-nudges at `+1d, +3d, +6d, +10d` then quiet; `'snooze'` 1 d → `nextNudgeAt = now+1d`; any completion (even with seed and a snooze pending) → status 'done', `nextNudgeAt null`, `dueScore 0`. `dueAt <= createdAt` → `isDue` true at `createdAt`. A one-off with 5 completions and a seed never infers.
26. **Kind 'none'.** No completions, no seed → `{ intervalMs null, dueScore 0, isDue false, shouldNudge false, nextNudgeAt null, confidence 0, status 'none' }`; one completion and no seed → same.
27. **Confidence ordering & tones.** seed-only (0.4125, 'question') < 1 gap no seed (0.2944, 'question')?—no: assert exact values and that 2 tight gaps no seed = 0.5 × 0.9125 = 0.45625 → 'suggest', 4 tight gaps = 4/6 × 0.941667 = 0.627778 → 'confident', 12 tight gaps = 12/14 × 0.95 = 0.814286 → 'confident'; 3 × 10 d gaps + seed 7 d → n = 4.5, relSpread 0.14, confidence 0.643846 (= 4.5/6.5 × 0.93; corrected 2 Sept, the earlier 0.643956 was a typo) → 'confident'.
28. **Degenerate same-day log.** 6 events within 3 h + seed 7 d → one session, kind 'seed-only', `anchorAt` = the last event.
29. **Clock skew.** One completion at `now+2d`, seed 7 d → no throw, `dueScore 0`, `nextNudgeAt = now+2d+8.225d`.
30. **appendCompletion.** Appends, sorts, drops non-finite `at`, trims 37 events to the newest 36; result is a new array; input untouched.
31. **completionFromNudge.** Returns `{ at, creditAt: schedule.expectedDueAt }` for recurring kinds (with stretch applied after not-yets); `{ at }` for one-off and 'none'.
32. **Tuning override / determinism / purity.** `clusterMinMs = 1h` splits the 2 h pair in test 2; two calls with deep-equal inputs are deep-equal; every input (task, log, feedback, tuning) is `Object.freeze`d across the suite without throws; `JSON.parse(JSON.stringify(schedule.feedback))` reproduces identical outputs; a source-text assertion finds no `Date.now`, `Math.random`, or `new Date` in `tempo.ts`; every `Tuning` key is referenced in the module.
*To add with the 7 Dec decisions, test-first:* I2 — "two-sitting weekend for 12 weeks", "three loads per weekend", "monthly double-logged every month", "first weekend, three loads, seed 7 d" (test 3's numbers are re-derived then); I3 — a weekly seed on a 90 d chore drops out of the blend after the first real gap; G5 — a non-finite `now` throws `RangeError`.

33. **Snooze is not evidence (added 2 Sept).** 13 completions 7 d apart; each cycle the user snoozes the first nudge 1 d, then completes from the snoozed nudge. `stretchFactor` stays 1, `nextNudgeAt = fired + 1d`, `creditAt = anchor + 7d`, and `intervalMs = 7d` exactly after every one of 24 cycles.

---

## 7. What v1 does NOT model

- **Sub-daily cadences and time-of-day.** Gaps shorter than `clusterMinMs` cannot exist; nothing is said about *when in the day* to deliver — quiet hours and delivery-time preferences belong to the notification layer.
- **Calendar alignment.** No "the 1st of the month", "every Monday", RRULE-style fixed schedules, or DST/timezone awareness: all arithmetic is epoch-ms; a 23 h civil day changes nothing.
- **Trend, seasonality, or cadence forecasting** beyond the windowed median (weekly→biweekly drift is followed; "getting slower every month" is not extrapolated).
- **Cross-task or cross-user learning**, priors from other users, or template libraries beyond a single seed interval.
- **Bayesian/probabilistic machinery.** Median + MAD + pseudo-counts is the whole estimator, chosen so a user can follow it.
- **Delivery verification.** The engine assumes a scheduled notification was delivered once `now >= pendingNudgeAt`; the app must not persist `pendingNudgeAt` when it did not schedule.
- **Long dormancy credit.** A completion made from the in-app nudge after a long absence (60 days on a weekly task) is credited at the expected due, so the recorded gap is 7 d, not 60 d ("silence is not signal"; verified 2 Sept). A completion from the list records the true 60 d gap, which the median then ignores as an outlier. Both leave the estimate at 7 d.
- **More than one pending notification per task.** The engine models exactly one (`pendingNudgeAt`). The app *does* pre-register follow-up rungs (decision D2: rung 0 plus two follow-ups, each derived by simulating "delivered and unanswered" through `getSchedule`). On the next run it must fold **every** registration whose fire time has passed, in time order, one `settleFeedback({ ...fb, pendingNudgeAt: fireAt }, now)` per fired registration, so `nudgesSinceCompletion` and `lastNudgeAt` are honest. Verified 2 Sept: after rungs at +7.35, +8.35 and +10.35 d all fired and the app opens two days later, folding all three gives N = 3 and the next nudge a day later; folding only one gives N = 1 and an immediate re-nudge on open. `pendingNudgeAt` is always the fire time actually handed to the OS (after check-in snapping), never `idealNudgeAt`. Snapping (decided 7 Dec, REVIEW.md I4) picks the earliest check-in slot at or after `expectedDueAt − 0.5 × effectiveToleranceMs`, not the first slot after `idealNudgeAt`: forward-only snapping nudged a daily task every other day. The snapped time can therefore precede `idealNudgeAt`; settlement still counts it as delivered at the snapped time.
- **Reading "nudge now" back.** `nextNudgeAt === now` is consumed by settlement: once the app persists `pendingNudgeAt = now`, every later call (even at the same `now`) returns `'waiting'` with the next rung. The in-app nudge must therefore come from the scheduler's stored output, and a "due now" list must use `isDue`, not `shouldNudge`.
- **Partial or fractional completions** ("did half the laundry"), and task dependencies.

---

## Addendum (1 Sept 2026): skip events

Decided after the panel: v1 includes a **Skip this time** action ("not this cycle", e.g. no lawn in January), distinct from `'done'` and `'notYet'`.

- A skip is recorded as an event `{ at, kind: 'skip' }` in the same log the app folds feedback from (`nudge_events`), never as a completion.
- **Anchor:** `anchorAt = max(last session endAt, last skip at)`. The cycle restarts from the skip.
- **Gaps:** any session gap that spans a skip (previous session `endAt` < skip `at` < next session `creditAt`) is **excluded** from the estimator, so a skipped cycle neither shortens nor lengthens the median. `gapCount` counts only the gaps that are used.
- **Feedback:** `applyNudgeAction(fb, 'skip', now)` returns `INITIAL_FEEDBACK` exactly like `'done'` (counters, `snoozedUntil`, `lastNudgeAt` and `pendingNudgeAt` all cleared): the cycle is over.
- **Order:** exclusion happens before windowing. The last `maxGaps` *used* gaps are kept, so a skip inside the window extends its reach by one session.
- **One-offs:** skip is not offered.
- **Pause and resume (decided 7 Dec, REVIEW.md I5; app layer, no engine change):** after the second consecutive skip the app shows one inline hint, "Pause until spring?" (never a dialog). A paused task registers no notifications. Resuming writes a skip event at the resume instant, so the anchor restarts there and the paused gap is excluded by the rule above; without it the spring anchor is the October completion and the task is instantly due. Scheduler test: "paused tasks register nothing; resume anchors at resume".
- API: `getSchedule`, `estimateCadence` and `completionFromNudge` take an optional `skips: readonly number[]` (epoch ms) after `tuning`. `clusterCompletions` does not: sessions carry no skip information; exclusion happens when gaps are formed. `applyNudgeAction` accepts `'skip'`. Tests to add: skip moves the anchor; the spanning gap is dropped and the estimate is unchanged; a skip immediately followed by a completion counts a normal gap from the skip's next session onward; `nextNudgeAt` after a skip = skip + effectiveInterval + grace.

---

## Appendix (1 Sept 2026): related models, and why not Anki

**Anki / spaced repetition (SM-2, FSRS).** Same shape (one interval per item, anchored on the last event, adjusted by a small grade) but the opposite goal: Anki *prescribes* the interval and stretches it multiplicatively while recall holds; Tempo *estimates* an interval that is a fact about the user's life. Running Anki's loop on chores would push laundry to once a quarter. Worth borrowing: FSRS's smooth retrievability curve as a mirror-image "probability this is needed by now" for the due meter (cosmetic; the piecewise ramp in §4.5 stays for v1).

**What Tempo is, in textbook terms.** A robust location/scale estimate (median, MAD) of inter-arrival times under a renewal-process view of completions, with a pseudo-count (Bayesian-style) prior from the seed that fades as evidence arrives, and "not yet" treated as a right-censored observation (a snooze is not evidence, G1).

**Upgrade paths that keep the one-sentence explanation:**
1. *Quantile nudge.* Fit a skewed gap distribution (log-normal or Weibull) and nudge at a chosen quantile ("within 8 days, 70% of the time"). §4.5's median + 0.5×tolerance is the two-number approximation. Revisit if dogfood gaps are visibly skewed.
2. *Proper censoring.* Kaplan–Meier-style use of "not yet" gaps instead of the flat +15% stretch (§4.4), if the stretch ever feels ad hoc.
3. *Drift.* A state-space/Kalman estimate or change-point detection if "weekly became every nine days" turns out to be common; the 12-gap window handles it slowly today.

**Neighbours in other fields:** period trackers (median of recent cycles with a widening range when data is thin; the closest consumer implementation), predictive maintenance (Weibull time-to-next-service), repeat-purchase interval inference in e-commerce. **Rejected:** exponential smoothing alone (one lapse wrecks it; Donetick's approach), habit-strength scores (measure adherence, not cadence).
