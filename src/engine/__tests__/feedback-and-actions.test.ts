import type { FeedbackState, NudgeAction, TaskSpec } from '../tempo';
import { DAY, DEFAULT_TUNING, INITIAL_FEEDBACK, applyNudgeAction, getSchedule, settleFeedback } from '../tempo';

const t0 = 1_800_000_000_000;
const T = DEFAULT_TUNING;
const d = (n: number) => n * DAY;
const h = (n: number) => n * 3_600_000;

function logFromGaps(gapsDays: readonly number[], start = t0): number[] {
  const out = [start];
  for (const g of gapsDays) out.push(out[out.length - 1] + d(g));
  return out;
}
const tight = (n: number, gapDays: number) => Array.from({ length: n }, () => gapDays);

const weeklyLog = logFromGaps(tight(7, 7));
const lastWeekly = weeklyLog[weeklyLog.length - 1];
const weeklyTask: TaskSpec = { id: 'weekly', createdAt: t0 - d(1) };
const weeklyIdeal = lastWeekly + d(7.35);
const irregularLog = logFromGaps([3, 10, 5, 14, 4]);
const irregularTask: TaskSpec = { id: 'irregular', createdAt: t0 - d(1) };

const notYetN = (n: number, now: number): FeedbackState => {
  let fb: FeedbackState = INITIAL_FEEDBACK;
  for (let i = 0; i < n; i++) fb = applyNudgeAction(fb, 'notYet', now);
  return fb;
};

describe('given a weekly task the user keeps saying "not yet" to', () => {
  const now = lastWeekly + d(9);

  it('when the user says not yet three times, then the effective interval stretches by 45%', () => {
    const s = getSchedule(weeklyTask, weeklyLog, notYetN(3, now), now);
    expect(s.stretchFactor).toBeCloseTo(1 + 3 * T.stretchPerNotYet, 12);
    expect(s.stretchFactor).toBeCloseTo(1.45, 12);
    expect(s.effectiveIntervalMs! / DAY).toBeCloseTo(1.45 * 7, 9);
    expect(s.expectedDueAt).toBeCloseTo(lastWeekly + 1.45 * d(7), 3);
    expect(s.effectiveToleranceMs).toBeCloseTo(T.relSpreadFloor * 1.45 * d(7), 3);
  });

  it('when the user says not yet twenty times, then the stretch caps at exactly 2.0', () => {
    const s = getSchedule(weeklyTask, weeklyLog, notYetN(20, now), now);
    expect(s.stretchFactor).toBe(T.maxStretchFactor);
    expect(s.effectiveIntervalMs).toBe(2 * d(7));
  });

  it('when the task is a one-off, then not-yets never stretch anything', () => {
    const task: TaskSpec = { id: 'one', createdAt: t0, dueAt: t0 + d(3) };
    const s = getSchedule(task, [], notYetN(5, t0 + d(4)), t0 + d(4));
    expect(s.stretchFactor).toBe(1);
    expect(s.expectedDueAt).toBe(t0 + d(3));
  });
});

