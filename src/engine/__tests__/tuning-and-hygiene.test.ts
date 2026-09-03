/**
 * Two jobs: (1) every tunable must be load-bearing, so each one is overridden
 * with an independently computed expectation (a hard-coded constant fails
 * here); (2) corrupted persisted data and degenerate tuning never produce NaN,
 * Infinity or undefined-valued keys.
 */
import type { FeedbackState, Session, TaskSpec, Tuning } from '../tempo';
import {
  DAY,
  DEFAULT_TUNING,
  HOUR,
  INITIAL_FEEDBACK,
  MAD_TO_SIGMA,
  appendCompletion,
  applyNudgeAction,
  clusterCompletions,
  estimateCadence,
  getSchedule,
  settleFeedback,
  validateTuning,
} from '../tempo';

const t0 = 1_800_000_000_000;
const T = DEFAULT_TUNING;
const d = (n: number) => n * DAY;
const h = (n: number) => n * HOUR;
const over = (patch: Partial<Tuning>): Tuning => ({ ...T, ...patch });

function logFromGaps(gapsDays: readonly number[], start = t0): number[] {
  const out = [start];
  for (const g of gapsDays) out.push(out[out.length - 1] + d(g));
  return out;
}
const tight = (n: number, gapDays: number) => Array.from({ length: n }, () => gapDays);
const sessionsFromGaps = (gapsDays: readonly number[]): Session[] => clusterCompletions(logFromGaps(gapsDays));
const weeklyLog = logFromGaps(tight(7, 7));
const lastWeekly = weeklyLog[weeklyLog.length - 1];
const weeklyTask: TaskSpec = { id: 'weekly', createdAt: t0 - d(1) };

describe('given maxGaps is overridden to 4', () => {
  const t = over({ maxGaps: 4 });

  it('when a 7-day seed meets two 10-day gaps, then the seed weighs 2 x (1 - 2/4) = 1 and the estimate is 9 days', () => {
    const est = estimateCadence(sessionsFromGaps([10, 10]), d(7), t);
    expect(est.seedWeight).toBe(1);
    expect(est.intervalMs! / DAY).toBeCloseTo(9, 9);
    expect(est.kind).toBe('blended');
  });

  it('when four gaps exist, then the seed has retired already', () => {
    const est = estimateCadence(sessionsFromGaps(tight(4, 10)), d(7), t);
    expect(est.seedWeight).toBe(0);
    expect(est.kind).toBe('observed');
  });

  it('when the window is 4 gaps, then only the newest four count', () => {
    const sessions = sessionsFromGaps([7, 7, 7, 7, 14, 14]);
    expect(estimateCadence(sessions).intervalMs! / DAY).toBeCloseTo(7, 9);
    const est = estimateCadence(sessions, undefined, t);
    expect(est.gapCount).toBe(4);
    expect(est.intervalMs! / DAY).toBeCloseTo(10.5, 9);
  });
});

describe('given nudgeLatenessZ is overridden', () => {
  it('when z = 1, then the nudge point is a full wobble late (7.7 days for a metronomic weekly task)', () => {
    const s = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1), over({ nudgeLatenessZ: 1 }));
    expect((s.idealNudgeAt! - s.anchorAt!) / DAY).toBeCloseTo(7.7, 9);
    expect(getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(7.7), over({ nudgeLatenessZ: 1 })).dueScore).toBeCloseTo(1, 9);
  });

  it('when z = 0 (allowed but degenerate), then the nudge point is expected-due and the score stays finite and monotone', () => {
    const t = over({ nudgeLatenessZ: 0 });
    const at = (now: number) => getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, now, t);
    const expected = lastWeekly + d(7);
    expect(at(lastWeekly + d(1)).idealNudgeAt).toBe(expected);
    expect(at(expected - 1).dueScore).toBeCloseTo(0.5, 6);
    expect(at(expected).dueScore).toBe(1);
    expect(at(expected + d(1)).dueScore).toBeCloseTo(2, 9);
    expect(at(lastWeekly + d(1)).nextNudgeAt).toBe(expected);
    let prev = -1;
    for (let i = 0; i <= 400; i++) {
      const s = at(lastWeekly + i * h(1));
      expect(Number.isFinite(s.dueScore)).toBe(true);
      expect(s.dueScore).toBeGreaterThanOrEqual(prev);
      prev = s.dueScore;
    }
  });
});

