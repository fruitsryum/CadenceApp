/**
 * Integration-style simulations: drive the public API through many cycles the
 * way the app would (schedule → deliver → act → complete), and assert the
 * learning properties the spec promises.
 */
import type { CompletionEvent, FeedbackState, Schedule, TaskSpec } from '../tempo';
import {
  DAY,
  DEFAULT_TUNING,
  INITIAL_FEEDBACK,
  appendCompletion,
  applyNudgeAction,
  completionFromNudge,
  getSchedule,
} from '../tempo';

const t0 = 1_800_000_000_000;
const T = DEFAULT_TUNING;
const d = (n: number) => n * DAY;
const h = (n: number) => n * 3_600_000;

function logFromGaps(gapsDays: readonly number[], start = t0): CompletionEvent[] {
  const out = [start];
  for (const g of gapsDays) out.push(out[out.length - 1] + d(g));
  return out.map((at) => ({ at }));
}
const tight = (n: number, gapDays: number) => Array.from({ length: n }, () => gapDays);

/** A tiny model of the app: the task, its log, the persisted feedback, and any skips. */
class World {
  fb: FeedbackState = INITIAL_FEEDBACK;
  skips: number[] = [];
  constructor(
    public task: TaskSpec,
    public log: CompletionEvent[],
  ) {}

  /** What the app does on open: compute, persist the feedback (with pendingNudgeAt). */
  open(now: number): Schedule {
    const s = getSchedule(this.task, this.log, this.fb, now, T, this.skips);
    this.fb = s.feedback;
    return s;
  }
  peek(now: number): Schedule {
    return getSchedule(this.task, this.log, this.fb, now, T, this.skips);
  }
  lastAt(): number {
    return this.log[this.log.length - 1].at;
  }
  /** Done from the notification: credited at the expected-due instant. */
  doneFromNudge(at: number): CompletionEvent {
    const ev = completionFromNudge(this.task, this.log, this.fb, at, T, this.skips);
    this.log = appendCompletion(this.log, ev);
    this.fb = applyNudgeAction(this.fb, 'done', at);
    return ev;
  }
  /** Done from the list, or backdated: a plain { at }. */
  doneFromList(at: number): void {
    this.log = appendCompletion(this.log, { at });
    this.fb = applyNudgeAction(this.fb, 'done', at);
  }
  snooze(at: number, forMs: number): void {
    this.fb = applyNudgeAction(this.fb, 'snooze', at, forMs);
  }
  notYet(at: number): void {
    this.fb = applyNudgeAction(this.fb, 'notYet', at);
  }
  skip(at: number): void {
    this.skips = [...this.skips, at];
    this.fb = applyNudgeAction(this.fb, 'skip', at);
  }
  intervalDays(now: number): number {
    return this.peek(now).estimate.intervalMs! / DAY;
  }
}

describe('given a compliant user who does laundry only when nudged (26 h after each nudge)', () => {
  const run = (credit: boolean) => {
    const w = new World({ id: 'laundry', createdAt: t0 - d(1) }, logFromGaps(tight(12, 7)));
    const intervals: number[] = [];
    let now = w.lastAt() + h(1);
    for (let cycle = 0; cycle < 24; cycle++) {
      const s = w.open(now); // schedules the nudge at the ideal point
      const at = s.nextNudgeAt! + h(26); // the phone showed it; the user taps 26 h later
      if (credit) {
        const expectedDue = w.peek(at).expectedDueAt!;
        const ev = w.doneFromNudge(at);
        expect(ev.creditAt).toBe(expectedDue);
      } else {
        w.doneFromList(at);
      }
      now = at + h(1);
      intervals.push(w.intervalDays(now));
    }
    return intervals;
  };

  it('when completions are credited at the expected-due instant, then the estimate stays at exactly 7 days for 24 cycles', () => {
    for (const iv of run(true)) expect(iv).toBeCloseTo(7, 9);
  });

  it('when completions are recorded at the tap instead (control), then the estimate drifts upward', () => {
    const intervals = run(false);
    expect(intervals[6]).toBeCloseTo(7.35 + 26 / 24, 3); // 8.4333 d after 7 cycles
    expect(intervals[23]).toBeGreaterThan(9.5);
  });
});

