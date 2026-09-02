import fc from 'fast-check';
import type { FeedbackState, TaskSpec } from '../tempo';
import { DAY, DEFAULT_TUNING, INITIAL_FEEDBACK, getSchedule } from '../tempo';

const t0 = 1_800_000_000_000;
const T = DEFAULT_TUNING;
const d = (n: number) => n * DAY;

function logFromGaps(gapsDays: readonly number[], start = t0): number[] {
  const out = [start];
  for (const g of gapsDays) out.push(out[out.length - 1] + d(g));
  return out;
}
const tight = (n: number, gapDays: number) => Array.from({ length: n }, () => gapDays);

const seedTask: TaskSpec = { id: 'seed', createdAt: t0, seedIntervalMs: d(7) };
const weeklyLog = logFromGaps(tight(7, 7)); // 8 completions, last at t0 + 49 d
const weeklyTask: TaskSpec = { id: 'weekly', createdAt: t0 - d(1) };
const irregularLog = logFromGaps([3, 10, 5, 14, 4]);
const irregularTask: TaskSpec = { id: 'irregular', createdAt: t0 - d(1) };

describe('given a brand-new task with a 7-day seed and no completions', () => {
  const at = (now: number) => getSchedule(seedTask, [], INITIAL_FEEDBACK, now);

  it('when scheduled, then it anchors at creation and is expected at +7 days', () => {
    const s = at(t0 + d(1));
    expect(s.estimate.kind).toBe('seed-only');
    expect(s.anchorAt).toBe(t0);
    expect(s.expectedDueAt).toBe(t0 + d(7));
    expect(s.effectiveIntervalMs).toBe(d(7));
    expect(s.stretchFactor).toBe(1);
  });

  it('then the nudge point is 8.225 days after creation (7 d + 0.5 x 2.45 d)', () => {
    expect(at(t0).idealNudgeAt).toBe(t0 + d(8.225));
  });

  it('then the due score ramps 0.25 at half the interval, 0.5 at the interval, 1.0 at the nudge point', () => {
    expect(at(t0 + d(3.5)).dueScore).toBeCloseTo(0.25, 12);
    expect(at(t0 + d(7)).dueScore).toBeCloseTo(0.5, 12);
    expect(at(t0 + d(8.225)).dueScore).toBeCloseTo(1, 12);
  });

  it('then shouldNudge flips from false to true exactly at the nudge point', () => {
    const before = at(t0 + d(8.225) - 1);
    const atPoint = at(t0 + d(8.225));
    expect(before.shouldNudge).toBe(false);
    expect(before.status).toBe('waiting');
    expect(before.nextNudgeAt).toBe(t0 + d(8.225));
    expect(atPoint.shouldNudge).toBe(true);
    expect(atPoint.status).toBe('nudge-now');
    expect(atPoint.nextNudgeAt).toBe(t0 + d(8.225));
  });

  it('then the returned feedback carries the scheduled nudge as pendingNudgeAt', () => {
    const s = at(t0 + d(1));
    expect(s.feedback).toEqual({ ...INITIAL_FEEDBACK, pendingNudgeAt: t0 + d(8.225) });
  });
});