describe('given minRenudgeMs is overridden', () => {
  it('when it is 2 days, then a metronomic weekly task backs off by 2, 6, 12 and 20 days', () => {
    const t = over({ minRenudgeMs: d(2) });
    const ideal = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1), t).nextNudgeAt!;
    let fb: FeedbackState = { ...INITIAL_FEEDBACK, pendingNudgeAt: ideal };
    let lastFire = ideal;
    for (const off of [2, 6, 12, 20]) {
      const s = getSchedule(weeklyTask, weeklyLog, fb, lastFire + h(1), t);
      expect(s.nextNudgeAt).toBe(ideal + d(off));
      fb = s.feedback;
      lastFire = s.nextNudgeAt!;
    }
  });

  it('when it is 12 hours, then a one-off ramps over the final 12 hours', () => {
    const t = over({ minRenudgeMs: h(12) });
    const task: TaskSpec = { id: 'o', createdAt: t0, dueAt: t0 + d(3) };
    expect(getSchedule(task, [], INITIAL_FEEDBACK, t0 + d(3) - h(12), t).dueScore).toBe(0);
    expect(getSchedule(task, [], INITIAL_FEEDBACK, t0 + d(3) - h(6), t).dueScore).toBeCloseTo(0.5, 12);
    expect(getSchedule(task, [], INITIAL_FEEDBACK, t0 + d(3) - h(6)).dueScore).toBeCloseTo(0.75, 12);
  });
});

describe('given the stretch tunables are overridden', () => {
  it('when stretchPerNotYet is 0.5 and the cap 1.6, then one not-yet gives 1.5 and three give 1.6', () => {
    const t = over({ stretchPerNotYet: 0.5, maxStretchFactor: 1.6 });
    const now = lastWeekly + d(9);
    const one = applyNudgeAction(INITIAL_FEEDBACK, 'notYet', now);
    const three = applyNudgeAction(applyNudgeAction(one, 'notYet', now), 'notYet', now);
    expect(getSchedule(weeklyTask, weeklyLog, one, now, t).stretchFactor).toBeCloseTo(1.5, 12);
    expect(getSchedule(weeklyTask, weeklyLog, three, now, t).stretchFactor).toBeCloseTo(1.6, 12);
    expect(getSchedule(weeklyTask, weeklyLog, three, now).stretchFactor).toBeCloseTo(1.45, 12);
  });
});

describe('given maxNudgesPerCycle is 2', () => {
  it('when two nudges have been delivered, then the task goes quiet', () => {
    const t = over({ maxNudgesPerCycle: 2 });
    const ideal = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1), t).nextNudgeAt!;
    const first = getSchedule(weeklyTask, weeklyLog, { ...INITIAL_FEEDBACK, pendingNudgeAt: ideal }, ideal + h(1), t);
    expect(first.nextNudgeAt).toBe(ideal + d(1));
    const second = getSchedule(weeklyTask, weeklyLog, first.feedback, ideal + d(1) + h(1), t);
    expect(second.status).toBe('quiet');
    expect(second.nextNudgeAt).toBeNull();
    expect(getSchedule(weeklyTask, weeklyLog, first.feedback, ideal + d(1) + h(1)).status).toBe('waiting');
  });
});

describe('given pseudoGaps 4 and defaultRelSpread 0.5', () => {
  const t = over({ pseudoGaps: 4, defaultRelSpread: 0.5 });

  it('when a task runs on its seed, then the seed weighs 4, the spread is 0.5 and confidence is 4/8 x 0.75', () => {
    const est = estimateCadence([], d(7), t);
    expect(est.seedWeight).toBe(4);
    expect(est.relSpread).toBe(0.5);
    expect(est.toleranceMs! / DAY).toBeCloseTo(3.5, 9);
    expect(est.confidence).toBeCloseTo(0.375, 12);
    expect(est.tone).toBe('question');
  });

  it('when one gap is observed with no seed, then the spread shrinks toward 0.5 with weight 4', () => {
    const est = estimateCadence(sessionsFromGaps([10]), undefined, t);
    expect(est.relSpread).toBeCloseTo(0.4, 12);
    expect(est.confidence).toBeCloseTo((1 / 5) * 0.8, 12);
  });

  it('when pseudoGaps is 0, then a seed carries no weight at all', () => {
    expect(estimateCadence([], d(7), over({ pseudoGaps: 0 })).kind).toBe('none');
    const est = estimateCadence(sessionsFromGaps([10]), d(7), over({ pseudoGaps: 0 }));
    expect(est.seedWeight).toBe(0);
    expect(est.intervalMs! / DAY).toBeCloseTo(10, 9);
    expect(est.relSpread).toBe(T.relSpreadFloor);
  });
});

