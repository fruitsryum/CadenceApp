import type { Session } from '../tempo';
import { DAY, DEFAULT_TUNING, MAD_TO_SIGMA, clusterCompletions, estimateCadence, nudgeTone } from '../tempo';

const t0 = 1_800_000_000_000;
const T = DEFAULT_TUNING;
const d = (n: number) => n * DAY;

/** Completion timestamps from a list of gaps in days, starting at t0. */
function logFromGaps(gapsDays: readonly number[], start = t0): number[] {
  const out = [start];
  for (const g of gapsDays) out.push(out[out.length - 1] + d(g));
  return out;
}
const sessionsFromGaps = (gapsDays: readonly number[]): Session[] => clusterCompletions(logFromGaps(gapsDays));
const estimate = (gapsDays: readonly number[], seedDays?: number) =>
  estimateCadence(sessionsFromGaps(gapsDays), seedDays === undefined ? undefined : d(seedDays));
const tight = (n: number, gapDays: number) => Array.from({ length: n }, () => gapDays);

/** The spec's formulas, computed from the tunables so a tuning change fails loudly. */
const seedWeightAt = (k: number) => T.pseudoGaps * Math.max(0, 1 - k / T.maxGaps);
const blendedSpread = (k: number, obsCV: number) =>
  Math.min(T.relSpreadCeil, Math.max(T.relSpreadFloor, (k * obsCV + T.pseudoGaps * T.defaultRelSpread) / (k + T.pseudoGaps)));
const confidenceOf = (n: number, relSpread: number) => (n / (n + T.pseudoGaps)) * (1 - Math.min(relSpread, 1) / 2);

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('given a metronomic weekly log (8 completions exactly 7 days apart)', () => {
  const est = estimate(tight(7, 7));

  it('when estimated, then the kind is observed with 7 gaps and no seed weight', () => {
    expect(est.kind).toBe('observed');
    expect(est.gapCount).toBe(7);
    expect(est.seedWeight).toBe(0);
  });

  it('then the interval is exactly 7 days', () => {
    expect(est.intervalMs).toBe(d(7));
  });

  it('then the spread is floored at relSpreadFloor because the observed MAD is zero', () => {
    // raw = (7 * 0 + 2 * 0.35) / 9 = 0.0778, below the 0.10 floor
    expect(blendedSpread(7, 0)).toBe(T.relSpreadFloor);
    expect(est.relSpread).toBeCloseTo(T.relSpreadFloor, 12);
    expect(est.toleranceMs! / DAY).toBeCloseTo(0.7, 9);
  });

  it('then confidence is 7/9 x 0.95 and the tone is confident', () => {
    expect(est.confidence).toBeCloseTo(confidenceOf(7, T.relSpreadFloor), 12);
    expect(est.confidence).toBeCloseTo(0.738889, 6);
    expect(est.tone).toBe('confident');
  });
});

describe('given a weekly log with one six-week lapse (gaps 7,7,7,42,7,7,7 days)', () => {
  const withOutlier = estimate([7, 7, 7, 42, 7, 7, 7]);
  const without = estimate(tight(7, 7));

  it('when estimated, then the interval, spread and tolerance are identical to the lapse-free log', () => {
    expect(withOutlier.intervalMs).toBe(without.intervalMs);
    expect(withOutlier.relSpread).toBe(without.relSpread);
    expect(withOutlier.toleranceMs).toBe(without.toleranceMs);
    expect(withOutlier.gapCount).toBe(7);
  });

  it('then the estimate is 7 days even though the mean of the gaps is 12 days', () => {
    const mean = [7, 7, 7, 42, 7, 7, 7].reduce((a, b) => a + b, 0) / 7;
    expect(mean).toBe(12);
    expect(withOutlier.intervalMs).toBe(d(7));
  });
});

