// tempo.ts — pure cadence-inference engine for learned reminders.
//
// No I/O, no system clock, no randomness, no mutation of inputs. Every
// time-dependent function takes `now`. All timestamps are epoch milliseconds
// and all durations are milliseconds. Optional fields are absent when unset,
// so every output round-trips through JSON unchanged.
//
// Specification: .claude/docs/engine-spec.md (including the skip addendum).

export const HOUR = 3_600_000;
export const DAY = 86_400_000;

/** Every tunable in the engine. Each field's doc comment is its justification. */
export interface Tuning {
  /** Floor of the session-merge threshold. Completions closer than this are always one doing. Default 4 h. */
  clusterMinMs: number;
  /** Session-merge threshold as a fraction of the task's median raw gap. Default 0.15. */
  clusterFrac: number;
  /** Ceiling of the session-merge threshold: events more than a day apart never merge by scale alone. Default 24 h. */
  clusterMaxMs: number;
  /** Only the most recent N session gaps feed the estimator; also where the seed has fully retired. Default 12. */
  maxGaps: number;
  /** Prior strength: a seed is worth this many phantom gaps at k = 0; the spread prior has this weight;
   *  confidence half-saturates here. Default 2. */
  pseudoGaps: number;
  /** Prior relative spread assumed before data can speak. Default 0.35. */
  defaultRelSpread: number;
  /** Floor on relative spread: a metronomic log must not yield a zero-width nudge window. Default 0.10. */
  relSpreadFloor: number;
  /** Ceiling on relative spread: grace never exceeds the interval itself. Default 1.0. */
  relSpreadCeil: number;
  /** Robust standard deviations past expected-due at which the first nudge fires. Default 0.5. */
  nudgeLatenessZ: number;
  /** Each "Not yet" since the last completion stretches the effective interval by this fraction. Snoozes do not count. Default 0.15. */
  stretchPerNotYet: number;
  /** Cap on the stretch factor. Default 2.0. */
  maxStretchFactor: number;
  /** Minimum spacing between repeat nudges; also the one-off due-score ramp length. Default 24 h. */
  minRenudgeMs: number;
  /** Delivered nudges per cycle before the engine goes quiet until the user acts. Default 5. */
  maxNudgesPerCycle: number;
  /** Confidence at or above which nudge copy may be assertive. Default 0.6. */
  confidentMin: number;
  /** Confidence at or above which copy suggests; below is a question. Default 0.45. */
  suggestMin: number;
}

export const DEFAULT_TUNING: Readonly<Tuning> = Object.freeze({
  clusterMinMs: 4 * HOUR,
  clusterFrac: 0.15,
  clusterMaxMs: 24 * HOUR,
  maxGaps: 12,
  pseudoGaps: 2,
  defaultRelSpread: 0.35,
  relSpreadFloor: 0.1,
  relSpreadCeil: 1.0,
  nudgeLatenessZ: 0.5,
  stretchPerNotYet: 0.15,
  maxStretchFactor: 2.0,
  minRenudgeMs: 24 * HOUR,
  maxNudgesPerCycle: 5,
  confidentMin: 0.6,
  suggestMin: 0.45,
});

/** Mathematical convention, not a tunable: sigma ≈ 1.4826 × MAD for a normal distribution. */
export const MAD_TO_SIGMA = 1.4826;

/** Derived, not a tunable: raw completions kept per task (3× the gap window). */
export const maxStoredCompletions = (t: Tuning = DEFAULT_TUNING): number => 3 * t.maxGaps;

export interface TaskSpec {
  id: string;
  /** Creation time; the scheduling anchor when there are no completions yet. */
  createdAt: number;
  /** Optional user/template seed cadence. Ignored if not finite or <= 0. */
  seedIntervalMs?: number;
  /** Explicit one-off due date. When finite, ALL inference is bypassed. */
  dueAt?: number;
}

export interface CompletionEvent {
  /** When the task was done. May be backdated. */
  at: number;
  /** Present only for completions made FROM a nudge: the expected-due instant that nudge represented.
   *  Build it with completionFromNudge(); never fabricate it. */
  creditAt?: number;
}

/** Bare numbers are accepted everywhere a log is read and mean { at: n }. */
export type CompletionInput = number | CompletionEvent;

