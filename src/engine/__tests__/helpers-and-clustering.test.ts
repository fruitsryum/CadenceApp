/**
 * Tempo engine: helpers, session clustering and the completion log.
 *
 * Spec: .claude/docs/engine-spec.md — §6 tests 1 (median / mad / nudgeTone), 2 (clustering,
 * fixed floor), 3 (clustering, adaptive threshold), 4 (creditAt in sessions), 28 (degenerate
 * same-day log) and 30 (appendCompletion), plus the §5 edge cases that belong to these functions.
 *
 * Written test-first. Every expectation is derived from the spec and DEFAULT_TUNING, never from
 * an implementation, so a tunable change fails loudly here instead of silently moving nudges.
 */
import {
  DAY,
  DEFAULT_TUNING,
  HOUR,
  INITIAL_FEEDBACK,
  MAD_TO_SIGMA,
  appendCompletion,
  clusterCompletions,
  estimateCadence,
  getSchedule,
  mad,
  maxStoredCompletions,
  median,
  nudgeTone,
} from '../tempo';
import type { CompletionEvent, CompletionInput, Session, TaskSpec, Tuning } from '../tempo';

// ---------------------------------------------------------------------------------------------
// Fixtures and small builders
// ---------------------------------------------------------------------------------------------

/** A fixed epoch (ms). Nothing in the engine may read the clock, so any instant will do. */
const t0 = 1_800_000_000_000;
const MINUTE = 60_000;

const session = (creditAt: number, endAt: number): Session => ({ creditAt, endAt });
/** A session made of a single completion: credited and ended at the same instant. */
const single = (at: number): Session => session(at, at);
/** A stored completion event; `creditAt` is omitted (not undefined) when absent. */
const ev = (at: number, creditAt?: number): CompletionEvent =>
  creditAt === undefined ? { at } : { at, creditAt };

/** A frozen tuning override so the engine cannot mutate it either. */
const tuning = (overrides: Partial<Tuning>): Tuning =>
  Object.freeze({ ...DEFAULT_TUNING, ...overrides });

/** Deep-freeze a log (the array and every event object): any in-place mutation throws. */
function frozenLog(events: readonly CompletionInput[]): readonly CompletionInput[] {
  return Object.freeze(events.map((e) => (typeof e === 'number' ? e : Object.freeze({ ...e }))));
}

/** Gaps between consecutive sessions, end of one doing → credit of the next (§4.2, unfloored). */
function sessionGaps(sessions: readonly Session[]): number[] {
  const gaps: number[] = [];
  for (let i = 1; i < sessions.length; i++) {
    gaps.push(sessions[i].creditAt - sessions[i - 1].endAt);
  }
  return gaps;
}

/** Every ordering of a short list (n! entries), for order-independence checks. */
function permutations<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]];
  return xs.flatMap((x, i) =>
    permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]),
  );
}

// ---------------------------------------------------------------------------------------------
// Constants and tunables (the "fails loudly" guard for every number below)
// ---------------------------------------------------------------------------------------------

describe('given the exported constants and DEFAULT_TUNING', () => {
  it('when HOUR and DAY are read, then they are the millisecond durations the spec defines', () => {
    expect(HOUR).toBe(3_600_000);
    expect(DAY).toBe(86_400_000);
    expect(DAY).toBe(24 * HOUR);
  });

  it('when MAD_TO_SIGMA is read, then it is the normal-distribution convention 1.4826', () => {
    expect(MAD_TO_SIGMA).toBe(1.4826);
  });

  it('when the defaults are read, then every one of the fifteen tunables matches spec §2', () => {
    expect(DEFAULT_TUNING).toEqual({
      clusterMinMs: 4 * HOUR,
      clusterFrac: 0.15,
      clusterMaxMs: 24 * HOUR,
      maxGaps: 12,
      pseudoGaps: 2,
      defaultRelSpread: 0.35,
      relSpreadFloor: 0.1,
      relSpreadCeil: 1,
      nudgeLatenessZ: 0.5,
      stretchPerSnooze: 0.15,
      maxStretchFactor: 2,
      minRenudgeMs: 24 * HOUR,
      maxNudgesPerCycle: 5,
      confidentMin: 0.6,
      suggestMin: 0.45,
    });
  });

  it('when someone tries to change a default, then DEFAULT_TUNING is frozen', () => {
    expect(Object.isFrozen(DEFAULT_TUNING)).toBe(true);
  });

  it('when INITIAL_FEEDBACK is read, then it is the frozen zero state with no optional fields', () => {
    expect(INITIAL_FEEDBACK).toStrictEqual({ snoozesSinceCompletion: 0, nudgesSinceCompletion: 0 });
    expect(Object.isFrozen(INITIAL_FEEDBACK)).toBe(true);
  });

  it('when asked how many raw completions to keep, then it is three times maxGaps', () => {
    expect(maxStoredCompletions()).toBe(3 * DEFAULT_TUNING.maxGaps);
    expect(maxStoredCompletions()).toBe(36);
    expect(maxStoredCompletions(DEFAULT_TUNING)).toBe(maxStoredCompletions());
  });

  it('when maxGaps is overridden, then the storage cap follows it', () => {
    expect(maxStoredCompletions(tuning({ maxGaps: 5 }))).toBe(15);
    expect(maxStoredCompletions(tuning({ maxGaps: 2 }))).toBe(6);
  });
});