describe('given a cadence that drifts from weekly to biweekly', () => {
  const weekly = tight(13, 7); // 14 completions, 13 weekly gaps

  it('when 6 biweekly gaps have arrived, then the windowed median sits at the midpoint 10.5 days', () => {
    expect(estimate([...weekly, ...tight(6, 14)]).intervalMs! / DAY).toBeCloseTo(10.5, 9);
  });

  it('when 7 of the last 12 gaps are biweekly, then the estimate has crossed to 14 days', () => {
    expect(estimate([...weekly, ...tight(7, 14)]).intervalMs! / DAY).toBeCloseTo(14, 9);
  });

  it('when a completion 13 gaps back is altered, then the estimate does not change', () => {
    const gaps = [...weekly, ...tight(8, 14)];
    const altered = [...gaps];
    altered[gaps.length - 13] += 3; // shifts one completion outside the 12-gap window
    const a = estimate(gaps);
    const b = estimate(altered);
    expect(b.intervalMs).toBe(a.intervalMs);
    expect(b.relSpread).toBe(a.relSpread);
    expect(b.gapCount).toBe(T.maxGaps);
  });
});

describe('given a brand-new task with only a seed of 7 days', () => {
  const est = estimateCadence([], d(7));

  it('when estimated, then it runs on the seed alone', () => {
    expect(est.kind).toBe('seed-only');
    expect(est.intervalMs).toBe(d(7));
    expect(est.gapCount).toBe(0);
    expect(est.seedWeight).toBe(T.pseudoGaps);
  });

  it('then the spread is the prior and the tolerance is 2.45 days', () => {
    expect(est.relSpread).toBe(T.defaultRelSpread);
    expect(est.toleranceMs! / DAY).toBeCloseTo(2.45, 9);
  });

  it('then confidence is 0.4125 and the tone is a question', () => {
    expect(est.confidence).toBeCloseTo(confidenceOf(T.pseudoGaps, T.defaultRelSpread), 12);
    expect(est.confidence).toBeCloseTo(0.4125, 6);
    expect(est.tone).toBe('question');
  });
});

describe('given a seed of 7 days that contradicts observed 10-day gaps', () => {
  it('when one gap is observed, then the estimate is 137/17 days and the kind is blended', () => {
    const est = estimate(tight(1, 10), 7);
    expect(est.kind).toBe('blended');
    expect(est.intervalMs! / DAY).toBeCloseTo(137 / 17, 9);
    expect(est.seedWeight).toBeCloseTo(seedWeightAt(1), 12);
    expect(est.seedWeight).toBeCloseTo(1.8333, 4);
  });

  it('when three gaps are observed, then the estimate is exactly 9 days with seed weight 1.5', () => {
    const est = estimate(tight(3, 10), 7);
    expect(est.intervalMs! / DAY).toBeCloseTo(9, 9);
    expect(est.seedWeight).toBe(1.5);
  });

  it('when six gaps are observed, then the estimate is 67/7 days', () => {
    expect(estimate(tight(6, 10), 7).intervalMs! / DAY).toBeCloseTo(67 / 7, 9);
  });

  it('when twelve gaps are observed, then the seed has fully retired', () => {
    const est = estimate(tight(12, 10), 7);
    expect(est.kind).toBe('observed');
    expect(est.seedWeight).toBe(0);
    expect(est.intervalMs! / DAY).toBeCloseTo(10, 9);
  });

  it('when there is no seed, then the estimate is 10 days at every k', () => {
    for (let k = 1; k <= 12; k++) expect(estimate(tight(k, 10)).intervalMs! / DAY).toBeCloseTo(10, 9);
  });

  it('then the data weight k/(k+s(k)) is strictly increasing over k = 1..12 (no cliff)', () => {
    let prev = -1;
    for (let k = 1; k <= T.maxGaps; k++) {
      const w = k / (k + seedWeightAt(k));
      expect(w).toBeGreaterThan(prev);
      prev = w;
    }
    expect(prev).toBe(1);
  });
});

describe('given a single observed gap of 10 days and no seed', () => {
  const est = estimate([10]);

  it('when estimated, then the spread is shrunk toward the prior instead of a razor-thin window', () => {
    expect(est.relSpread).toBeCloseTo(blendedSpread(1, 0), 12);
    expect(est.relSpread).toBeCloseTo(0.233333, 6);
    expect(est.toleranceMs! / DAY).toBeCloseTo(2.333333, 6);
  });

  it('then confidence is about 0.294 and the tone is a question', () => {
    expect(est.confidence).toBeCloseTo(confidenceOf(1, blendedSpread(1, 0)), 12);
    expect(est.confidence).toBeCloseTo(0.294444, 6);
    expect(est.tone).toBe('question');
  });
});

