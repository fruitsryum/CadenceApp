import * as fs from 'fs';
import * as path from 'path';
import type { CompletionEvent, FeedbackState, Schedule, TaskSpec, Tuning } from '../tempo';
import {
  DAY,
  DEFAULT_TUNING,
  HOUR,
  INITIAL_FEEDBACK,
  applyNudgeAction,
  clusterCompletions,
  estimateCadence,
  getSchedule,
  mad,
  median,
} from '../tempo';

const t0 = 1_800_000_000_000;
const T = DEFAULT_TUNING;
const d = (n: number) => n * DAY;

function logFromGaps(gapsDays: readonly number[], start = t0): number[] {
  const out = [start];
  for (const g of gapsDays) out.push(out[out.length - 1] + d(g));
  return out;
}
const tight = (n: number, gapDays: number) => Array.from({ length: n }, () => gapDays);
const weeklyLog = logFromGaps(tight(7, 7));
const lastWeekly = weeklyLog[weeklyLog.length - 1];
const weeklyTask: TaskSpec = { id: 'weekly', createdAt: t0 - d(1) };

describe('given the skip addendum', () => {
  it('when the last skip is later than the last completion, then the anchor is the skip', () => {
    const skipAt = lastWeekly + d(10);
    const s = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, skipAt + HOUR, T, [skipAt]);
    expect(s.anchorAt).toBe(skipAt);
    expect(s.expectedDueAt).toBe(skipAt + d(7));
  });

  it('when a skip is earlier than the last completion, then the completion still anchors', () => {
    const s = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1), T, [lastWeekly - d(3)]);
    expect(s.anchorAt).toBe(lastWeekly);
  });

  it('when a skip sits inside a gap, then that gap is excluded and gapCount counts only used gaps', () => {
    const inside = weeklyLog[3] + d(2);
    const s = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1), T, [inside]);
    expect(s.estimate.gapCount).toBe(6);
    expect(s.estimate.intervalMs).toBe(d(7));
  });

  it('when a skip is immediately followed by a completion, then only the gap spanning the skip is dropped', () => {
    const skipAt = lastWeekly + d(10);
    const log = [...weeklyLog, skipAt + HOUR, skipAt + HOUR + d(7)];
    const est = estimateCadence(clusterCompletions(log), undefined, T, [skipAt]);
    expect(est.gapCount).toBe(8); // 7 original + the one after the skip; the spanning gap is gone
    expect(est.intervalMs).toBe(d(7));
  });

  it('when a skip happens before any completion on a seeded task, then it anchors at the skip if later than creation', () => {
    const task: TaskSpec = { id: 'seed', createdAt: t0, seedIntervalMs: d(7) };
    const s = getSchedule(task, [], INITIAL_FEEDBACK, t0 + d(3), T, [t0 + d(2)]);
    expect(s.estimate.kind).toBe('seed-only');
    expect(s.anchorAt).toBe(t0 + d(2));
    const earlier = getSchedule(task, [], INITIAL_FEEDBACK, t0 + d(3), T, [t0 - d(2)]);
    expect(earlier.anchorAt).toBe(t0);
  });

  it('when the task is a one-off, then skips are ignored', () => {
    const task: TaskSpec = { id: 'one', createdAt: t0, dueAt: t0 + d(3) };
    const withSkip = getSchedule(task, [], INITIAL_FEEDBACK, t0 + d(1), T, [t0 + d(0.5)]);
    const without = getSchedule(task, [], INITIAL_FEEDBACK, t0 + d(1));
    expect(withSkip).toEqual(without);
  });

  it('when skips are not finite, then they are ignored', () => {
    const a = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1), T, [Number.NaN, Number.POSITIVE_INFINITY]);
    const b = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1));
    expect(a).toEqual(b);
  });

  it('when a skip lands exactly on a completion timestamp, then it spans no gap (the boundaries are strict)', () => {
    for (const at of [weeklyLog[3], weeklyLog[4]]) {
      const s = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1), T, [at]);
      expect(s.estimate.gapCount).toBe(7);
      expect(s.estimate).toEqual(getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1)).estimate);
    }
  });

  it('when a skip excludes a gap, then the window is taken over the used gaps (exclusion happens before windowing)', () => {
    // 14 gaps: seven of 3 days, then seven of 7 days; the skip sits inside the last gap.
    const log = logFromGaps([...tight(7, 3), ...tight(7, 7)]);
    const skipAt = log[log.length - 1] - d(1);
    const est = estimateCadence(clusterCompletions(log), undefined, T, [skipAt]);
    // used gaps: 3,3,3,3,3,3,3,7,7,7,7,7,7 -> newest 12: six 3s and six 7s -> median 5 d
    expect(est.gapCount).toBe(T.maxGaps);
    expect(est.intervalMs! / DAY).toBeCloseTo(5, 9);
    // window-then-exclude would have given 11 gaps with a median of 7 d
  });

  it('when the skip action is applied, then counters, snooze and pending nudge are all cleared', () => {
    const fb: FeedbackState = {
      notYetSinceCompletion: 2,
      nudgesSinceCompletion: 3,
      snoozedUntil: t0 + d(1),
      lastNudgeAt: t0,
      pendingNudgeAt: t0 + d(1),
    };
    expect(applyNudgeAction(fb, 'skip', t0 + d(2))).toEqual(INITIAL_FEEDBACK);
  });
});