describe('given a user who says "not yet" to every first nudge, then completes from the re-nudge', () => {
  it('when 7 cycles pass, then the estimate has learned the stretched gap of 5.75 days; after 14, 6.6125 days; then it holds', () => {
    const w = new World({ id: 'plants', createdAt: t0 - d(1) }, logFromGaps(tight(12, 5)));
    let now = w.lastAt() + h(1);
    const cycle = (notYetFirst: boolean) => {
      const s = w.open(now);
      const ideal = s.nextNudgeAt!;
      if (notYetFirst) {
        w.notYet(ideal); // the nudge fired; the user says "not yet" (the fired nudge is settled: N = 1)
        const re = w.open(ideal + h(1));
        // the re-nudge is the later of the stretched nudge point and the back-off floor (fired + one spacing)
        const spacing = Math.max(T.minRenudgeMs, re.effectiveToleranceMs!);
        expect(re.stretchFactor).toBeCloseTo(1 + T.stretchPerNotYet, 12);
        expect(re.nextNudgeAt).toBe(Math.max(re.idealNudgeAt!, ideal + spacing));
        const at = re.nextNudgeAt!;
        const expectedDue = w.peek(at).expectedDueAt!;
        const ev = w.doneFromNudge(at);
        expect(ev.creditAt).toBe(expectedDue);
        now = at + h(1);
      } else {
        const at = ideal;
        w.doneFromNudge(at);
        now = at + h(1);
      }
    };

    for (let i = 0; i < 7; i++) cycle(true);
    expect(w.intervalDays(now)).toBeCloseTo(5.75, 9);
    for (let i = 0; i < 7; i++) cycle(true);
    expect(w.intervalDays(now)).toBeCloseTo(6.6125, 9);
    for (let i = 0; i < 5; i++) cycle(false);
    expect(w.intervalDays(now)).toBeCloseTo(6.6125, 9);
  });
});

describe('given a user who snoozes every first nudge by a day, then completes from the snoozed nudge', () => {
  it('when 24 cycles pass, then the estimate stays at exactly 7 days: a snooze is "yes, but not now" and teaches nothing (spec test 33)', () => {
    const w = new World({ id: 'laundry', createdAt: t0 - d(1) }, logFromGaps(tight(12, 7)));
    let now = w.lastAt() + h(1);
    for (let cycle = 0; cycle < 24; cycle++) {
      const anchor = w.lastAt();
      const s = w.open(now);
      const ideal = s.nextNudgeAt!;
      w.snooze(ideal, d(1)); // the nudge fired; "yes, but not now"
      const re = w.open(ideal + h(1));
      expect(re.stretchFactor).toBe(1);
      expect(re.nextNudgeAt).toBe(ideal + d(1));
      const at = re.nextNudgeAt!;
      const ev = w.doneFromNudge(at);
      expect(ev.creditAt).toBe(anchor + d(7));
      now = at + h(1);
      expect(w.intervalDays(now)).toBeCloseTo(7, 9);
    }
  });
});

describe('given a user who starts doing a 10-day task every 7 days on their own', () => {
  it('when 7 early completions arrive from the list, then the estimate has sped up to 7 days', () => {
    const w = new World({ id: 'vacuum', createdAt: t0 - d(1) }, logFromGaps(tight(12, 10)));
    for (let i = 0; i < 7; i++) {
      const anchor = w.lastAt();
      w.doneFromList(anchor + d(7));
    }
    expect(w.intervalDays(w.lastAt() + h(1))).toBeCloseTo(7, 9);
  });
});