describe('given the dueScore contract', () => {
  const cases: Array<{ name: string; task: TaskSpec; log: number[] }> = [
    { name: 'metronomic weekly', task: weeklyTask, log: weeklyLog },
    { name: 'seed-only', task: seedTask, log: [] },
    { name: 'irregular', task: irregularTask, log: irregularLog },
  ];

  for (const c of cases) {
    describe(`for a ${c.name} task`, () => {
      const base = getSchedule(c.task, c.log, INITIAL_FEEDBACK, t0 + d(400));
      const anchor = base.anchorAt!;
      const expected = base.expectedDueAt!;
      const ideal = base.idealNudgeAt!;
      const tol = base.effectiveToleranceMs!;
      const score = (now: number) => getSchedule(c.task, c.log, INITIAL_FEEDBACK, now).dueScore;

      it('when now is the anchor, then the score is 0', () => {
        expect(score(anchor)).toBe(0);
      });
      it('when now is before the anchor, then the score is 0', () => {
        expect(score(anchor - d(3))).toBe(0);
      });
      it('when the typical interval has elapsed, then the score is exactly 0.5', () => {
        expect(score(expected)).toBeCloseTo(0.5, 12);
      });
      it('when now is the nudge point, then the score is exactly 1', () => {
        expect(score(ideal)).toBeCloseTo(1, 12);
      });
      it('when now is a full extra tolerance past the nudge point, then the score is 2', () => {
        expect(score(ideal + 2 * T.nudgeLatenessZ * tol)).toBeCloseTo(2, 12);
      });
      it('when now sweeps forward, then the score never decreases and isDue tracks score >= 1', () => {
        let prev = -1;
        const start = anchor - d(2);
        const end = ideal + d(30);
        for (let i = 0; i <= 2000; i++) {
          const now = start + ((end - start) * i) / 2000;
          const s = getSchedule(c.task, c.log, INITIAL_FEEDBACK, now);
          expect(s.dueScore).toBeGreaterThanOrEqual(prev);
          expect(s.isDue).toBe(s.dueScore >= 1);
          prev = s.dueScore;
        }
      });
    });
  }

  it('for the irregular task, then the nudge point is 6.309 days after the anchor', () => {
    const s = getSchedule(irregularTask, irregularLog, INITIAL_FEEDBACK, t0 + d(30));
    expect((s.idealNudgeAt! - s.anchorAt!) / DAY).toBeCloseTo(6.309, 6);
  });

  it('for a chaotic task, then the nudge point is 1.5x the interval', () => {
    const log = logFromGaps([2, 30, 4, 40, 6, 50]);
    const s = getSchedule({ id: 'chaos', createdAt: t0 }, log, INITIAL_FEEDBACK, t0 + d(200));
    expect(s.estimate.relSpread).toBe(T.relSpreadCeil);
    expect((s.idealNudgeAt! - s.anchorAt!) / DAY).toBeCloseTo(1.5 * 18, 6);
  });
});