export interface FeedbackState {
  /** "Not yet" actions since the last completion. Drives the interval stretch. Snoozes are not counted. */
  notYetSinceCompletion: number;
  /** Nudges DELIVERED since the last completion (settled from pendingNudgeAt by wall clock). Reset by 'done' and 'skip'. */
  nudgesSinceCompletion: number;
  /** Explicit "ask again at" instant from a snooze. */
  snoozedUntil?: number;
  /** Delivery instant of the most recently delivered nudge. */
  lastNudgeAt?: number;
  /** The notification the app has scheduled. Once now >= pendingNudgeAt the engine treats it as delivered. */
  pendingNudgeAt?: number;
}

export const INITIAL_FEEDBACK: Readonly<FeedbackState> = Object.freeze({
  notYetSinceCompletion: 0,
  nudgesSinceCompletion: 0,
});

export type NudgeAction = 'done' | 'snooze' | 'notYet' | 'skip';
export type NudgeTone = 'question' | 'suggest' | 'confident';

export type EstimateKind =
  | 'one-off' // explicit dueAt; no inference
  | 'none' // no observed gaps and no seed: nothing to schedule
  | 'seed-only' // 0 observed gaps; running on the seed
  | 'blended' // observed gaps with a seed still weighing in
  | 'observed'; // observed gaps only (no seed, or the seed has fully retired)

export interface CadenceEstimate {
  kind: EstimateKind;
  intervalMs: number | null;
  relSpread: number | null;
  toleranceMs: number | null;
  /** Observed session gaps actually used (post-clustering, windowed, skip-spanning gaps excluded). */
  gapCount: number;
  /** Weight of the seed in the interval blend, in phantom gaps. */
  seedWeight: number;
  /** 0..1 = evidence × regularity. 0 for 'none'; 1 for 'one-off'. */
  confidence: number;
  tone: NudgeTone;
}

export type ScheduleStatus = 'none' | 'done' | 'waiting' | 'nudge-now' | 'snoozed' | 'quiet';

export interface Schedule {
  estimate: CadenceEstimate;
  status: ScheduleStatus;
  /** End of the last completion session (or the last skip if later), or createdAt if none; null for 'none'. */
  anchorAt: number | null;
  /** 1 + stretchPerNotYet × notYetSinceCompletion, capped. 1 for one-offs. */
  stretchFactor: number;
  effectiveIntervalMs: number | null;
  effectiveToleranceMs: number | null;
  expectedDueAt: number | null;
  idealNudgeAt: number | null;
  /** >= 0, monotone non-decreasing in now. 0.5 = expected due (recurring); 1.0 = nudge point; > 1 overdue. */
  dueScore: number;
  isDue: boolean;
  /** DEFINED AS nextNudgeAt !== null && nextNudgeAt <= now. */
  shouldNudge: boolean;
  /** Always >= now when non-null. */
  nextNudgeAt: number | null;
  /** Settled feedback with pendingNudgeAt = nextNudgeAt. Persist this after scheduling. */
  feedback: FeedbackState;
}

export interface Session {
  creditAt: number;
  endAt: number;
}

// ---------------------------------------------------------------------------
// Helpers

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** Throws RangeError unless every tunable is finite and within its documented precondition (spec §2). */
export function validateTuning(t: Tuning): void {
  const req = (ok: boolean, what: string): void => {
    if (!ok) throw new RangeError(`invalid tuning: ${what}`);
  };
  for (const [key, value] of Object.entries(t)) req(finite(value), `${key} must be a finite number`);
  req(t.clusterMinMs > 0, 'clusterMinMs must be > 0');
  req(t.clusterMaxMs >= t.clusterMinMs, 'clusterMaxMs must be >= clusterMinMs');
  req(t.clusterFrac >= 0, 'clusterFrac must be >= 0');
  req(Number.isInteger(t.maxGaps) && t.maxGaps >= 1, 'maxGaps must be an integer >= 1');
  req(t.pseudoGaps >= 0, 'pseudoGaps must be >= 0');
  req(t.defaultRelSpread >= 0, 'defaultRelSpread must be >= 0');
  req(t.relSpreadFloor > 0, 'relSpreadFloor must be > 0');
  req(t.relSpreadCeil >= t.relSpreadFloor, 'relSpreadCeil must be >= relSpreadFloor');
  req(t.nudgeLatenessZ >= 0, 'nudgeLatenessZ must be >= 0');
  req(t.stretchPerNotYet >= 0, 'stretchPerNotYet must be >= 0');
  req(t.maxStretchFactor >= 1, 'maxStretchFactor must be >= 1');
  req(t.minRenudgeMs > 0, 'minRenudgeMs must be > 0');
  req(Number.isInteger(t.maxNudgesPerCycle) && t.maxNudgesPerCycle >= 1, 'maxNudgesPerCycle must be an integer >= 1');
  req(t.suggestMin <= t.confidentMin, 'suggestMin must be <= confidentMin');
}