// ---------------------------------------------------------------------------------------------
// Spec test 1: helpers
// ---------------------------------------------------------------------------------------------

describe('given median()', () => {
  it('when given an even count, then it returns the mean of the middle two', () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });

  it('when given one value, then that value is the median', () => {
    expect(median([7])).toBe(7);
  });

  it('when given unsorted values, then it orders them before picking the middle', () => {
    expect(median([3, 42, 7])).toBe(7);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('when given two values, then it returns their mean', () => {
    expect(median([10, 1])).toBe(5.5);
  });

  it('when given zero and negative values, then they are ordered numerically', () => {
    expect(median([-3, 0, -1])).toBe(-1);
  });

  it('when given non-integers, then the mean of the middle two is exact to six places', () => {
    expect(median([0.1, 0.3])).toBeCloseTo(0.2, 6);
  });

  it('when given an empty list, then it throws RangeError', () => {
    expect(() => median([])).toThrow(RangeError);
  });

  it('when given a frozen list, then it neither throws nor reorders the input', () => {
    const xs = Object.freeze([3, 42, 7]);
    expect(median(xs)).toBe(7);
    expect(xs).toEqual([3, 42, 7]);
  });
});

describe('given mad() (median absolute deviation about a given centre, unscaled)', () => {
  it('when three of four values sit on the centre, then the deviation is 0 (an outlier cannot move it)', () => {
    expect(mad([7, 7, 7, 42], 7)).toBe(0);
  });

  it('when given the irregular gaps [3,10,5,14,4] about 5, then the deviation is 2', () => {
    expect(mad([3, 10, 5, 14, 4], 5)).toBe(2);
  });

  it('when given an empty list, then it throws RangeError', () => {
    expect(() => mad([], 0)).toThrow(RangeError);
  });

  it('when computed, then it is NOT scaled by MAD_TO_SIGMA (scaling belongs to the estimator)', () => {
    expect(mad([0, 10], 5)).toBe(5);
    expect(mad([0, 10], 5)).not.toBe(5 * MAD_TO_SIGMA);
  });

  it('when given one value, then the deviation is its distance from the centre', () => {
    expect(mad([7], 7)).toBe(0);
    expect(mad([7], 3)).toBe(4);
  });

  it('when the centre lies outside the data, then deviations are still absolute', () => {
    expect(mad([1, 2, 3], 10)).toBe(8);
    expect(mad([1, 2, 3], -10)).toBe(12);
  });

  it('when given a frozen list, then it neither throws nor reorders the input', () => {
    const xs = Object.freeze([3, 10, 5, 14, 4]);
    expect(mad(xs, 5)).toBe(2);
    expect(xs).toEqual([3, 10, 5, 14, 4]);
  });
});

describe('given nudgeTone()', () => {
  it('when confidence is 0.6 (the confident threshold), then the tone is confident', () => {
    expect(DEFAULT_TUNING.confidentMin).toBe(0.6);
    expect(nudgeTone(0.6)).toBe('confident');
  });

  it('when confidence is 0.45 (the suggest threshold), then the tone is suggest', () => {
    expect(DEFAULT_TUNING.suggestMin).toBe(0.45);
    expect(nudgeTone(0.45)).toBe('suggest');
  });

  it('when confidence is 0.4499 (a hair under suggest), then the tone is question', () => {
    expect(nudgeTone(0.4499)).toBe('question');
  });

  it('when confidence is a hair under the confident threshold, then the tone is suggest', () => {
    expect(nudgeTone(DEFAULT_TUNING.confidentMin - 1e-9)).toBe('suggest');
  });

  it('when confidence is 1 or 0, then the tones are confident and question respectively', () => {
    expect(nudgeTone(1)).toBe('confident');
    expect(nudgeTone(0)).toBe('question');
  });

  it('when confidence is NaN, then no threshold is met and the tone is question', () => {
    expect(nudgeTone(Number.NaN)).toBe('question');
  });

  it('when the thresholds are overridden, then the tone follows the override', () => {
    const strict = tuning({ confidentMin: 0.9, suggestMin: 0.8 });
    expect(nudgeTone(0.85, strict)).toBe('suggest');
    expect(nudgeTone(0.6, strict)).toBe('question');
    expect(nudgeTone(0.9, strict)).toBe('confident');
  });
});

// ---------------------------------------------------------------------------------------------
// Spec test 2: clustering with the fixed 4 h floor
// ---------------------------------------------------------------------------------------------

describe('given completions at t0, +2 h, +3 h and +50 h (spec test 2)', () => {
  const base = [t0, t0 + 2 * HOUR, t0 + 3 * HOUR, t0 + 50 * HOUR];
  const log = frozenLog(base);
  const expected: Session[] = [session(t0, t0 + 3 * HOUR), single(t0 + 50 * HOUR)];

  it('when the threshold is derived, then it floors at clusterMinMs (0.15 × 2 h median is below 4 h)', () => {
    const rawGaps = [2 * HOUR, HOUR, 47 * HOUR];
    expect(median(rawGaps)).toBe(2 * HOUR);
    expect(DEFAULT_TUNING.clusterFrac * median(rawGaps)).toBeLessThan(DEFAULT_TUNING.clusterMinMs);
  });

  it('when clustered, then the three events inside 3 h are one session and +50 h is another', () => {
    expect(clusterCompletions(log)).toEqual(expected);
  });

  it('when the events arrive in any of the 24 possible orders, then the sessions are identical', () => {
    for (const order of permutations(base)) {
      expect(clusterCompletions(frozenLog(order))).toEqual(expected);
    }
  });

  it('when a NaN timestamp is inserted at any position, then it is dropped and sessions are unchanged', () => {
    for (let i = 0; i <= base.length; i++) {
      const withNaN = [...base.slice(0, i), Number.NaN, ...base.slice(i)];
      expect(clusterCompletions(frozenLog(withNaN))).toEqual(expected);
    }
  });

  it('when +Infinity or -Infinity timestamps are inserted, then they are dropped', () => {
    expect(clusterCompletions(frozenLog([Number.POSITIVE_INFINITY, ...base]))).toEqual(expected);
    expect(clusterCompletions(frozenLog([...base, Number.NEGATIVE_INFINITY]))).toEqual(expected);
  });

  it('when a non-finite `at` arrives as an event object, then it is dropped too', () => {
    const objects = [{ at: Number.NaN }, ...base, { at: Number.POSITIVE_INFINITY }];
    expect(clusterCompletions(frozenLog(objects))).toEqual(expected);
  });

  it('when the input array and every event are frozen, then clustering neither throws nor mutates them', () => {
    const frozen = frozenLog([base[3], { at: base[1] }, base[0], { at: base[2] }]);
    const snapshot = JSON.parse(JSON.stringify(frozen));
    expect(() => clusterCompletions(frozen)).not.toThrow();
    expect(clusterCompletions(frozen)).toEqual(expected);
    expect(frozen).toEqual(snapshot);
  });

  it('when the log is given as bare numbers, {at} objects, or a mix, then the sessions are identical', () => {
    const asObjects = base.map((at) => ({ at }));
    const mixed: CompletionInput[] = [base[0], { at: base[1] }, base[2], { at: base[3] }];
    expect(clusterCompletions(frozenLog(asObjects))).toEqual(expected);
    expect(clusterCompletions(frozenLog(mixed))).toEqual(expected);
  });

  it('when clusterMinMs is overridden to 1 h, then the 2 h pair splits and the 1 h pair still merges', () => {
    const oneHour = tuning({ clusterMinMs: HOUR });
    expect(clusterCompletions(log, oneHour)).toEqual([
      single(t0),
      session(t0 + 2 * HOUR, t0 + 3 * HOUR),
      single(t0 + 50 * HOUR),
    ]);
  });

  it('when clustered twice with the same input, then the results are deep-equal (deterministic)', () => {
    expect(clusterCompletions(log)).toEqual(clusterCompletions(log));
  });

  it('when DEFAULT_TUNING is passed explicitly, then the result equals the default call', () => {
    expect(clusterCompletions(log, DEFAULT_TUNING)).toEqual(clusterCompletions(log));
  });

  it('when sessions are returned, then they are plain JSON-safe {creditAt, endAt} objects', () => {
    const sessions = clusterCompletions(log);
    expect(JSON.parse(JSON.stringify(sessions))).toStrictEqual(sessions);
    for (const s of sessions) {
      expect(Object.keys(s).sort()).toEqual(['creditAt', 'endAt']);
      expect(Number.isFinite(s.creditAt)).toBe(true);
      expect(Number.isFinite(s.endAt)).toBe(true);
      expect(s.creditAt).toBeLessThanOrEqual(s.endAt);
    }
  });
});

describe('given an empty or degenerate log', () => {
  it('when the log is empty, then there are no sessions', () => {
    expect(clusterCompletions(frozenLog([]))).toEqual([]);
  });

  it('when the log holds one bare number, then it is one session credited and ended at that instant', () => {
    expect(clusterCompletions(frozenLog([t0]))).toEqual([single(t0)]);
  });

  it('when the log holds one {at} object, then it is the same single session', () => {
    expect(clusterCompletions(frozenLog([{ at: t0 }]))).toEqual([single(t0)]);
  });

  it('when the log holds only non-finite timestamps, then there are no sessions', () => {
    const junk = [Number.NaN, Number.POSITIVE_INFINITY, { at: Number.NEGATIVE_INFINITY }];
    expect(clusterCompletions(frozenLog(junk))).toEqual([]);
  });

  it('when a timestamp is epoch 0, then it is a valid instant (not treated as missing)', () => {
    expect(clusterCompletions(frozenLog([0, 30 * DAY]))).toEqual([single(0), single(30 * DAY)]);
  });

  it('when exact duplicate timestamps appear, then they fold into one session each (gap 0 ≤ threshold)', () => {
    const log = frozenLog([t0, t0, t0 + 7 * DAY, t0 + 7 * DAY]);
    expect(clusterCompletions(log)).toEqual([single(t0), single(t0 + 7 * DAY)]);
  });

  it('when every event is the same instant, then there is exactly one session', () => {
    expect(clusterCompletions(frozenLog([t0, t0, t0]))).toEqual([single(t0)]);
  });

  it('when duplicates arrive as a number and an object, then they still fold', () => {
    expect(clusterCompletions(frozenLog([{ at: t0 }, t0]))).toEqual([single(t0)]);
  });
});

// ---------------------------------------------------------------------------------------------
// Spec test 3: clustering with the adaptive threshold
// ---------------------------------------------------------------------------------------------

describe('given a monthly chore double-logged 20 h apart (spec test 3)', () => {
  const log = frozenLog([t0, t0 + 30 * DAY, t0 + 30 * DAY + 20 * HOUR, t0 + 60 * DAY, t0 + 90 * DAY]);

  it('when the threshold is derived, then 0.15 × the 29.58 d median raw gap clamps to the 24 h ceiling', () => {
    const rawGaps = [30 * DAY, 20 * HOUR, 30 * DAY - 20 * HOUR, 30 * DAY];
    const medianRawGap = (30 * DAY + (30 * DAY - 20 * HOUR)) / 2; // 29.5833 d
    expect(median(rawGaps)).toBe(medianRawGap);
    expect(medianRawGap / DAY).toBeCloseTo(29.583333, 6);
    expect(DEFAULT_TUNING.clusterFrac * medianRawGap).toBeGreaterThan(DEFAULT_TUNING.clusterMaxMs);
  });

  it('when clustered, then the 20 h pair merges and there are 4 sessions', () => {
    expect(clusterCompletions(log)).toEqual([
      single(t0),
      session(t0 + 30 * DAY, t0 + 30 * DAY + 20 * HOUR),
      single(t0 + 60 * DAY),
      single(t0 + 90 * DAY),
    ]);
  });

  it('when the double-log is exactly 24 h apart (the ceiling), then it still merges', () => {
    const atCeiling = frozenLog([t0, t0 + 30 * DAY, t0 + 31 * DAY, t0 + 60 * DAY, t0 + 90 * DAY]);
    expect(clusterCompletions(atCeiling)).toEqual([
      single(t0),
      session(t0 + 30 * DAY, t0 + 31 * DAY),
      single(t0 + 60 * DAY),
      single(t0 + 90 * DAY),
    ]);
  });

  it('when the double-log is 24 h + 1 ms apart, then it splits into two sessions', () => {
    const pastCeiling = frozenLog([t0, t0 + 30 * DAY, t0 + 31 * DAY + 1, t0 + 60 * DAY, t0 + 90 * DAY]);
    expect(clusterCompletions(pastCeiling)).toHaveLength(5);
    expect(clusterCompletions(pastCeiling)[1]).toEqual(single(t0 + 30 * DAY));
    expect(clusterCompletions(pastCeiling)[2]).toEqual(single(t0 + 31 * DAY + 1));
  });

  it('when clusterMaxMs is overridden down to the floor, then the 20 h pair no longer merges', () => {
    const noScale = tuning({ clusterMaxMs: DEFAULT_TUNING.clusterMinMs });
    expect(clusterCompletions(log, noScale)).toEqual([
      single(t0),
      single(t0 + 30 * DAY),
      single(t0 + 30 * DAY + 20 * HOUR),
      single(t0 + 60 * DAY),
      single(t0 + 90 * DAY),
    ]);
  });
});

describe('given a medication log of 8 events 12 h apart (spec test 3)', () => {
  const times = Array.from({ length: 8 }, (_, i) => t0 + i * 12 * HOUR);
  const log = frozenLog(times);

  it('when the threshold is derived, then 0.15 × 12 h clamps up to the 4 h floor, below the 12 h spacing', () => {
    expect(DEFAULT_TUNING.clusterFrac * 12 * HOUR).toBeLessThan(DEFAULT_TUNING.clusterMinMs);
    expect(12 * HOUR).toBeGreaterThan(DEFAULT_TUNING.clusterMinMs);
  });

  it('when clustered, then nothing merges and there are 8 single sessions', () => {
    expect(clusterCompletions(log)).toEqual(times.map(single));
  });

  it('when estimated, then all 7 gaps are used', () => {
    expect(estimateCadence(clusterCompletions(log)).gapCount).toBe(7);
  });
});

describe('given a weekly log with one double-log 2 h apart (spec test 3)', () => {
  const weekly = [0, 1, 2, 3, 4, 5].map((i) => t0 + i * 7 * DAY);
  const doubleLog = t0 + 14 * DAY + 2 * HOUR;
  const log = frozenLog([...weekly, doubleLog]);
  const expected: Session[] = [
    single(t0),
    single(t0 + 7 * DAY),
    session(t0 + 14 * DAY, doubleLog),
    single(t0 + 21 * DAY),
    single(t0 + 28 * DAY),
    single(t0 + 35 * DAY),
  ];

  it('when the threshold is derived, then 0.15 × 7 d (1.05 d) clamps to the 24 h ceiling', () => {
    expect(DEFAULT_TUNING.clusterFrac * 7 * DAY).toBeGreaterThan(DEFAULT_TUNING.clusterMaxMs);
  });

  it('when clustered, then only the weekly sessions remain and the double-log extends its session', () => {
    expect(clusterCompletions(log)).toEqual(expected);
  });

  it('when the sessions are compared, then no session gap is shorter than 24 h', () => {
    for (const gap of sessionGaps(clusterCompletions(log))) {
      expect(gap).toBeGreaterThanOrEqual(DAY);
    }
  });

  it('when estimated, then gapCount equals the number of weekly gaps (5)', () => {
    expect(estimateCadence(clusterCompletions(log)).gapCount).toBe(5);
  });

  it('when estimated, then the median gap is still exactly 7 d (the double-log did not disturb it)', () => {
    expect(estimateCadence(clusterCompletions(log)).intervalMs).toBe(7 * DAY);
  });
});

describe('given a 5-day cadence whose adaptive threshold (18 h) lies strictly between floor and ceiling', () => {
  const threshold = 18 * HOUR;
  const withPair = (pairGap: number) =>
    frozenLog([
      t0,
      t0 + 5 * DAY,
      t0 + 10 * DAY,
      t0 + 15 * DAY,
      t0 + 20 * DAY,
      t0 + 20 * DAY + pairGap,
      t0 + 25 * DAY,
      t0 + 30 * DAY,
    ]);

  it('when the threshold is derived, then 0.15 × 5 d = 18 h, inside (clusterMinMs, clusterMaxMs)', () => {
    const derived = DEFAULT_TUNING.clusterFrac * 5 * DAY;
    expect(derived).toBeCloseTo(threshold, 6);
    expect(derived).toBeGreaterThan(DEFAULT_TUNING.clusterMinMs);
    expect(derived).toBeLessThan(DEFAULT_TUNING.clusterMaxMs);
  });

  it('when a pair is exactly 18 h apart (gap equal to the threshold), then it merges', () => {
    expect(clusterCompletions(withPair(threshold))).toEqual([
      single(t0),
      single(t0 + 5 * DAY),
      single(t0 + 10 * DAY),
      single(t0 + 15 * DAY),
      session(t0 + 20 * DAY, t0 + 20 * DAY + threshold),
      single(t0 + 25 * DAY),
      single(t0 + 30 * DAY),
    ]);
  });

  it('when a pair is 18 h + 1 ms apart, then it splits', () => {
    const sessions = clusterCompletions(withPair(threshold + 1));
    expect(sessions).toHaveLength(8);
    expect(sessions[4]).toEqual(single(t0 + 20 * DAY));
    expect(sessions[5]).toEqual(single(t0 + 20 * DAY + threshold + 1));
  });
});

describe('given a gap exactly at the 4 h floor', () => {
  it('when two events are exactly clusterMinMs apart, then they merge into one session', () => {
    const log = frozenLog([t0, t0 + DEFAULT_TUNING.clusterMinMs]);
    expect(clusterCompletions(log)).toEqual([session(t0, t0 + DEFAULT_TUNING.clusterMinMs)]);
  });

  it('when two events are clusterMinMs + 1 ms apart, then they are two sessions', () => {
    const log = frozenLog([t0, t0 + DEFAULT_TUNING.clusterMinMs + 1]);
    expect(clusterCompletions(log)).toEqual([single(t0), single(t0 + DEFAULT_TUNING.clusterMinMs + 1)]);
  });

  it('when a third event sets a median that still floors, then a gap of exactly 4 h merges', () => {
    // raw gaps [4 h, 46 h] → median 25 h → 0.15 × 25 h = 3.75 h → floors to 4 h
    expect(DEFAULT_TUNING.clusterFrac * 25 * HOUR).toBeLessThan(DEFAULT_TUNING.clusterMinMs);
    const log = frozenLog([t0, t0 + 4 * HOUR, t0 + 50 * HOUR]);
    expect(clusterCompletions(log)).toEqual([session(t0, t0 + 4 * HOUR), single(t0 + 50 * HOUR)]);
  });

  it('when that gap is 4 h + 1 ms, then it splits into three sessions', () => {
    const log = frozenLog([t0, t0 + 4 * HOUR + 1, t0 + 50 * HOUR]);
    expect(clusterCompletions(log)).toEqual([single(t0), single(t0 + 4 * HOUR + 1), single(t0 + 50 * HOUR)]);
  });
});

describe('given one new completion that shifts the median raw gap by one rank (§4.1 re-clustering is bounded)', () => {
  // Six events: a 5 d, 5 d, 20 h, 7 d, 7 d raw-gap pattern. Median raw gap 5 d → threshold 18 h.
  const pairStart = t0 + 10 * DAY;
  const pairEnd = pairStart + 20 * HOUR;
  const six = [t0, t0 + 5 * DAY, pairStart, pairEnd, pairEnd + 7 * DAY, pairEnd + 14 * DAY];
  // One more 7 d gap: sorted raw gaps [20 h, 5 d, 5 d, 7 d, 7 d, 7 d] → median 6 d → threshold 21.6 h.
  const seven = [...six, pairEnd + 21 * DAY];

  it('when the thresholds are derived, then 18 h < 20 h ≤ 21.6 h, both inside the clamp range', () => {
    const before = DEFAULT_TUNING.clusterFrac * 5 * DAY;
    const after = DEFAULT_TUNING.clusterFrac * 6 * DAY;
    expect(before).toBeLessThan(20 * HOUR);
    expect(after).toBeGreaterThanOrEqual(20 * HOUR);
    expect(before).toBeGreaterThan(DEFAULT_TUNING.clusterMinMs);
    expect(after).toBeLessThan(DEFAULT_TUNING.clusterMaxMs);
  });

  it('when the 20 h pair is clustered under the 18 h threshold, then it is two sessions', () => {
    expect(clusterCompletions(frozenLog(six))).toEqual(six.map(single));
  });

  it('when one weekly completion is added, then only the 20 h pair re-clusters; everything else is unchanged', () => {
    expect(clusterCompletions(frozenLog(seven))).toEqual([
      single(t0),
      single(t0 + 5 * DAY),
      session(pairStart, pairEnd),
      single(pairEnd + 7 * DAY),
      single(pairEnd + 14 * DAY),
      single(pairEnd + 21 * DAY),
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// Spec test 4: creditAt in sessions
// ---------------------------------------------------------------------------------------------

describe('given completions that carry a creditAt (spec test 4)', () => {
  it('when a nudge-driven completion at +8 d is credited at +7 d and a +8 d 2 h log follows, then the session is credited at +7 d and ends at +8 d 2 h', () => {
    const log = frozenLog([t0, { at: t0 + 8 * DAY, creditAt: t0 + 7 * DAY }, t0 + 8 * DAY + 2 * HOUR]);
    expect(clusterCompletions(log)).toEqual([single(t0), session(t0 + 7 * DAY, t0 + 8 * DAY + 2 * HOUR)]);
  });

  it('when that session follows one ending at t0, then the recorded gap is exactly 7 d', () => {
    const log = frozenLog([t0, { at: t0 + 8 * DAY, creditAt: t0 + 7 * DAY }, t0 + 8 * DAY + 2 * HOUR]);
    const sessions = clusterCompletions(log);
    expect(sessionGaps(sessions)).toEqual([7 * DAY]);
    const estimate = estimateCadence(sessions);
    expect(estimate.gapCount).toBe(1);
    expect(estimate.intervalMs).toBe(7 * DAY);
  });

  it('when the creditAt sits on the later event of a session, then the session still takes the earliest credit', () => {
    const log = frozenLog([t0, t0 + 8 * DAY, { at: t0 + 8 * DAY + 2 * HOUR, creditAt: t0 + 7 * DAY }]);
    expect(clusterCompletions(log)).toEqual([single(t0), session(t0 + 7 * DAY, t0 + 8 * DAY + 2 * HOUR)]);
  });

  it('when creditAt is later than at, then the credit is clamped to at', () => {
    const log = frozenLog([t0, { at: t0 + 7 * DAY, creditAt: t0 + 9 * DAY }]);
    expect(clusterCompletions(log)).toEqual([single(t0), single(t0 + 7 * DAY)]);
  });

  it('when creditAt equals at, then the session is the same as for a bare completion', () => {
    const log = frozenLog([t0, { at: t0 + 7 * DAY, creditAt: t0 + 7 * DAY }]);
    expect(clusterCompletions(log)).toEqual(clusterCompletions(frozenLog([t0, t0 + 7 * DAY])));
  });

  it('when creditAt is before the previous session end, then the session carries it verbatim (min of at and creditAt)', () => {
    const log = frozenLog([t0, { at: t0 + 7 * DAY, creditAt: t0 - DAY }]);
    expect(clusterCompletions(log)).toEqual([single(t0), session(t0 - DAY, t0 + 7 * DAY)]);
  });

  it('when creditAt is before the previous session end, then the estimator floors that gap at clusterMinMs', () => {
    const log = frozenLog([t0, { at: t0 + 7 * DAY, creditAt: t0 - DAY }]);
    const estimate = estimateCadence(clusterCompletions(log));
    expect(estimate.gapCount).toBe(1);
    expect(estimate.intervalMs).toBe(DEFAULT_TUNING.clusterMinMs);
  });

  it('when creditAt is NaN, +Infinity or -Infinity, then it is dropped and the credit is at', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const log = frozenLog([t0, { at: t0 + 7 * DAY, creditAt: bad }]);
      expect(clusterCompletions(log)).toEqual([single(t0), single(t0 + 7 * DAY)]);
    }
  });

  it('when a creditAt is close to the previous event, then it does not take part in the merge decision (only at does)', () => {
    const log = frozenLog([t0, { at: t0 + 7 * DAY, creditAt: t0 + HOUR }]);
    expect(clusterCompletions(log)).toEqual([single(t0), session(t0 + HOUR, t0 + 7 * DAY)]);
  });

  it('when events arrive unsorted, then creditAt travels with its event and the result is order-independent', () => {
    const sorted = frozenLog([t0, { at: t0 + 8 * DAY, creditAt: t0 + 7 * DAY }, t0 + 8 * DAY + 2 * HOUR]);
    const shuffled = frozenLog([t0 + 8 * DAY + 2 * HOUR, t0, { at: t0 + 8 * DAY, creditAt: t0 + 7 * DAY }]);
    expect(clusterCompletions(shuffled)).toEqual(clusterCompletions(sorted));
  });
});

// ---------------------------------------------------------------------------------------------
// Spec test 28: degenerate same-day log
// ---------------------------------------------------------------------------------------------

describe('given six events inside three hours (spec test 28)', () => {
  const offsets = [0, 20 * MINUTE, 45 * MINUTE, 70 * MINUTE, 2 * HOUR, 3 * HOUR];
  const log = frozenLog(offsets.map((o) => t0 + o));
  const lastEvent = t0 + 3 * HOUR;

  it('when clustered, then the burst is one session from the first event to the last', () => {
    expect(clusterCompletions(log)).toEqual([session(t0, lastEvent)]);
  });

  it('when estimated with a 7 d seed, then the kind is seed-only with zero observed gaps', () => {
    const estimate = estimateCadence(clusterCompletions(log), 7 * DAY);
    expect(estimate.kind).toBe('seed-only');
    expect(estimate.gapCount).toBe(0);
    expect(estimate.seedWeight).toBe(DEFAULT_TUNING.pseudoGaps);
    expect(estimate.intervalMs).toBe(7 * DAY);
  });

  it('when estimated with no seed, then the burst contributes zero gaps and the kind is none', () => {
    const estimate = estimateCadence(clusterCompletions(log));
    expect(estimate.kind).toBe('none');
    expect(estimate.gapCount).toBe(0);
    expect(estimate.intervalMs).toBeNull();
  });

  it('when scheduled with a 7 d seed, then the anchor is the last event of the burst', () => {
    const task: TaskSpec = Object.freeze({ id: 'plants', createdAt: t0 - DAY, seedIntervalMs: 7 * DAY });
    const schedule = getSchedule(task, log, INITIAL_FEEDBACK, lastEvent);
    expect(schedule.estimate.kind).toBe('seed-only');
    expect(schedule.anchorAt).toBe(lastEvent);
    expect(schedule.expectedDueAt).toBe(lastEvent + 7 * DAY);
  });
});

// ---------------------------------------------------------------------------------------------
// Spec test 30: appendCompletion
// ---------------------------------------------------------------------------------------------

describe('given appendCompletion() (spec test 30)', () => {
  const cap = maxStoredCompletions(DEFAULT_TUNING);
  const fullLog = () => Array.from({ length: cap }, (_, i) => t0 + i * DAY);

  it('when appending to an empty log, then the result is that one event as an {at} object', () => {
    expect(appendCompletion(frozenLog([]), t0)).toStrictEqual([ev(t0)]);
  });

  it('when appending a bare number, then existing and new events are normalized to {at} objects without creditAt', () => {
    const out = appendCompletion(frozenLog([t0]), t0 + DAY);
    expect(out).toStrictEqual([ev(t0), ev(t0 + DAY)]);
  });

  it('when appending an event object, then it is stored as given', () => {
    const out = appendCompletion(frozenLog([t0]), { at: t0 + DAY });
    expect(out).toStrictEqual([ev(t0), ev(t0 + DAY)]);
  });

  it('when a backdated event is appended, then it is sorted into place by at', () => {
    const out = appendCompletion(frozenLog([t0 + 2 * DAY, t0 + 3 * DAY]), { at: t0 + DAY });
    expect(out).toStrictEqual([ev(t0 + DAY), ev(t0 + 2 * DAY), ev(t0 + 3 * DAY)]);
  });

  it('when the existing log is unsorted, then the result is sorted', () => {
    const out = appendCompletion(frozenLog([t0 + 3 * DAY, t0, t0 + 2 * DAY]), t0 + DAY);
    expect(out).toStrictEqual([ev(t0), ev(t0 + DAY), ev(t0 + 2 * DAY), ev(t0 + 3 * DAY)]);
  });

  it('when the appended event is at epoch 0, then it is kept (0 is a valid instant)', () => {
    expect(appendCompletion(frozenLog([DAY]), 0)).toStrictEqual([ev(0), ev(DAY)]);
  });

  it('when the existing log contains non-finite at values, then they are dropped', () => {
    const dirty = frozenLog([Number.NaN, t0, { at: Number.POSITIVE_INFINITY }, Number.NEGATIVE_INFINITY]);
    expect(appendCompletion(dirty, t0 + DAY)).toStrictEqual([ev(t0), ev(t0 + DAY)]);
  });

  it('when the appended event itself has a non-finite at, then it is dropped and the log is otherwise unchanged', () => {
    expect(appendCompletion(frozenLog([t0]), Number.NaN)).toStrictEqual([ev(t0)]);
    expect(appendCompletion(frozenLog([t0]), { at: Number.POSITIVE_INFINITY })).toStrictEqual([ev(t0)]);
  });

  it('when an event carries a finite creditAt, then it is preserved', () => {
    const out = appendCompletion(frozenLog([t0]), { at: t0 + 8 * DAY, creditAt: t0 + 7 * DAY });
    expect(out).toStrictEqual([ev(t0), ev(t0 + 8 * DAY, t0 + 7 * DAY)]);
  });

  it('when an event carries a non-finite creditAt, then it is not stored (no NaN/Infinity ever persists)', () => {
    const out = appendCompletion(frozenLog([t0]), { at: t0 + 8 * DAY, creditAt: Number.NaN });
    expect(out).toStrictEqual([ev(t0), ev(t0 + 8 * DAY)]);
  });

  it('when the result is serialized to JSON and back, then it is unchanged (JSON-safe output)', () => {
    const out = appendCompletion(frozenLog([t0, { at: t0 + 8 * DAY, creditAt: t0 + 7 * DAY }]), t0 + 16 * DAY);
    expect(JSON.parse(JSON.stringify(out))).toStrictEqual(out);
  });

  it('when a 37th event is appended to 36, then the log is trimmed to the newest 36', () => {
    expect(cap).toBe(36);
    const out = appendCompletion(frozenLog(fullLog()), t0 + cap * DAY);
    expect(out).toHaveLength(cap);
    expect(out).toStrictEqual(Array.from({ length: cap }, (_, i) => ev(t0 + (i + 1) * DAY)));
  });

  it('when the log is already over the cap, then it is trimmed to the newest 36 as well', () => {
    const oversized = Array.from({ length: cap + 4 }, (_, i) => t0 + i * DAY);
    const out = appendCompletion(frozenLog(oversized), t0 + (cap + 4) * DAY);
    expect(out).toHaveLength(cap);
    expect(out[0]).toStrictEqual(ev(t0 + 5 * DAY));
    expect(out[cap - 1]).toStrictEqual(ev(t0 + (cap + 4) * DAY));
  });

  it('when the log is exactly at the cap and nothing is appended beyond it, then nothing is trimmed', () => {
    const out = appendCompletion(frozenLog(fullLog().slice(1)), t0);
    expect(out).toHaveLength(cap);
    expect(out[0]).toStrictEqual(ev(t0));
  });

  it('when a backdated event older than everything is appended to a full log, then it is the one trimmed', () => {
    const shifted = fullLog().map((at) => at + DAY); // t0+1d … t0+36d
    const out = appendCompletion(frozenLog(shifted), t0);
    expect(out).toStrictEqual(shifted.map((at) => ev(at)));
  });

  it('when non-finite entries are present, then they do not consume storage slots (dropped before trimming)', () => {
    const withJunk = [Number.NaN, ...fullLog(), { at: Number.POSITIVE_INFINITY }];
    const out = appendCompletion(frozenLog(withJunk), t0 + cap * DAY);
    expect(out).toStrictEqual(Array.from({ length: cap }, (_, i) => ev(t0 + (i + 1) * DAY)));
  });

  it('when maxGaps is overridden to 2, then the cap is 6 and the newest 6 are kept', () => {
    const small = tuning({ maxGaps: 2 });
    expect(maxStoredCompletions(small)).toBe(6);
    const six = Array.from({ length: 6 }, (_, i) => t0 + i * DAY);
    const out = appendCompletion(frozenLog(six), t0 + 6 * DAY, small);
    expect(out).toStrictEqual(Array.from({ length: 6 }, (_, i) => ev(t0 + (i + 1) * DAY)));
  });

  it('when the input is frozen, then appending neither throws nor mutates it and returns a new array', () => {
    const input = frozenLog([t0 + 2 * DAY, { at: t0 + 3 * DAY, creditAt: t0 + 2 * DAY + 12 * HOUR }]);
    const snapshot = JSON.parse(JSON.stringify(input));
    let out: CompletionEvent[] = [];
    expect(() => {
      out = appendCompletion(input, t0 + DAY);
    }).not.toThrow();
    expect(out).not.toBe(input);
    expect(out).toHaveLength(3);
    expect(input).toEqual(snapshot);
  });

  it('when nothing needs trimming or sorting, then the result is still a new array', () => {
    const input = frozenLog([t0]);
    const out = appendCompletion(input, t0 + DAY);
    expect(out).not.toBe(input);
  });

  it('when an exact duplicate timestamp is appended, then both are kept (clustering folds them later)', () => {
    const out = appendCompletion(frozenLog([t0]), t0);
    expect(out).toStrictEqual([ev(t0), ev(t0)]);
    expect(clusterCompletions(out)).toEqual([single(t0)]);
  });

  it('when called twice with the same inputs, then the results are deep-equal (deterministic)', () => {
    const input = frozenLog([t0 + 2 * DAY, t0]);
    expect(appendCompletion(input, t0 + DAY)).toStrictEqual(appendCompletion(input, t0 + DAY));
  });

  it('when a "did it earlier" completion lands within the threshold of an existing session, then it merges into it', () => {
    const weekly = frozenLog([t0, t0 + 7 * DAY, t0 + 14 * DAY]);
    const backdated = appendCompletion(weekly, { at: t0 + 7 * DAY + 3 * HOUR });
    expect(clusterCompletions(backdated)).toEqual([
      single(t0),
      session(t0 + 7 * DAY, t0 + 7 * DAY + 3 * HOUR),
      single(t0 + 14 * DAY),
    ]);
  });

  it('when a "did it earlier" completion lands between sessions, then it becomes its own session and may move the anchor back', () => {
    const weekly = frozenLog([t0, t0 + 7 * DAY]);
    const backdated = appendCompletion(weekly, { at: t0 + 3 * DAY });
    expect(clusterCompletions(backdated)).toEqual([single(t0), single(t0 + 3 * DAY), single(t0 + 7 * DAY)]);
  });
});