describe('given a one-off task due in 3 days', () => {
  const task: TaskSpec = { id: 'passport', createdAt: t0, dueAt: t0 + d(3) };
  const at = (now: number, fb: FeedbackState = INITIAL_FEEDBACK, log: number[] = []) => getSchedule(task, log, fb, now);

  it('when scheduled, then the estimate is one-off with confidence 1 and a confident tone', () => {
    const s = at(t0);
    expect(s.estimate.kind).toBe('one-off');
    expect(s.estimate.confidence).toBe(1);
    expect(s.estimate.tone).toBe('confident');
    expect(s.expectedDueAt).toBe(t0 + d(3));
    expect(s.idealNudgeAt).toBe(t0 + d(3));
    expect(s.stretchFactor).toBe(1);
    expect(s.anchorAt).toBe(t0);
  });

  it('then the due score ramps from 0 to 1 over the final 24 hours and keeps rising', () => {
    expect(at(t0).dueScore).toBe(0);
    expect(at(t0 + d(2)).dueScore).toBe(0);
    expect(at(t0 + d(2.5)).dueScore).toBeCloseTo(0.5, 12);
    expect(at(t0 + d(3)).dueScore).toBeCloseTo(1, 12);
    expect(at(t0 + d(4)).dueScore).toBeCloseTo(2, 12);
  });

  it('then shouldNudge is false a millisecond before the due time and true at it', () => {
    expect(at(t0 + d(3) - 1).shouldNudge).toBe(false);
    expect(at(t0 + d(3)).shouldNudge).toBe(true);
    expect(at(t0 + d(3)).nextNudgeAt).toBe(t0 + d(3));
  });

  it('when ignored, then it re-nudges at +1, +3, +6 and +10 days and then goes quiet', () => {
    const due = t0 + d(3);
    let fb: FeedbackState = at(due).feedback; // pending = due
    const expectedOffsets = [1, 3, 6, 10];
    let lastFire = due;
    for (const off of expectedOffsets) {
      const s = at(lastFire + 3_600_000, fb);
      expect(s.nextNudgeAt).toBe(due + d(off));
      expect(s.status).toBe('waiting');
      fb = s.feedback;
      lastFire = s.nextNudgeAt!;
    }
    const quiet = at(lastFire + 3_600_000, fb);
    expect(quiet.status).toBe('quiet');
    expect(quiet.nextNudgeAt).toBeNull();
    expect(quiet.isDue).toBe(true);
    expect(quiet.shouldNudge).toBe(false);
    expect(quiet.feedback.nudgesSinceCompletion).toBe(T.maxNudgesPerCycle);
  });

  it('when snoozed for a day, then the next nudge is exactly a day later', () => {
    const now = t0 + d(3) + 3_600_000;
    const fb: FeedbackState = { ...INITIAL_FEEDBACK, snoozesSinceCompletion: 1, snoozedUntil: now + d(1) };
    const s = at(now, fb);
    expect(s.nextNudgeAt).toBe(now + d(1));
    expect(s.status).toBe('snoozed');
  });

  it('when any completion exists, even with a seed and a pending snooze, then it is done and never infers', () => {
    const seeded: TaskSpec = { ...task, seedIntervalMs: d(7) };
    const fb: FeedbackState = { ...INITIAL_FEEDBACK, snoozesSinceCompletion: 2, snoozedUntil: t0 + d(9) };
    const s = getSchedule(seeded, [t0 + d(1), t0 + d(2), t0 + d(4), t0 + d(8), t0 + d(9)], fb, t0 + d(10));
    expect(s.status).toBe('done');
    expect(s.estimate.kind).toBe('one-off');
    expect(s.nextNudgeAt).toBeNull();
    expect(s.dueScore).toBe(0);
    expect(s.isDue).toBe(false);
    expect(s.shouldNudge).toBe(false);
    expect(s.feedback.pendingNudgeAt).toBeUndefined();
  });

  it('when the due date is at or before creation, then it is due immediately', () => {
    const immediate: TaskSpec = { id: 'now', createdAt: t0, dueAt: t0 };
    const s = getSchedule(immediate, [], INITIAL_FEEDBACK, t0);
    expect(s.isDue).toBe(true);
    expect(s.shouldNudge).toBe(true);
    expect(Number.isNaN(s.dueScore)).toBe(false);
  });

  it('when the due date is a day before creation, then the score is already 2 at creation', () => {
    const s = getSchedule({ id: 'late', createdAt: t0, dueAt: t0 - d(1) }, [], INITIAL_FEEDBACK, t0);
    expect(s.dueScore).toBeCloseTo(2, 12);
    expect(s.isDue).toBe(true);
    expect(s.shouldNudge).toBe(true);
  });

  it('when now sweeps across the due date, then the score never decreases (4000 points, both sides of the kink)', () => {
    let prev = -1;
    for (let i = 0; i <= 4000; i++) {
      const now = t0 + (i * d(8)) / 4000;
      const s = at(now);
      expect(s.dueScore).toBeGreaterThanOrEqual(prev);
      expect(s.isDue).toBe(s.dueScore >= 1);
      prev = s.dueScore;
    }
  });

  it('when dueAt is not finite, then the task is treated as recurring', () => {
    const odd: TaskSpec = { id: 'odd', createdAt: t0, dueAt: Number.NaN, seedIntervalMs: d(7) };
    expect(getSchedule(odd, [], INITIAL_FEEDBACK, t0).estimate.kind).toBe('seed-only');
  });
});

describe('given a task with nothing to go on', () => {
  it('when there are no completions and no seed, then nothing is scheduled', () => {
    const s = getSchedule({ id: 'blank', createdAt: t0 }, [], INITIAL_FEEDBACK, t0 + d(30));
    expect(s.estimate.intervalMs).toBeNull();
    expect(s.estimate.confidence).toBe(0);
    expect(s.status).toBe('none');
    expect(s.anchorAt).toBeNull();
    expect(s.dueScore).toBe(0);
    expect(s.isDue).toBe(false);
    expect(s.shouldNudge).toBe(false);
    expect(s.nextNudgeAt).toBeNull();
    expect(s.feedback).toEqual(INITIAL_FEEDBACK);
  });

  it('when there is one completion and no seed, then still nothing is scheduled', () => {
    const s = getSchedule({ id: 'blank', createdAt: t0 }, [t0 + d(1)], INITIAL_FEEDBACK, t0 + d(30));
    expect(s.status).toBe('none');
    expect(s.nextNudgeAt).toBeNull();
    expect(s.anchorAt).toBeNull();
  });
});