/** The defaults are known-good; anything else is validated on entry. */
function checkedTuning(t: Tuning): Tuning {
  if (t !== DEFAULT_TUNING) validateTuning(t);
  return t;
}

/**
 * Rebuild a FeedbackState from whatever was persisted: non-finite counters read
 * as 0, non-finite optional instants read as absent, and no key is ever present
 * with an undefined value. `keepPending` controls whether pendingNudgeAt survives.
 */
function cleanFeedback(fb: FeedbackState, keepPending: boolean): FeedbackState {
  const out: FeedbackState = {
    notYetSinceCompletion: finite(fb.notYetSinceCompletion) && fb.notYetSinceCompletion > 0 ? fb.notYetSinceCompletion : 0,
    nudgesSinceCompletion: finite(fb.nudgesSinceCompletion) && fb.nudgesSinceCompletion > 0 ? fb.nudgesSinceCompletion : 0,
  };
  if (finite(fb.snoozedUntil)) out.snoozedUntil = fb.snoozedUntil;
  if (finite(fb.lastNudgeAt)) out.lastNudgeAt = fb.lastNudgeAt;
  if (keepPending && finite(fb.pendingNudgeAt)) out.pendingNudgeAt = fb.pendingNudgeAt;
  return out;
}

/** Median (mean of the middle two for even n). Throws RangeError on empty input. */
export function median(xs: readonly number[]): number {
  if (xs.length === 0) throw new RangeError('median of an empty array');
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Median absolute deviation about `center` (unscaled). Throws RangeError on empty input. */
export function mad(xs: readonly number[], center: number): number {
  if (xs.length === 0) throw new RangeError('mad of an empty array');
  return median(xs.map((x) => Math.abs(x - center)));
}

/** Tone from confidence using tuning.confidentMin / suggestMin. */
export function nudgeTone(confidence: number, tuning: Tuning = DEFAULT_TUNING): NudgeTone {
  if (confidence >= tuning.confidentMin) return 'confident';
  if (confidence >= tuning.suggestMin) return 'suggest';
  return 'question';
}

/** Numbers → { at }; drop non-finite `at`; drop non-finite `creditAt`; copy; sort ascending (stable). */
function normalizeLog(log: readonly CompletionInput[]): CompletionEvent[] {
  const out: CompletionEvent[] = [];
  for (const e of log) {
    if (typeof e === 'number') {
      if (finite(e)) out.push({ at: e });
      continue;
    }
    if (!e || !finite(e.at)) continue;
    const ev: CompletionEvent = { at: e.at };
    if (finite(e.creditAt)) ev.creditAt = e.creditAt;
    out.push(ev);
  }
  out.sort((a, b) => a.at - b.at);
  return out;
}

// ---------------------------------------------------------------------------
// Sessions and gaps

/** Normalize + sort + merge a completion log into sessions (spec §4.1). Pure. */
export function clusterCompletions(
  log: readonly CompletionInput[],
  tuning: Tuning = DEFAULT_TUNING,
): Session[] {
  checkedTuning(tuning);
  const events = normalizeLog(log);
  if (events.length === 0) return [];

  const rawGaps: number[] = [];
  for (let i = 1; i < events.length; i++) rawGaps.push(events[i].at - events[i - 1].at);
  const threshold =
    rawGaps.length > 0
      ? clamp(tuning.clusterFrac * median(rawGaps), tuning.clusterMinMs, tuning.clusterMaxMs)
      : tuning.clusterMinMs;

  const sessions: Session[] = [];
  let current: Session | null = null;
  for (const e of events) {
    const credit = e.creditAt !== undefined ? Math.min(e.at, e.creditAt) : e.at;
    if (current !== null && e.at - current.endAt <= threshold) {
      current.endAt = e.at;
      current.creditAt = Math.min(current.creditAt, credit);
    } else {
      current = { creditAt: credit, endAt: e.at };
      sessions.push(current);
    }
  }
  return sessions;
}

/** Consecutive session gaps (end → credit), skip-spanning gaps excluded, floored, windowed (spec §4.2 + addendum). */
function sessionGaps(
  sessions: readonly Session[],
  skips: readonly number[],
  tuning: Tuning,
): number[] {
  const gaps: number[] = [];
  for (let i = 1; i < sessions.length; i++) {
    const prevEnd = sessions[i - 1].endAt;
    const credit = sessions[i].creditAt;
    let spansSkip = false;
    for (const s of skips) {
      if (s > prevEnd && s < credit) {
        spansSkip = true;
        break;
      }
    }
    if (spansSkip) continue;
    gaps.push(Math.max(credit - prevEnd, tuning.clusterMinMs));
  }
  return gaps.length > tuning.maxGaps ? gaps.slice(gaps.length - tuning.maxGaps) : gaps;
}

// ---------------------------------------------------------------------------
// Estimation

const NONE_ESTIMATE: Readonly<CadenceEstimate> = Object.freeze({
  kind: 'none' as const,
  intervalMs: null,
  relSpread: null,
  toleranceMs: null,
  gapCount: 0,
  seedWeight: 0,
  confidence: 0,
  tone: 'question' as const,
});

const ONE_OFF_ESTIMATE: Readonly<CadenceEstimate> = Object.freeze({
  kind: 'one-off' as const,
  intervalMs: null,
  relSpread: null,
  toleranceMs: null,
  gapCount: 0,
  seedWeight: 0,
  confidence: 1,
  tone: 'confident' as const,
});

/** Robust cadence estimate from already-clustered sessions (spec §4.2–4.3). */
export function estimateCadence(
  sessions: readonly Session[],
  seedIntervalMs?: number,
  tuning: Tuning = DEFAULT_TUNING,
  skips: readonly number[] = [],
): CadenceEstimate {
  const T = checkedTuning(tuning);
  const seed = finite(seedIntervalMs) && seedIntervalMs > 0 ? seedIntervalMs : undefined;
  const ordered = [...sessions].sort((a, b) => a.endAt - b.endAt);
  const gaps = sessionGaps(ordered, skips.filter(finite), T);
  const k = gaps.length;
  const s = seed !== undefined ? T.pseudoGaps * Math.max(0, 1 - k / T.maxGaps) : 0;

  if (k === 0 && s === 0) return { ...NONE_ESTIMATE };

  let kind: EstimateKind;
  let intervalMs: number;
  let relRaw: number;
  if (k === 0) {
    kind = 'seed-only';
    intervalMs = seed as number;
    relRaw = T.defaultRelSpread;
  } else {
    const medGap = median(gaps);
    const obsCV = (MAD_TO_SIGMA * mad(gaps, medGap)) / medGap;
    intervalMs = (k * medGap + s * (seed ?? 0)) / (k + s);
    relRaw = (k * obsCV + T.pseudoGaps * T.defaultRelSpread) / (k + T.pseudoGaps);
    kind = s > 0 ? 'blended' : 'observed';
  }

  const relSpread = clamp(relRaw, T.relSpreadFloor, T.relSpreadCeil);
  const toleranceMs = relSpread * intervalMs;
  const n = k + s;
  const evidence = n / (n + T.pseudoGaps);
  const regularity = 1 - Math.min(relSpread, 1) / 2;
  const confidence = evidence * regularity;

  return {
    kind,
    intervalMs,
    relSpread,
    toleranceMs,
    gapCount: k,
    seedWeight: s,
    confidence,
    tone: nudgeTone(confidence, T),
  };
}

// ---------------------------------------------------------------------------
// Feedback

function withoutPending(fb: FeedbackState): FeedbackState {
  return cleanFeedback(fb, false);
}

/** Fold a delivered pending nudge into the counters (spec §4.6). Idempotent. */
export function settleFeedback(feedback: FeedbackState, now: number): FeedbackState {
  const fb = cleanFeedback(feedback, true);
  const pending = fb.pendingNudgeAt;
  if (pending === undefined || pending > now) return fb;
  const settled = cleanFeedback(fb, false);
  settled.lastNudgeAt = pending;
  settled.nudgesSinceCompletion = fb.nudgesSinceCompletion + 1;
  if (settled.snoozedUntil !== undefined && settled.snoozedUntil <= pending) {
    delete settled.snoozedUntil;
  }
  return settled;
}

/** Reducer for notification/in-app actions (spec §4.8 + skip addendum). */
export function applyNudgeAction(
  feedback: FeedbackState,
  action: NudgeAction,
  now: number,
  snoozeForMs?: number,
): FeedbackState {
  const fb = withoutPending(settleFeedback(feedback, now));
  switch (action) {
    case 'done':
    case 'skip':
      return { ...INITIAL_FEEDBACK };
    case 'snooze': {
      if (!finite(snoozeForMs) || snoozeForMs <= 0) {
        throw new RangeError("'snooze' requires a finite snoozeForMs > 0");
      }
      // A snooze is "yes, but not now": it moves the next nudge and teaches nothing (decided 2 Sept, REVIEW.md G1).
      return { ...fb, snoozedUntil: now + snoozeForMs };
    }
    case 'notYet':
      // "Not yet" is "you're early": right-censored evidence that stretches this cycle's expectation.
      return { ...fb, notYetSinceCompletion: fb.notYetSinceCompletion + 1 };
    default:
      throw new RangeError(`unknown nudge action: ${String(action)}`);
  }
}

// ---------------------------------------------------------------------------
// Scheduling

interface NextNudge {
  nextNudgeAt: number | null;
  shouldNudge: boolean;
  status: ScheduleStatus;
  feedback: FeedbackState;
}

/** Spec §4.7: explicit snooze wins; then the per-cycle budget; then ideal vs linear back-off floor. */
function resolveNextNudge(
  fb: FeedbackState,
  idealNudgeAt: number,
  spacingMs: number,
  now: number,
  T: Tuning,
): NextNudge {
  const N = fb.nudgesSinceCompletion;
  let nextNudgeAt: number | null;
  if (fb.snoozedUntil !== undefined) {
    nextNudgeAt = Math.max(fb.snoozedUntil, now);
  } else if (N >= T.maxNudgesPerCycle) {
    nextNudgeAt = null;
  } else {
    const floor = fb.lastNudgeAt === undefined ? -Infinity : fb.lastNudgeAt + N * spacingMs;
    nextNudgeAt = Math.max(idealNudgeAt, floor, now);
  }

  const shouldNudge = nextNudgeAt !== null && nextNudgeAt <= now;
  let status: ScheduleStatus;
  if (fb.snoozedUntil !== undefined) status = shouldNudge ? 'nudge-now' : 'snoozed';
  else if (nextNudgeAt === null) status = 'quiet';
  else status = shouldNudge ? 'nudge-now' : 'waiting';

  const feedback = withoutPending(fb);
  if (nextNudgeAt !== null) feedback.pendingNudgeAt = nextNudgeAt;
  return { nextNudgeAt, shouldNudge, status, feedback };
}

function stretchFor(fb: FeedbackState, T: Tuning): number {
  return Math.min(T.maxStretchFactor, 1 + T.stretchPerNotYet * fb.notYetSinceCompletion);
}

/** The one call the app makes on every app-open, completion and action: log in, schedule out (spec §4.5–4.7). */
export function getSchedule(
  task: TaskSpec,
  completions: readonly CompletionInput[],
  feedback: FeedbackState,
  now: number,
  tuning: Tuning = DEFAULT_TUNING,
  skips: readonly number[] = [],
): Schedule {
  const T = checkedTuning(tuning);
  const fb = settleFeedback(feedback, now);
  const sessions = clusterCompletions(completions, T);
  const lastSession = sessions.length > 0 ? sessions[sessions.length - 1] : undefined;
  const dueAt = finite(task.dueAt) ? task.dueAt : undefined;
  const createdAt = finite(task.createdAt) ? task.createdAt : undefined;

  // One-off: dueAt takes precedence over everything; any completion means done.
  if (dueAt !== undefined) {
    const anchorAt = lastSession !== undefined ? lastSession.endAt : (createdAt ?? dueAt);
    if (lastSession !== undefined) {
      return {
        estimate: { ...ONE_OFF_ESTIMATE },
        status: 'done',
        anchorAt,
        stretchFactor: 1,
        effectiveIntervalMs: null,
        effectiveToleranceMs: null,
        expectedDueAt: dueAt,
        idealNudgeAt: dueAt,
        dueScore: 0,
        isDue: false,
        shouldNudge: false,
        nextNudgeAt: null,
        feedback: withoutPending(fb),
      };
    }
    const dueScore = Math.max(0, 1 + (now - dueAt) / T.minRenudgeMs);
    const next = resolveNextNudge(fb, dueAt, T.minRenudgeMs, now, T);
    return {
      estimate: { ...ONE_OFF_ESTIMATE },
      status: next.status,
      anchorAt,
      stretchFactor: 1,
      effectiveIntervalMs: null,
      effectiveToleranceMs: null,
      expectedDueAt: dueAt,
      idealNudgeAt: dueAt,
      dueScore,
      isDue: dueScore >= 1,
      shouldNudge: next.shouldNudge,
      nextNudgeAt: next.nextNudgeAt,
      feedback: next.feedback,
    };
  }

  // Recurring.
  const validSkips = skips.filter(finite);
  const estimate = estimateCadence(sessions, task.seedIntervalMs, T, validSkips);
  const stretchFactor = stretchFor(fb, T);

  let anchor: number | undefined = lastSession !== undefined ? lastSession.endAt : createdAt;
  for (const s of validSkips) if (anchor === undefined || s > anchor) anchor = s;

  if (estimate.kind === 'none' || estimate.intervalMs === null || estimate.relSpread === null || anchor === undefined) {
    return {
      estimate,
      status: 'none',
      anchorAt: null,
      stretchFactor,
      effectiveIntervalMs: null,
      effectiveToleranceMs: null,
      expectedDueAt: null,
      idealNudgeAt: null,
      dueScore: 0,
      isDue: false,
      shouldNudge: false,
      nextNudgeAt: null,
      feedback: withoutPending(fb),
    };
  }

  const anchorAt = anchor;
  const effectiveIntervalMs = estimate.intervalMs * stretchFactor;
  const effectiveToleranceMs = estimate.relSpread * effectiveIntervalMs;
  const expectedDueAt = anchorAt + effectiveIntervalMs;
  const idealNudgeAt = expectedDueAt + T.nudgeLatenessZ * effectiveToleranceMs;
  // A ramp shorter than a millisecond is meaningless at ms resolution and would
  // overflow the score, so degenerate tuning (nudgeLatenessZ ~ 0) uses the
  // fallback: the nudge point is expected-due itself, the score is exactly 1
  // there and keeps rising at the one-off ramp's rate.
  const rampMs = idealNudgeAt - expectedDueAt >= 1 ? idealNudgeAt - expectedDueAt : 0;
  let dueScore: number;
  if (now < expectedDueAt || (now === expectedDueAt && rampMs > 0)) {
    dueScore = Math.max(0, (0.5 * (now - anchorAt)) / effectiveIntervalMs);
  } else if (rampMs > 0) {
    dueScore = 0.5 + (0.5 * (now - expectedDueAt)) / rampMs;
  } else {
    dueScore = 1 + (now - expectedDueAt) / T.minRenudgeMs;
  }
  const spacingMs = Math.max(T.minRenudgeMs, effectiveToleranceMs);
  const next = resolveNextNudge(fb, idealNudgeAt, spacingMs, now, T);

  return {
    estimate,
    status: next.status,
    anchorAt,
    stretchFactor,
    effectiveIntervalMs,
    effectiveToleranceMs,
    expectedDueAt,
    idealNudgeAt,
    dueScore,
    isDue: dueScore >= 1,
    shouldNudge: next.shouldNudge,
    nextNudgeAt: next.nextNudgeAt,
    feedback: next.feedback,
  };
}

/** Build the CompletionEvent for a completion made FROM a nudge (spec §4.9). */
export function completionFromNudge(
  task: TaskSpec,
  completions: readonly CompletionInput[],
  feedback: FeedbackState,
  at: number,
  tuning: Tuning = DEFAULT_TUNING,
  skips: readonly number[] = [],
): CompletionEvent {
  const schedule = getSchedule(task, completions, feedback, at, tuning, skips);
  const kind = schedule.estimate.kind;
  if (kind === 'one-off' || kind === 'none' || schedule.expectedDueAt === null) return { at };
  return { at, creditAt: schedule.expectedDueAt };
}

/** Append an event, sort by `at`, drop non-finite `at`, trim to the newest maxStoredCompletions(tuning). Pure. */
export function appendCompletion(
  completions: readonly CompletionInput[],
  event: CompletionInput,
  tuning: Tuning = DEFAULT_TUNING,
): CompletionEvent[] {
  const all = normalizeLog([...completions, event]);
  const max = maxStoredCompletions(checkedTuning(tuning));
  return all.length > max ? all.slice(all.length - max) : all;
}