describe('given a weekly task nudged today that the user actually did two days ago', () => {
  it('when the backdated completion is logged, then the anchor moves back, nothing re-nudges now, and the true gap is recorded', () => {
    const w = new World({ id: 'sheets', createdAt: t0 - d(1) }, logFromGaps(tight(7, 7)));
    const prevEnd = w.lastAt();
    const s = w.open(prevEnd + h(1));
    const now = s.nextNudgeAt!; // = prevEnd + 7.35 d
    w.doneFromList(now - d(2));
    const after = w.open(now);
    expect(after.anchorAt).toBe(now - d(2));
    expect(after.expectedDueAt).toBe(now + d(5));
    expect(after.shouldNudge).toBe(false);
    expect(after.nextNudgeAt).toBe(now - d(2) + d(7.35));
    expect(after.estimate.gapCount).toBe(8);
    // the newest gap is the true one: (now - 2 d) - prevEnd = 5.35 d
    expect(((now - d(2) - prevEnd) / DAY).toFixed(4)).toBe('5.3500');
  });
});

describe('given completionFromNudge', () => {
  const task: TaskSpec = { id: 'x', createdAt: t0 - d(1) };
  const log = logFromGaps(tight(7, 7));
  const last = log[log.length - 1].at;

  it('when the task is recurring, then the event is credited at the expected-due instant, stretch included', () => {
    const plain = completionFromNudge(task, log, INITIAL_FEEDBACK, last + d(8));
    expect(plain).toEqual({ at: last + d(8), creditAt: last + d(7) });
    let fb: FeedbackState = INITIAL_FEEDBACK;
    fb = applyNudgeAction(fb, 'notYet', last + d(8));
    fb = applyNudgeAction(fb, 'notYet', last + d(9));
    const stretched = completionFromNudge(task, log, fb, last + d(10));
    expect(stretched.creditAt! / DAY).toBeCloseTo((last + 1.3 * d(7)) / DAY, 9);
  });

  it('when the task runs on a seed alone, then the credit is the seed-based expected due', () => {
    const seeded: TaskSpec = { id: 's', createdAt: t0, seedIntervalMs: d(7) };
    expect(completionFromNudge(seeded, [], INITIAL_FEEDBACK, t0 + d(9))).toEqual({ at: t0 + d(9), creditAt: t0 + d(7) });
  });

  it('when the task is blended, then the credit uses the blended interval (137/17 days after one 10-day gap)', () => {
    const seeded: TaskSpec = { id: 's', createdAt: t0 - d(1), seedIntervalMs: d(7) };
    const ev = completionFromNudge(seeded, [{ at: t0 }, { at: t0 + d(10) }], INITIAL_FEEDBACK, t0 + d(21));
    expect((ev.creditAt! - (t0 + d(10))) / DAY).toBeCloseTo(137 / 17, 6);
  });

  it('when the task is a one-off or has nothing to go on, then the event is a plain { at }', () => {
    expect(completionFromNudge({ ...task, dueAt: t0 + d(3) }, [], INITIAL_FEEDBACK, t0 + d(3))).toEqual({ at: t0 + d(3) });
    expect(completionFromNudge(task, [], INITIAL_FEEDBACK, t0 + d(3))).toEqual({ at: t0 + d(3) });
  });
});

describe('given a passive user (never responds), then a completion', () => {
  it('when the ladder has gone quiet and the user finally taps Done, then everything re-arms from the new anchor', () => {
    const w = new World({ id: 'bins', createdAt: t0 - d(1) }, logFromGaps(tight(7, 7)));
    let now = w.lastAt() + h(1);
    let s = w.open(now);
    for (let i = 0; i < 5; i++) {
      now = s.nextNudgeAt! + h(1);
      s = w.open(now);
    }
    expect(s.status).toBe('quiet');
    expect(s.nextNudgeAt).toBeNull();
    expect(w.fb.nudgesSinceCompletion).toBe(T.maxNudgesPerCycle);

    w.doneFromList(now);
    const fresh = w.open(now + h(1));
    expect(fresh.feedback.nudgesSinceCompletion).toBe(0);
    expect(fresh.status).toBe('waiting');
    expect(fresh.anchorAt).toBe(now);
    expect(fresh.nextNudgeAt).toBe(now + fresh.effectiveIntervalMs! + T.nudgeLatenessZ * fresh.effectiveToleranceMs!);
  });
});