describe('given an overdue weekly task that the user snoozes', () => {
  const now = lastWeekly + d(9);

  it('when snoozed for 3 days, then the feedback records the snooze, counts no not-yet, and drops any pending nudge', () => {
    const fb = applyNudgeAction({ ...INITIAL_FEEDBACK, pendingNudgeAt: now + d(2) }, 'snooze', now, d(3));
    expect(fb).toStrictEqual({ notYetSinceCompletion: 0, nudgesSinceCompletion: 0, snoozedUntil: now + d(3) });
  });

  it('when the snooze arrives after a nudge already fired, then that nudge is settled first', () => {
    const fb = applyNudgeAction({ ...INITIAL_FEEDBACK, pendingNudgeAt: now - d(1) }, 'snooze', now, d(1));
    expect(fb).toStrictEqual({ notYetSinceCompletion: 0, nudgesSinceCompletion: 1, lastNudgeAt: now - d(1), snoozedUntil: now + d(1) });
  });

  it('then the schedule waits for exactly the snooze and carries it as the pending nudge', () => {
    const fb = applyNudgeAction(INITIAL_FEEDBACK, 'snooze', now, d(3));
    const s = getSchedule(weeklyTask, weeklyLog, fb, now);
    expect(s.nextNudgeAt).toBe(now + d(3));
    expect(s.status).toBe('snoozed');
    expect(s.shouldNudge).toBe(false);
    expect(s.feedback).toEqual({ ...fb, pendingNudgeAt: now + d(3) });
  });

  it('when snoozed while the nudge point is still further away, then the snooze still wins and the estimate is untouched', () => {
    const early = lastWeekly + d(1);
    const fb = applyNudgeAction(INITIAL_FEEDBACK, 'snooze', early, d(3));
    const s = getSchedule(weeklyTask, weeklyLog, fb, early);
    // a snooze is "yes, but not now": no stretch, the nudge point stays at 7.35 d, and the snooze alone decides the next nudge
    expect(s.stretchFactor).toBe(1);
    expect(s.idealNudgeAt).toBe(weeklyIdeal);
    expect(s.idealNudgeAt).toBeGreaterThan(early + d(3));
    expect(s.nextNudgeAt).toBe(early + d(3));
    expect(s.status).toBe('snoozed');
  });

  it('when the user says not yet instead, then the estimate stretches by 15% and the next nudge backs off from the fired one', () => {
    const fired = weeklyIdeal;
    const fb = applyNudgeAction({ ...INITIAL_FEEDBACK, pendingNudgeAt: fired }, 'notYet', fired);
    expect(fb).toStrictEqual({ notYetSinceCompletion: 1, nudgesSinceCompletion: 1, lastNudgeAt: fired });
    const s = getSchedule(weeklyTask, weeklyLog, fb, fired + h(1));
    expect(s.stretchFactor).toBeCloseTo(1 + T.stretchPerNotYet, 12);
    expect(s.expectedDueAt).toBeCloseTo(lastWeekly + 1.15 * d(7), 3);
    expect(s.nextNudgeAt).toBe(Math.max(s.idealNudgeAt!, fired + T.minRenudgeMs));
    expect(s.status).toBe('waiting');
  });

  it('when the snooze duration is missing, zero, negative or NaN, then it throws a RangeError', () => {
    expect(() => applyNudgeAction(INITIAL_FEEDBACK, 'snooze', now)).toThrow(RangeError);
    expect(() => applyNudgeAction(INITIAL_FEEDBACK, 'snooze', now, 0)).toThrow(RangeError);
    expect(() => applyNudgeAction(INITIAL_FEEDBACK, 'snooze', now, -d(1))).toThrow(RangeError);
    expect(() => applyNudgeAction(INITIAL_FEEDBACK, 'snooze', now, Number.NaN)).toThrow(RangeError);
    expect(() => applyNudgeAction(INITIAL_FEEDBACK, 'snooze', now, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('when an unknown action is applied, then it throws a RangeError', () => {
    expect(() => applyNudgeAction(INITIAL_FEEDBACK, 'later' as NudgeAction, now)).toThrow(RangeError);
  });
});

describe('given a scheduled nudge waiting to be delivered', () => {
  const fireAt = t0 + d(10);
  const pending: FeedbackState = { ...INITIAL_FEEDBACK, pendingNudgeAt: fireAt };

  it('when the time has not come, then settlement changes nothing', () => {
    expect(settleFeedback(pending, fireAt - 1)).toEqual(pending);
  });

  it('when the time has passed, then it counts as delivered exactly once', () => {
    const once = settleFeedback(pending, fireAt);
    expect(once).toStrictEqual({ notYetSinceCompletion: 0, nudgesSinceCompletion: 1, lastNudgeAt: fireAt });
    expect(settleFeedback(once, fireAt)).toEqual(once);
    expect(settleFeedback(once, fireAt + d(5))).toEqual(once);
  });

  it('when a snooze ended at or before the delivery, then the snooze promise is considered kept', () => {
    const kept = settleFeedback({ ...pending, notYetSinceCompletion: 1, snoozedUntil: fireAt }, fireAt);
    expect(kept.snoozedUntil).toBeUndefined();
    expect(kept.nudgesSinceCompletion).toBe(1);
  });

  it('when a snooze ends after the delivery, then the snooze is kept', () => {
    const later = settleFeedback({ ...pending, notYetSinceCompletion: 1, snoozedUntil: fireAt + d(1) }, fireAt);
    expect(later.snoozedUntil).toBe(fireAt + d(1));
  });

  it('when the pending time is not finite, then it is dropped as absent and nothing is counted', () => {
    expect(settleFeedback({ ...INITIAL_FEEDBACK, pendingNudgeAt: Number.NaN }, fireAt)).toStrictEqual({
      notYetSinceCompletion: 0,
      nudgesSinceCompletion: 0,
    });
  });

  it('when a snooze ends after the delivery and settlement happens much later, then the snooze is still kept', () => {
    // guards against comparing snoozedUntil to `now` instead of to the delivery instant
    const later = settleFeedback({ ...pending, notYetSinceCompletion: 1, snoozedUntil: fireAt + d(1) }, fireAt + d(2));
    expect(later).toStrictEqual({ notYetSinceCompletion: 1, nudgesSinceCompletion: 1, lastNudgeAt: fireAt, snoozedUntil: fireAt + d(1) });
  });

  it('then a settled feedback survives a JSON round-trip unchanged', () => {
    const once = settleFeedback(pending, fireAt);
    expect(JSON.parse(JSON.stringify(once))).toEqual(once);
  });
});

describe('given a passive user who never responds to a metronomic weekly task', () => {
  it('when the app is opened after each nudge, then repeats back off by 1, 2, 3, 4 days and then go quiet', () => {
    let fb: FeedbackState = { ...INITIAL_FEEDBACK, pendingNudgeAt: weeklyIdeal };
    const expected = [weeklyIdeal + d(1), weeklyIdeal + d(3), weeklyIdeal + d(6), weeklyIdeal + d(10)];
    let lastFire = weeklyIdeal;
    for (const [i, next] of expected.entries()) {
      const s = getSchedule(weeklyTask, weeklyLog, fb, lastFire + h(1));
      expect(s.feedback.nudgesSinceCompletion).toBe(i + 1);
      expect(s.feedback.lastNudgeAt).toBe(lastFire);
      expect(s.nextNudgeAt).toBe(next);
      expect(s.status).toBe('waiting');
      expect(s.feedback.pendingNudgeAt).toBe(next);
      fb = s.feedback;
      lastFire = next;
    }
    const quiet = getSchedule(weeklyTask, weeklyLog, fb, lastFire + h(1));
    expect(quiet.feedback.nudgesSinceCompletion).toBe(T.maxNudgesPerCycle);
    expect(quiet.nextNudgeAt).toBeNull();
    expect(quiet.status).toBe('quiet');
    expect(quiet.isDue).toBe(true);
    expect(quiet.shouldNudge).toBe(false);
    expect(quiet.feedback.pendingNudgeAt).toBeUndefined();
  });

  it('when the task is irregular, then the same ladder runs in units of its own tolerance (2.618 days)', () => {
    const first = getSchedule(irregularTask, irregularLog, INITIAL_FEEDBACK, t0 + d(20));
    const ideal = first.idealNudgeAt!;
    const spacing = Math.max(T.minRenudgeMs, first.effectiveToleranceMs!);
    expect(spacing / DAY).toBeCloseTo(2.618, 6);
    let fb: FeedbackState = { ...INITIAL_FEEDBACK, pendingNudgeAt: ideal };
    let lastFire = ideal;
    for (const mult of [1, 3, 6, 10]) {
      const s = getSchedule(irregularTask, irregularLog, fb, lastFire + h(1));
      expect(s.nextNudgeAt).toBeCloseTo(ideal + mult * spacing, 3);
      fb = s.feedback;
      lastFire = s.nextNudgeAt!;
    }
    expect(getSchedule(irregularTask, irregularLog, fb, lastFire + h(1)).status).toBe('quiet');
  });

  it('when the metronomic task is scheduled, then spacing is the 1-day minimum because its tolerance is smaller', () => {
    const s = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, lastWeekly + d(1));
    expect(Math.max(T.minRenudgeMs, s.effectiveToleranceMs!)).toBe(T.minRenudgeMs);
  });
});

describe('given a task that has gone quiet', () => {
  const quietFb: FeedbackState = {
    notYetSinceCompletion: 0,
    nudgesSinceCompletion: T.maxNudgesPerCycle,
    lastNudgeAt: weeklyIdeal + d(10),
  };
  const now = weeklyIdeal + d(12);

  it('when scheduled, then nothing is pending', () => {
    const s = getSchedule(weeklyTask, weeklyLog, quietFb, now);
    expect(s.status).toBe('quiet');
    expect(s.nextNudgeAt).toBeNull();
  });

  it('when the user snoozes for 2 days, then the promise is honored, and after delivery the task is quiet again', () => {
    const snoozed = applyNudgeAction(quietFb, 'snooze', now, d(2));
    const s = getSchedule(weeklyTask, weeklyLog, snoozed, now);
    expect(s.nextNudgeAt).toBe(now + d(2));
    expect(s.status).toBe('snoozed');

    const after = getSchedule(weeklyTask, weeklyLog, s.feedback, now + d(2) + h(1));
    expect(after.feedback.nudgesSinceCompletion).toBe(T.maxNudgesPerCycle + 1);
    expect(after.feedback.snoozedUntil).toBeUndefined();
    expect(after.status).toBe('quiet');
    expect(after.nextNudgeAt).toBeNull();

    const again = applyNudgeAction(after.feedback, 'snooze', now + d(3), d(1));
    expect(getSchedule(weeklyTask, weeklyLog, again, now + d(3)).nextNudgeAt).toBe(now + d(4));
  });

  it('when the user says not yet, then it stays quiet but the stretch still grows', () => {
    const notYet = applyNudgeAction(quietFb, 'notYet', now);
    const s = getSchedule(weeklyTask, weeklyLog, notYet, now);
    expect(s.status).toBe('quiet');
    expect(s.nextNudgeAt).toBeNull();
    expect(s.stretchFactor).toBeCloseTo(1.15, 12);
  });
});

describe('given a snooze whose time has already passed with nothing pending', () => {
  it('when scheduled, then it nudges now, and the next call clears the snooze', () => {
    const now = lastWeekly + d(9);
    const fb: FeedbackState = { notYetSinceCompletion: 1, nudgesSinceCompletion: 0, snoozedUntil: now - d(1) };
    const s = getSchedule(weeklyTask, weeklyLog, fb, now);
    expect(s.nextNudgeAt).toBe(now);
    expect(s.shouldNudge).toBe(true);
    expect(s.status).toBe('nudge-now');
    expect(s.feedback.pendingNudgeAt).toBe(now);

    const next = getSchedule(weeklyTask, weeklyLog, s.feedback, now);
    expect(next.feedback.snoozedUntil).toBeUndefined();
    expect(next.feedback.nudgesSinceCompletion).toBe(1);
    expect(next.feedback.lastNudgeAt).toBe(now);
    expect(next.nextNudgeAt).toBe(now + T.minRenudgeMs);
    expect(next.status).toBe('waiting');
  });
});

describe('given a cycle full of not-yets, a snooze and delivered nudges', () => {
  const messy: FeedbackState = {
    notYetSinceCompletion: 3,
    nudgesSinceCompletion: 2,
    lastNudgeAt: lastWeekly + d(9),
    snoozedUntil: lastWeekly + d(12),
    pendingNudgeAt: lastWeekly + d(12),
  };
  const now = lastWeekly + d(11);

  it('when the user taps Done, then feedback resets to the initial state', () => {
    expect(applyNudgeAction(messy, 'done', now)).toStrictEqual({ notYetSinceCompletion: 0, nudgesSinceCompletion: 0 });
  });

  it('when the user skips, then feedback also resets to the initial state', () => {
    expect(applyNudgeAction(messy, 'skip', now)).toStrictEqual({ notYetSinceCompletion: 0, nudgesSinceCompletion: 0 });
  });

  it('when a completion is appended after Done, then the stretch is gone and the new gap is counted', () => {
    const before = getSchedule(weeklyTask, weeklyLog, messy, now);
    expect(before.stretchFactor).toBeCloseTo(1.45, 12);
    const fb = applyNudgeAction(messy, 'done', now);
    const log = [...weeklyLog, now];
    const after = getSchedule(weeklyTask, log, fb, now + h(1));
    expect(after.stretchFactor).toBe(1);
    expect(after.estimate.gapCount).toBe(before.estimate.gapCount + 1);
    expect(after.anchorAt).toBe(now);
  });

  it('when any action is applied, then a pending nudge in the future is dropped and one in the past is settled first', () => {
    const future: FeedbackState = { ...INITIAL_FEEDBACK, pendingNudgeAt: now + d(1) };
    expect(applyNudgeAction(future, 'notYet', now)).toStrictEqual({ notYetSinceCompletion: 1, nudgesSinceCompletion: 0 });
    const past: FeedbackState = { ...INITIAL_FEEDBACK, pendingNudgeAt: now - d(1) };
    expect(applyNudgeAction(past, 'notYet', now)).toStrictEqual({
      notYetSinceCompletion: 1,
      nudgesSinceCompletion: 1,
      lastNudgeAt: now - d(1),
    });
  });
});

describe('given the stretch is in force', () => {
  const now = lastWeekly + d(9);

  it('when a weekly task has three not-yets, then the nudge point and the re-nudge spacing both use the stretched tolerance', () => {
    const fb = notYetN(3, now);
    const s = getSchedule(weeklyTask, weeklyLog, fb, now);
    // interval 7 x 1.45 = 10.15 d; tolerance 0.1 x 10.15 = 1.015 d; nudge at 10.15 + 0.5 x 1.015 = 10.6575 d
    expect((s.idealNudgeAt! - s.anchorAt!) / DAY).toBeCloseTo(10.6575, 6);
    const ideal = s.idealNudgeAt!;
    const after = getSchedule(weeklyTask, weeklyLog, { ...fb, pendingNudgeAt: ideal }, ideal + h(1));
    expect((after.nextNudgeAt! - ideal) / DAY).toBeCloseTo(1.015, 6); // spacing = max(1 d, 1.015 d)
  });

  it('when the irregular task has three not-yets, then the tolerance scales with it (3.7961 d) and so does the spacing', () => {
    const fb = notYetN(3, t0 + d(30));
    const s = getSchedule(irregularTask, irregularLog, fb, t0 + d(30));
    expect(s.effectiveToleranceMs! / DAY).toBeCloseTo(2.618 * 1.45, 5);
    expect((s.idealNudgeAt! - s.anchorAt!) / DAY).toBeCloseTo(5 * 1.45 + 0.5 * 2.618 * 1.45, 5);
    const ideal = s.idealNudgeAt!;
    const after = getSchedule(irregularTask, irregularLog, { ...fb, pendingNudgeAt: ideal }, ideal + h(1));
    expect((after.nextNudgeAt! - ideal) / DAY).toBeCloseTo(2.618 * 1.45, 5);
  });
});

describe('given feedback on branches that schedule nothing', () => {
  it('when a task has nothing to go on, then its feedback passes through settled and untouched', () => {
    const fb: FeedbackState = { notYetSinceCompletion: 2, nudgesSinceCompletion: 3, lastNudgeAt: t0 };
    const s = getSchedule({ id: 'n', createdAt: t0 }, [], fb, t0 + d(1));
    expect(s.status).toBe('none');
    expect(s.feedback).toStrictEqual(fb);
  });

  it('when a one-off is done, then a nudge that fired before the completion is still settled and the anchor is the completion', () => {
    const task: TaskSpec = { id: 'o', createdAt: t0, dueAt: t0 + d(3) };
    const fb: FeedbackState = { notYetSinceCompletion: 2, nudgesSinceCompletion: 3, lastNudgeAt: t0, pendingNudgeAt: t0 + d(3) };
    const s = getSchedule(task, [t0 + d(4)], fb, t0 + d(5));
    expect(s.status).toBe('done');
    expect(s.anchorAt).toBe(t0 + d(4));
    expect(s.feedback).toStrictEqual({ notYetSinceCompletion: 2, nudgesSinceCompletion: 4, lastNudgeAt: t0 + d(3) });
  });
});

describe('given the shouldNudge / nextNudgeAt invariant in explicit states', () => {
  const states: [string, FeedbackState, number][] = [
    ['fresh, before the nudge point', INITIAL_FEEDBACK, lastWeekly + d(2)],
    ['fresh, past the nudge point', INITIAL_FEEDBACK, lastWeekly + d(9)],
    ['one nudge delivered an hour ago', { ...INITIAL_FEEDBACK, pendingNudgeAt: lastWeekly + d(9) }, lastWeekly + d(9) + h(1)],
    ['snoozed into the future', { notYetSinceCompletion: 1, nudgesSinceCompletion: 1, snoozedUntil: lastWeekly + d(12) }, lastWeekly + d(9)],
    ['quiet', { notYetSinceCompletion: 0, nudgesSinceCompletion: 5, lastNudgeAt: lastWeekly + d(20) }, lastWeekly + d(21)],
  ];

  for (const [name, fb, now] of states) {
    it(`when ${name}, then shouldNudge equals (nextNudgeAt === now) and feedback carries the pending nudge`, () => {
      const s = getSchedule(weeklyTask, weeklyLog, fb, now);
      expect(s.nextNudgeAt === null || s.nextNudgeAt >= now).toBe(true);
      expect(s.shouldNudge).toBe(s.nextNudgeAt === now);
      if (s.nextNudgeAt === null) expect(s.feedback.pendingNudgeAt).toBeUndefined();
      else expect(s.feedback.pendingNudgeAt).toBe(s.nextNudgeAt);
    });
  }

  it('when the feedback has no pending nudge, then shouldNudge never flips back to false as time advances', () => {
    let seen = false;
    for (let i = 0; i <= 500; i++) {
      const now = lastWeekly + d(5) + i * h(2);
      const s = getSchedule(weeklyTask, weeklyLog, INITIAL_FEEDBACK, now);
      if (seen) expect(s.shouldNudge).toBe(true);
      seen = seen || s.shouldNudge;
    }
    expect(seen).toBe(true);
  });
});

describe('given a pending snooze when the user says "not yet" (added 3 Sept)', () => {
  it('when notYet is applied, then the counter grows and the snooze promise is kept', () => {
    const now = lastWeekly + d(9);
    const fb = applyNudgeAction({ notYetSinceCompletion: 0, nudgesSinceCompletion: 0, snoozedUntil: now + d(3) }, 'notYet', now);
    expect(fb).toStrictEqual({ notYetSinceCompletion: 1, nudgesSinceCompletion: 0, snoozedUntil: now + d(3) });
    const s = getSchedule(weeklyTask, weeklyLog, fb, now);
    expect(s.status).toBe('snoozed');
    expect(s.nextNudgeAt).toBe(now + d(3));
    expect(s.stretchFactor).toBeCloseTo(1 + T.stretchPerNotYet, 12);
  });
});