describe('given an irregular task (gaps 3, 10, 5, 14, 4 days)', () => {
  const gaps = [3, 10, 5, 14, 4];
  const est = estimate(gaps);
  const obsCV = (MAD_TO_SIGMA * 2) / 5; // median 5, MAD 2

  it('when estimated, then the interval is the median, 5 days', () => {
    expect(est.intervalMs! / DAY).toBeCloseTo(5, 9);
  });

  it('then the spread blends the observed CV with the prior to about 0.5236', () => {
    expect(est.relSpread).toBeCloseTo(blendedSpread(5, obsCV), 12);
    expect(est.relSpread).toBeCloseTo(0.5236, 6);
    expect(est.toleranceMs! / DAY).toBeCloseTo(2.618, 6);
  });

  it('then confidence is about 0.527 and the tone is suggest', () => {
    expect(est.confidence).toBeCloseTo(0.527286, 6);
    expect(est.tone).toBe('suggest');
  });
});

describe('given a chaotic log (gaps 2, 30, 4, 40, 6, 50 days)', () => {
  // Note: the spec's original scenario used a 1-day gap, which the engine's own
  // clustering merges (median raw gap 16.5 d -> threshold at the 24 h ceiling,
  // and a gap equal to the threshold merges). These gaps stay clear of it.
  it('when estimated, then the interval is the median (18 d) and the spread is capped at relSpreadCeil', () => {
    const est = estimate([2, 30, 4, 40, 6, 50]);
    expect(est.gapCount).toBe(6);
    expect(est.intervalMs! / DAY).toBeCloseTo(18, 9);
    // MAD = 15 d -> obsCV = 1.4826 * 15 / 18 = 1.2355 -> raw 1.014 -> capped
    expect(blendedSpread(6, (MAD_TO_SIGMA * 15) / 18)).toBe(T.relSpreadCeil);
    expect(est.relSpread).toBe(T.relSpreadCeil);
    expect(est.toleranceMs! / DAY).toBeCloseTo(18, 9);
  });

  it('when a gap equals the 24 h clustering ceiling, then it merges and is not a gap at all', () => {
    const est = estimate([1, 30, 2, 40, 3, 50]);
    expect(est.gapCount).toBe(5);
    expect(est.intervalMs! / DAY).toBeCloseTo(30, 9);
  });
});

describe('given tasks with increasing evidence', () => {
  it('when compared, then confidence and tone follow the spec values', () => {
    const seedOnly = estimateCadence([], d(7));
    const oneGap = estimate([10]);
    const twoTight = estimate(tight(2, 7));
    const fourTight = estimate(tight(4, 7));
    const twelveTight = estimate(tight(12, 7));

    expect(seedOnly.confidence).toBeCloseTo(0.4125, 6);
    expect(seedOnly.tone).toBe('question');
    expect(oneGap.confidence).toBeCloseTo(0.294444, 6);
    expect(oneGap.tone).toBe('question');
    expect(twoTight.confidence).toBeCloseTo(0.45625, 6);
    expect(twoTight.tone).toBe('suggest');
    expect(fourTight.confidence).toBeCloseTo(0.627778, 6);
    expect(fourTight.tone).toBe('confident');
    expect(twelveTight.confidence).toBeCloseTo(0.814286, 6);
    expect(twelveTight.tone).toBe('confident');
  });

  it('when three 10-day gaps blend with a 7-day seed, then confidence follows the formula (spec lists 0.643956; the formula gives 0.643846)', () => {
    const est = estimate(tight(3, 10), 7);
    const n = 3 + seedWeightAt(3);
    expect(est.relSpread).toBeCloseTo(0.14, 12);
    expect(est.confidence).toBeCloseTo(confidenceOf(n, 0.14), 12);
    expect(est.confidence).toBeCloseTo(0.643846, 5);
    expect(est.tone).toBe('confident');
  });

  it('then confidence always lies in [0, 1] and spread within its clamps, over random logs', () => {
    const rnd = lcg(42);
    for (let trial = 0; trial < 200; trial++) {
      const k = Math.floor(rnd() * 15);
      const gaps = Array.from({ length: k }, () => 1 + Math.floor(rnd() * 60));
      const seed = rnd() < 0.5 ? undefined : 1 + Math.floor(rnd() * 60);
      const est = estimate(gaps, seed);
      expect(est.confidence).toBeGreaterThanOrEqual(0);
      expect(est.confidence).toBeLessThanOrEqual(1);
      if (est.relSpread !== null) {
        expect(est.relSpread).toBeGreaterThanOrEqual(T.relSpreadFloor);
        expect(est.relSpread).toBeLessThanOrEqual(T.relSpreadCeil);
      }
    }
  });
});