describe('given tuning overrides, frozen inputs and JSON round-trips (spec test 32)', () => {
  it('when clusterMinMs is lowered to 1 hour, then a 2-hour pair becomes two sessions', () => {
    const pair = [t0, t0 + 2 * HOUR];
    expect(clusterCompletions(pair)).toHaveLength(1);
    expect(clusterCompletions(pair, { ...T, clusterMinMs: HOUR })).toHaveLength(2);
  });

  it('when inputs are deep-frozen, then nothing throws and outputs are unchanged', () => {
    const task = Object.freeze({ id: 'f', createdAt: t0 - d(1), seedIntervalMs: d(7) }) as TaskSpec;
    const events: CompletionEvent[] = weeklyLog.map((at) => Object.freeze({ at }) as CompletionEvent);
    const log = Object.freeze(events) as readonly CompletionEvent[];
    const fb = Object.freeze({ ...INITIAL_FEEDBACK, pendingNudgeAt: lastWeekly + d(7.35) }) as FeedbackState;
    const tuning = Object.freeze({ ...T }) as Tuning;
    const skips = Object.freeze([lastWeekly - d(100)]) as readonly number[];
    const now = lastWeekly + d(8);
    const run = () => getSchedule(task, log, fb, now, tuning, skips);
    expect(run).not.toThrow();
    expect(() => applyNudgeAction(fb, 'notYet', now)).not.toThrow();
    expect(run()).toEqual(getSchedule(task, weeklyLog, { ...fb }, now, { ...T }, [...skips]));
  });

  it('when two calls receive deep-equal inputs, then they return deep-equal schedules', () => {
    const a = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(8));
    const b = getSchedule({ ...weeklyTask }, [...weeklyLog], { ...INITIAL_FEEDBACK }, lastWeekly + d(8));
    expect(b).toEqual(a);
  });

  it('when the returned feedback goes through JSON, then it reproduces identical outputs', () => {
    const s = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(8));
    const round = JSON.parse(JSON.stringify(s.feedback)) as FeedbackState;
    expect(round).toEqual(s.feedback);
    expect(getSchedule(weeklyTask, weeklyLog, round, lastWeekly + d(9))).toEqual(
      getSchedule(weeklyTask, weeklyLog, s.feedback, lastWeekly + d(9)),
    );
  });

  it('then the engine source reads no clock and no randomness, and references every tunable', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'tempo.ts'), 'utf8');
    expect(source).not.toMatch(/Date\.now/);
    expect(source).not.toMatch(/Math\.random/);
    expect(source).not.toMatch(/new Date/);
    for (const key of Object.keys(T)) {
      expect(source).toMatch(new RegExp(`\\b${key}\\b`));
    }
  });
});