describe('given the spread clamps are overridden', () => {
  const chaotic = sessionsFromGaps([2, 30, 4, 40, 6, 50]);

  it('when the floor is 0.2, then a metronomic task gets a 1.4-day tolerance and nudges at 7.7 days', () => {
    const t = over({ relSpreadFloor: 0.2 });
    const s = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1), t);
    expect(s.estimate.relSpread).toBe(0.2);
    expect(s.effectiveToleranceMs! / DAY).toBeCloseTo(1.4, 9);
    expect((s.idealNudgeAt! - s.anchorAt!) / DAY).toBeCloseTo(7.7, 9);
  });

  it('when the ceiling is 0.5, then the chaotic task is capped there', () => {
    const est = estimateCadence(chaotic, undefined, over({ relSpreadCeil: 0.5 }));
    expect(est.relSpread).toBe(0.5);
    expect(est.toleranceMs! / DAY).toBeCloseTo(9, 9);
  });

  it('when the ceiling is 1.5, then the raw spread shows through and regularity is clamped at 1', () => {
    const est = estimateCadence(chaotic, undefined, over({ relSpreadCeil: 1.5 }));
    const obsCV = (MAD_TO_SIGMA * 15) / 18;
    expect(est.relSpread).toBeCloseTo((6 * obsCV + 2 * 0.35) / 8, 12);
    expect(est.relSpread).toBeCloseTo(1.014125, 6);
    expect(est.confidence).toBeCloseTo(0.375, 12); // 6/8 x (1 - min(1.014, 1)/2)
    expect(est.tone).toBe('question');
  });
});

describe('given the clustering tunables are overridden', () => {
  it('when clusterFrac is 0.5 with a 5-day ceiling, then a completion 2 days after another merges into its session', () => {
    const log = [...weeklyLog, weeklyLog[3] + d(2)].sort((a, b) => a - b);
    expect(clusterCompletions(log)).toHaveLength(9);
    expect(clusterCompletions(log, over({ clusterFrac: 0.5, clusterMaxMs: d(5) }))).toHaveLength(8);
  });

  it('when clusterMinMs is 12 hours, then the gap floor for a stale credit is 12 hours', () => {
    const log = [t0, { at: t0 + d(7), creditAt: t0 - d(1) }];
    expect(estimateCadence(clusterCompletions(log)).intervalMs).toBe(T.clusterMinMs);
    const t = over({ clusterMinMs: h(12) });
    expect(estimateCadence(clusterCompletions(log, t), undefined, t).intervalMs).toBe(h(12));
  });
});

describe('given invalid tuning', () => {
  const bad: [string, Partial<Tuning>][] = [
    ['maxGaps 0', { maxGaps: 0 }],
    ['maxGaps fractional', { maxGaps: 2.5 }],
    ['pseudoGaps negative', { pseudoGaps: -1 }],
    ['maxStretchFactor below 1', { maxStretchFactor: 0.5 }],
    ['stretchPerNotYet negative', { stretchPerNotYet: -0.5 }],
    ['clusterMinMs 0', { clusterMinMs: 0 }],
    ['clusterMaxMs below clusterMinMs', { clusterMaxMs: HOUR }],
    ['clusterFrac negative', { clusterFrac: -0.1 }],
    ['minRenudgeMs 0', { minRenudgeMs: 0 }],
    ['relSpreadFloor 0', { relSpreadFloor: 0 }],
    ['relSpreadCeil below floor', { relSpreadCeil: 0.05 }],
    ['nudgeLatenessZ negative', { nudgeLatenessZ: -1 }],
    ['maxNudgesPerCycle 0', { maxNudgesPerCycle: 0 }],
    ['suggestMin above confidentMin', { suggestMin: 0.7 }],
    ['a NaN field', { clusterFrac: Number.NaN }],
    ['an infinite field', { minRenudgeMs: Number.POSITIVE_INFINITY }],
  ];

  for (const [name, patch] of bad) {
    it(`when ${name}, then every entry point throws a RangeError`, () => {
      const t = over(patch);
      expect(() => validateTuning(t)).toThrow(RangeError);
      expect(() => getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1), t)).toThrow(RangeError);
      expect(() => estimateCadence(sessionsFromGaps([7]), undefined, t)).toThrow(RangeError);
      expect(() => clusterCompletions(weeklyLog, t)).toThrow(RangeError);
      expect(() => appendCompletion(weeklyLog, t0, t)).toThrow(RangeError);
    });
  }

  it('when the defaults or a valid hostile override are used, then nothing throws', () => {
    expect(() => validateTuning(T)).not.toThrow();
    const hostile = over({ clusterMinMs: 1, clusterMaxMs: 2, minRenudgeMs: 1, relSpreadFloor: 1e-9, nudgeLatenessZ: 0, pseudoGaps: 0 });
    expect(() => validateTuning(hostile)).not.toThrow();
    expect(() => getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1), hostile)).not.toThrow();
  });
});