describe('given tone thresholds', () => {
  it('when confidence sits exactly on a threshold, then it takes the higher tone', () => {
    expect(nudgeTone(T.confidentMin)).toBe('confident');
    expect(nudgeTone(T.confidentMin - 1e-9)).toBe('suggest');
    expect(nudgeTone(T.suggestMin)).toBe('suggest');
    expect(nudgeTone(T.suggestMin - 1e-9)).toBe('question');
    expect(nudgeTone(0)).toBe('question');
    expect(nudgeTone(1)).toBe('confident');
  });

  it('when a tuning override moves the thresholds, then the tone follows the override', () => {
    const t = { ...T, confidentMin: 0.9, suggestMin: 0.8 };
    expect(nudgeTone(0.85, t)).toBe('suggest');
    expect(nudgeTone(0.85)).toBe('confident');
  });
});

describe('given degenerate seeds and logs', () => {
  it('when the seed is 0, negative, NaN or Infinity, then it is treated as absent', () => {
    for (const bad of [0, -5 * DAY, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(estimateCadence([], bad).kind).toBe('none');
      expect(estimate(tight(3, 7), bad / DAY).kind).toBe('observed');
    }
  });

  it('when there is one session and no seed, then nothing can be estimated', () => {
    const est = estimateCadence(clusterCompletions([t0]));
    expect(est).toEqual({
      kind: 'none',
      intervalMs: null,
      relSpread: null,
      toleranceMs: null,
      gapCount: 0,
      seedWeight: 0,
      confidence: 0,
      tone: 'question',
    });
  });

  it('when there are no sessions and no seed, then the kind is none', () => {
    expect(estimateCadence([]).kind).toBe('none');
  });

  it('when a burst of taps collapses into one session, then it contributes no gap', () => {
    const burst = [t0, t0 + 1 * 3_600_000, t0 + 2 * 3_600_000, t0 + 3 * 3_600_000];
    expect(estimateCadence(clusterCompletions(burst), d(7)).kind).toBe('seed-only');
    expect(estimateCadence(clusterCompletions(burst)).kind).toBe('none');
  });
});

describe('given a skip that spans a gap', () => {
  it('when the spanned gap was the outlier, then it is excluded and the estimate is the clean weekly one', () => {
    const log = logFromGaps([7, 7, 7, 42, 7, 7, 7]);
    const sessions = clusterCompletions(log);
    const skipInsideLapse = log[3] + d(20); // between the 4th and 5th completions
    const est = estimateCadence(sessions, undefined, T, [skipInsideLapse]);
    expect(est.gapCount).toBe(6);
    expect(est.intervalMs).toBe(d(7));
    expect(est.relSpread).toBeCloseTo(T.relSpreadFloor, 12);
    expect(est.confidence).toBeCloseTo(confidenceOf(6, T.relSpreadFloor), 12);
    expect(est.confidence).toBeCloseTo(0.7125, 6); // 6/8 x 0.95
  });

  it('when a skip lands outside every gap, then nothing changes', () => {
    const log = logFromGaps(tight(7, 7));
    const sessions = clusterCompletions(log);
    const withSkip = estimateCadence(sessions, undefined, T, [log[log.length - 1] + d(3)]);
    expect(withSkip).toEqual(estimateCadence(sessions));
  });

  it('when a skip is non-finite, then it is ignored', () => {
    const sessions = sessionsFromGaps(tight(5, 7));
    expect(estimateCadence(sessions, undefined, T, [Number.NaN, Number.POSITIVE_INFINITY])).toEqual(estimateCadence(sessions));
  });
});