function walk(value: unknown, pathSoFar: string, problems: string[]): void {
  if (value === undefined) problems.push(`${pathSoFar} is undefined`);
  else if (typeof value === 'number' && !Number.isFinite(value)) problems.push(`${pathSoFar} is ${value}`);
  else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${pathSoFar}[${i}]`, problems));
  else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) walk(v, `${pathSoFar}.${k}`, problems);
  }
}

describe('given JSON safety of the whole Schedule', () => {
  const cases: [string, Schedule][] = [
    ['recurring', getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(8))],
    ['seed-only', getSchedule({ id: 's', createdAt: t0, seedIntervalMs: d(7) }, [], INITIAL_FEEDBACK, t0 + d(1))],
    ['none', getSchedule({ id: 'n', createdAt: t0 }, [], INITIAL_FEEDBACK, t0 + d(1))],
    ['one-off', getSchedule({ id: 'o', createdAt: t0, dueAt: t0 + d(3) }, [], INITIAL_FEEDBACK, t0 + d(1))],
    ['one-off done', getSchedule({ id: 'o', createdAt: t0, dueAt: t0 + d(3) }, [t0 + d(2)], INITIAL_FEEDBACK, t0 + d(4))],
    ['quiet', getSchedule(weeklyTask, weeklyLog, { notYetSinceCompletion: 0, nudgesSinceCompletion: 5, lastNudgeAt: lastWeekly + d(20) }, lastWeekly + d(21))],
  ];
  for (const [name, s] of cases) {
    it(`when the ${name} schedule is stringified and parsed, then it is identical and holds no undefined, NaN or Infinity`, () => {
      const problems: string[] = [];
      walk(s, 'schedule', problems);
      expect(problems).toEqual([]);
      expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    });
  }
});

describe('given hostile inputs', () => {
  it('when timestamps are huge or tuning values tiny, then nothing is NaN', () => {
    const far = 7_300_000_000_000; // year 2201
    const log = logFromGaps(tight(7, 7), far);
    const tiny: Tuning = { ...T, clusterMinMs: 1, clusterMaxMs: 2, minRenudgeMs: 1, relSpreadFloor: 1e-9 };
    const s = getSchedule({ id: 'far', createdAt: far - d(1) }, log, INITIAL_FEEDBACK, far + d(60), tiny);
    const problems: string[] = [];
    walk(s, 'schedule', problems);
    expect(problems).toEqual([]);
    expect(s.nextNudgeAt).not.toBeNull();
  });

  it('when a one-off has a seed and completions, then it never infers', () => {
    const task: TaskSpec = { id: 'o', createdAt: t0, dueAt: t0 + d(3), seedIntervalMs: d(7) };
    const s = getSchedule(task, weeklyLog, INITIAL_FEEDBACK, t0 + d(60));
    expect(s.estimate.kind).toBe('one-off');
    expect(s.status).toBe('done');
    expect(s.estimate.intervalMs).toBeNull();
  });

  it('when a one-off with a pending snooze is completed, then it is done', () => {
    const task: TaskSpec = { id: 'o', createdAt: t0, dueAt: t0 + d(3) };
    const fb: FeedbackState = { notYetSinceCompletion: 1, nudgesSinceCompletion: 1, snoozedUntil: t0 + d(5), pendingNudgeAt: t0 + d(5) };
    const s = getSchedule(task, [t0 + d(4)], fb, t0 + d(4) + HOUR);
    expect(s.status).toBe('done');
    expect(s.nextNudgeAt).toBeNull();
    expect(s.feedback.pendingNudgeAt).toBeUndefined();
  });

  it('when median or mad get an empty array, then they throw a RangeError', () => {
    expect(() => median([])).toThrow(RangeError);
    expect(() => mad([], 0)).toThrow(RangeError);
  });

  it('when a completion is dated in the future, then the schedule self-corrects as time passes', () => {
    const now = t0 + d(10);
    const task: TaskSpec = { id: 'skew', createdAt: t0, seedIntervalMs: d(7) };
    const early = getSchedule(task, [now + d(2)], INITIAL_FEEDBACK, now);
    expect(early.dueScore).toBe(0);
    const later = getSchedule(task, [now + d(2)], INITIAL_FEEDBACK, now + d(2) + d(7));
    expect(later.dueScore).toBeCloseTo(0.5, 12);
  });
});

describe('given a skip near a credited completion (added 3 Sept)', () => {
  const credited = [...weeklyLog, { at: lastWeekly + d(12), creditAt: lastWeekly + d(7) }];

  it('when the skip falls after the next session\'s credit instant, then that gap is kept', () => {
    const est = estimateCadence(clusterCompletions(credited), undefined, T, [lastWeekly + d(9)]);
    expect(est.gapCount).toBe(8);
    expect(est.intervalMs).toBe(d(7));
  });

  it('when the skip falls between the previous end and the next credit instant, then that gap is dropped', () => {
    const est = estimateCadence(clusterCompletions(credited), undefined, T, [lastWeekly + d(5)]);
    expect(est.gapCount).toBe(7);
    expect(est.intervalMs).toBe(d(7));
  });
});