describe('given corrupted persisted feedback', () => {
  const now = lastWeekly + d(9);
  const nullish = (v: unknown) => v as unknown as number;

  it('when snoozedUntil is NaN or null, then it reads as absent and the overdue task nudges now', () => {
    for (const bad of [Number.NaN, nullish(null), Number.POSITIVE_INFINITY]) {
      const s = getSchedule(weeklyTask, weeklyLog, { notYetSinceCompletion: 1, nudgesSinceCompletion: 0, snoozedUntil: bad }, now);
      expect(s.status).toBe('nudge-now');
      expect(s.nextNudgeAt).toBe(now);
      expect('snoozedUntil' in s.feedback).toBe(false);
    }
  });

  it('when lastNudgeAt is NaN or null with delivered nudges, then the back-off floor is ignored and the result is finite', () => {
    for (const bad of [Number.NaN, nullish(null)]) {
      const s = getSchedule(weeklyTask, weeklyLog, { notYetSinceCompletion: 0, nudgesSinceCompletion: 1, lastNudgeAt: bad }, now);
      expect(Number.isFinite(s.nextNudgeAt as number)).toBe(true);
      expect(s.nextNudgeAt).toBe(now);
      expect('lastNudgeAt' in s.feedback).toBe(false);
    }
  });

  it('when the counters are NaN, then they read as 0', () => {
    const s = getSchedule(weeklyTask, weeklyLog, { notYetSinceCompletion: Number.NaN, nudgesSinceCompletion: Number.NaN }, now);
    expect(s.stretchFactor).toBe(1);
    expect(s.feedback.notYetSinceCompletion).toBe(0);
    expect(s.feedback.nudgesSinceCompletion).toBe(0);
  });

  it('when optional keys are explicitly undefined, then they never appear in any output', () => {
    const fb = { notYetSinceCompletion: 0, nudgesSinceCompletion: 5, snoozedUntil: undefined, pendingNudgeAt: undefined } as FeedbackState;
    const quiet = getSchedule(weeklyTask, weeklyLog, fb, now);
    expect(quiet.status).toBe('quiet');
    expect(Object.keys(quiet.feedback).sort()).toEqual(['notYetSinceCompletion', 'nudgesSinceCompletion']);
    expect(Object.keys(applyNudgeAction(fb, 'notYet', now)).sort()).toEqual(['notYetSinceCompletion', 'nudgesSinceCompletion']);
    expect(Object.keys(settleFeedback(fb, now)).sort()).toEqual(['notYetSinceCompletion', 'nudgesSinceCompletion']);
    const waiting = getSchedule(weeklyTask, weeklyLog, { ...INITIAL_FEEDBACK, snoozedUntil: undefined }, lastWeekly + d(1));
    expect(Object.keys(waiting.feedback).sort()).toEqual(['notYetSinceCompletion', 'nudgesSinceCompletion', 'pendingNudgeAt']);
  });

  it('when createdAt is not finite, then a task with nothing else to anchor on is none, and a one-off anchors at its due date', () => {
    const broken: TaskSpec = { id: 'b', createdAt: Number.NaN, seedIntervalMs: d(7) };
    const none = getSchedule(broken, [], INITIAL_FEEDBACK, t0 + d(3));
    expect(none.status).toBe('none');
    expect(none.anchorAt).toBeNull();
    expect(none.nextNudgeAt).toBeNull();
    const anchored = getSchedule(broken, [t0], INITIAL_FEEDBACK, t0 + d(3));
    expect(anchored.anchorAt).toBe(t0);
    const oneOff = getSchedule({ id: 'o', createdAt: Number.NaN, dueAt: t0 + d(3) }, [], INITIAL_FEEDBACK, t0);
    expect(oneOff.anchorAt).toBe(t0 + d(3));
    expect(Number.isFinite(oneOff.dueScore)).toBe(true);
  });
});

describe('given estimateCadence receives sessions out of order', () => {
  it('when the sessions are reversed, then the estimate is the same as for ascending order', () => {
    const sessions = sessionsFromGaps([7, 9, 6, 8]);
    const reversed = [...sessions].reverse();
    expect(estimateCadence(reversed)).toEqual(estimateCadence(sessions));
    expect(estimateCadence(sessions).intervalMs! / DAY).toBeCloseTo(7.5, 9);
  });
});

describe('given negative persisted counters (added 3 Sept)', () => {
  it('when the counters are negative, then they read as 0 and nothing shortens the interval', () => {
    const now = lastWeekly + d(9);
    const s = getSchedule(weeklyTask, weeklyLog, { notYetSinceCompletion: -3, nudgesSinceCompletion: -2 }, now);
    expect(s.stretchFactor).toBe(1);
    expect(s.feedback.notYetSinceCompletion).toBe(0);
    expect(s.feedback.nudgesSinceCompletion).toBe(0);
    expect(s.nextNudgeAt).toBe(now);
  });
});