describe('given anchor semantics', () => {
  it('when there are completions, then the anchor is the end of the last session', () => {
    const log = [...weeklyLog, weeklyLog[weeklyLog.length - 1] + 2 * 3_600_000];
    const s = getSchedule(weeklyTask, log, INITIAL_FEEDBACK, t0 + d(60));
    expect(s.anchorAt).toBe(log[log.length - 1]);
  });

  it('when a completion is in the future (clock skew), then nothing throws and the task is simply not due yet', () => {
    const now = t0 + d(100);
    const s = getSchedule(seedTask, [now + d(2)], INITIAL_FEEDBACK, now);
    expect(s.dueScore).toBe(0);
    expect(s.anchorAt).toBe(now + d(2));
    expect(s.nextNudgeAt).toBe(now + d(2) + d(8.225));
    expect(s.status).toBe('waiting');
  });
});

describe('given random inputs (property tests)', () => {
  const arbLog = fc.array(fc.integer({ min: 0, max: 365 * DAY }), { maxLength: 20 }).map((xs) => xs.map((x) => t0 + x));
  const arbSeed = fc.option(fc.integer({ min: 1, max: 120 }).map((n) => n * DAY), { nil: undefined });
  const arbDue = fc.option(fc.integer({ min: -10, max: 400 }).map((n) => t0 + n * DAY), { nil: undefined });
  const arbOptTime = fc.option(fc.integer({ min: 0, max: 400 * DAY }).map((x) => t0 + x), { nil: undefined });
  const arbFeedback: fc.Arbitrary<FeedbackState> = fc
    .record({
      snoozesSinceCompletion: fc.nat({ max: 10 }),
      nudgesSinceCompletion: fc.nat({ max: 8 }),
      snoozedUntil: arbOptTime,
      lastNudgeAt: arbOptTime,
    })
    .map((r) => {
      const fb: FeedbackState = { snoozesSinceCompletion: r.snoozesSinceCompletion, nudgesSinceCompletion: r.nudgesSinceCompletion };
      if (r.snoozedUntil !== undefined) fb.snoozedUntil = r.snoozedUntil;
      if (r.lastNudgeAt !== undefined) fb.lastNudgeAt = r.lastNudgeAt;
      return fb;
    });
  const arbNow = fc.integer({ min: -30 * DAY, max: 500 * DAY }).map((x) => t0 + x);
  const makeTask = (seed?: number, dueAt?: number): TaskSpec => {
    const task: TaskSpec = { id: 'p', createdAt: t0 };
    if (seed !== undefined) task.seedIntervalMs = seed;
    if (dueAt !== undefined) task.dueAt = dueAt;
    return task;
  };

  it('then nextNudgeAt is never in the past, shouldNudge means "now", and null only when none/done/quiet', () => {
    fc.assert(
      fc.property(arbLog, arbSeed, arbDue, arbFeedback, arbNow, (log, seed, dueAt, fb, now) => {
        const s = getSchedule(makeTask(seed, dueAt), log, fb, now);
        expect(s.nextNudgeAt === null || s.nextNudgeAt >= now).toBe(true);
        expect(s.shouldNudge).toBe(s.nextNudgeAt === now);
        if (s.nextNudgeAt === null) expect(['none', 'done', 'quiet']).toContain(s.status);
        else expect(s.feedback.pendingNudgeAt).toBe(s.nextNudgeAt);
        expect(s.dueScore).toBeGreaterThanOrEqual(0);
        expect(Number.isNaN(s.dueScore)).toBe(false);
        expect(s.isDue).toBe(s.dueScore >= 1);
      }),
      { numRuns: 400 },
    );
  });

  const arbEvent = fc
    .record({ at: fc.integer({ min: 0, max: 365 * DAY }), credit: fc.option(fc.integer({ min: -3 * DAY, max: 3 * DAY }), { nil: undefined }) })
    .map(({ at, credit }) => (credit === undefined ? { at: t0 + at } : { at: t0 + at, creditAt: t0 + at + credit }));
  const arbRichLog = fc.array(arbEvent, { maxLength: 25 });
  const arbSkips = fc.array(fc.integer({ min: 0, max: 400 * DAY }).map((x) => t0 + x), { maxLength: 3 });
  const arbRichFeedback: fc.Arbitrary<FeedbackState> = fc
    .record({
      snoozesSinceCompletion: fc.nat({ max: 10 }),
      nudgesSinceCompletion: fc.nat({ max: 8 }),
      snoozedUntil: arbOptTime,
      lastNudgeAt: arbOptTime,
      pendingNudgeAt: arbOptTime,
    })
    .map((r) => {
      const fb: FeedbackState = { snoozesSinceCompletion: r.snoozesSinceCompletion, nudgesSinceCompletion: r.nudgesSinceCompletion };
      if (r.snoozedUntil !== undefined) fb.snoozedUntil = r.snoozedUntil;
      if (r.lastNudgeAt !== undefined) fb.lastNudgeAt = r.lastNudgeAt;
      if (r.pendingNudgeAt !== undefined) fb.pendingNudgeAt = r.pendingNudgeAt;
      return fb;
    });
  const arbTuning = fc
    .record({
      maxGaps: fc.integer({ min: 2, max: 20 }),
      pseudoGaps: fc.integer({ min: 0, max: 5 }),
      nudgeLatenessZ: fc.double({ min: 0, max: 2, noNaN: true }),
      minRenudgeMs: fc.integer({ min: 3_600_000, max: 3 * DAY }),
      maxNudgesPerCycle: fc.integer({ min: 1, max: 8 }),
      stretchPerSnooze: fc.double({ min: 0, max: 0.5, noNaN: true }),
      relSpreadFloor: fc.double({ min: 0.01, max: 0.5, noNaN: true }),
    })
    .map((p) => ({ ...T, ...p, relSpreadCeil: Math.max(T.relSpreadCeil, p.relSpreadFloor) }));

  const walk = (value: unknown, where: string, problems: string[]): void => {
    if (value === undefined) problems.push(`${where} is undefined`);
    else if (typeof value === 'number' && !Number.isFinite(value)) problems.push(`${where} is ${value}`);
    else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${where}[${i}]`, problems));
    else if (value !== null && typeof value === 'object') {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) walk(v, `${where}.${k}`, problems);
    }
  };

  it('then with credits, skips, pending nudges and tuning variations the invariants still hold and every output is JSON-safe', () => {
    fc.assert(
      fc.property(arbRichLog, arbSeed, arbDue, arbRichFeedback, arbSkips, arbTuning, arbNow, (log, seed, dueAt, fb, skips, tuning, now) => {
        const s = getSchedule(makeTask(seed, dueAt), log, fb, now, tuning, skips);
        expect(s.nextNudgeAt === null || s.nextNudgeAt >= now).toBe(true);
        expect(s.shouldNudge).toBe(s.nextNudgeAt === now);
        if (s.nextNudgeAt === null) expect(['none', 'done', 'quiet']).toContain(s.status);
        else expect(s.feedback.pendingNudgeAt).toBe(s.nextNudgeAt);
        expect(s.isDue).toBe(s.dueScore >= 1);
        const problems: string[] = [];
        walk(s, 'schedule', problems);
        expect(problems).toEqual([]);
        expect(JSON.parse(JSON.stringify(s))).toEqual(s);
      }),
      { numRuns: 400 },
    );
  });

  it('then for feedback with no pending nudge, shouldNudge never flips back and dueScore never falls as now advances', () => {
    fc.assert(
      fc.property(arbRichLog, arbSeed, arbDue, arbRichFeedback, arbSkips, arbTuning, arbNow, (log, seed, dueAt, fb0, skips, tuning, start) => {
        const { pendingNudgeAt: _p, ...fb } = fb0;
        const task = makeTask(seed, dueAt);
        let seen = false;
        let prev = -1;
        for (let i = 0; i < 15; i++) {
          const s = getSchedule(task, log, fb, start + i * d(2), tuning, skips);
          if (seen) expect(s.shouldNudge).toBe(true);
          seen = seen || s.shouldNudge;
          expect(s.dueScore).toBeGreaterThanOrEqual(prev - 1e-9);
          prev = s.dueScore;
        }
      }),
      { numRuns: 200 },
    );
  });

  it('then dueScore is non-decreasing in now for fixed inputs, and the function is deterministic', () => {
    fc.assert(
      fc.property(arbLog, arbSeed, arbDue, arbFeedback, arbNow, (log, seed, dueAt, fb, start) => {
        const task = makeTask(seed, dueAt);
        let prev = -1;
        for (let i = 0; i < 12; i++) {
          const now = start + i * d(3);
          const a = getSchedule(task, log, fb, now);
          const b = getSchedule(task, log, fb, now);
          expect(b).toEqual(a);
          expect(a.dueScore).toBeGreaterThanOrEqual(prev - 1e-9);
          prev = a.dueScore;
        }
      }),
      { numRuns: 200 },
    );
  });
});