describe('given a phone that was off for a weekend', () => {
  it('when the app is opened on Monday, then exactly one nudge counts as delivered and the task nudges now', () => {
    const w = new World({ id: 'plants', createdAt: t0 - d(1) }, logFromGaps(tight(7, 7)));
    const friday = w.open(w.lastAt() + h(1)).nextNudgeAt!;
    const monday = friday + d(3);
    const s = w.open(monday);
    expect(s.feedback.nudgesSinceCompletion).toBe(1);
    expect(s.feedback.lastNudgeAt).toBe(friday);
    expect(s.nextNudgeAt).toBe(monday);
    expect(s.shouldNudge).toBe(true);
  });
});

describe('given a cadence that drifts from weekly to biweekly over 20 cycles', () => {
  it('when biweekly completions accumulate, then the estimate crosses 10.5 days and then 14 days, and stays', () => {
    const w = new World({ id: 'car', createdAt: t0 - d(1) }, logFromGaps(tight(13, 7)));
    const seen: number[] = [];
    for (let i = 0; i < 20; i++) {
      w.doneFromList(w.lastAt() + d(14));
      seen.push(w.intervalDays(w.lastAt() + h(1)));
    }
    expect(seen[5]).toBeCloseTo(10.5, 9);
    expect(seen[6]).toBeCloseTo(14, 9);
    for (const iv of seen.slice(6)) expect(iv).toBeCloseTo(14, 9);
  });
});

describe('given a long dormancy of a year', () => {
  it('when the user returns, then the task is overdue and nudges now, and the next opens back off instead of storming', () => {
    const w = new World({ id: 'filters', createdAt: t0 - d(1) }, logFromGaps(tight(7, 7)));
    const now = w.lastAt() + d(365);
    const s = w.open(now);
    expect(s.dueScore).toBeGreaterThan(1);
    expect(s.nextNudgeAt).toBe(now);
    expect(s.status).toBe('nudge-now');
    const later = w.open(now + h(1));
    expect(later.feedback.nudgesSinceCompletion).toBe(1);
    expect(later.nextNudgeAt).toBe(now + T.minRenudgeMs);
    expect(later.status).toBe('waiting');
  });
});

describe('given a skip in the middle of a task history', () => {
  it('when the user skips a cycle, then the anchor moves to the skip and the next nudge follows from it', () => {
    const w = new World({ id: 'lawn', createdAt: t0 - d(1) }, logFromGaps(tight(7, 7)));
    const skipAt = w.lastAt() + d(20);
    w.skip(skipAt);
    const s = w.open(skipAt + h(1));
    expect(s.anchorAt).toBe(skipAt);
    expect(s.estimate.gapCount).toBe(7);
    expect(s.expectedDueAt).toBe(skipAt + d(7));
    expect(s.nextNudgeAt).toBe(skipAt + d(7) + T.nudgeLatenessZ * s.effectiveToleranceMs!);
    expect(s.feedback).toEqual({ ...INITIAL_FEEDBACK, pendingNudgeAt: s.nextNudgeAt });
  });

  it('when a completion follows the skip, then the gap spanning the skip is left out of the estimate', () => {
    const w = new World({ id: 'lawn', createdAt: t0 - d(1) }, logFromGaps(tight(7, 7)));
    const skipAt = w.lastAt() + d(20);
    w.skip(skipAt);
    w.doneFromList(skipAt + d(40)); // a 60-day gap that would otherwise be an outlier
    const s = w.open(w.lastAt() + h(1));
    expect(s.estimate.gapCount).toBe(7);
    expect(s.estimate.intervalMs).toBe(d(7));
  });
});
