# Cadence

A to-do and reminder app that learns your rhythm. Every time you mark a task
done, Cadence logs it. From that history it infers how often each task really
happens and nudges you when one is likely due — *"It's been about a month since
you logged laundry. Time again?"*

"Cadence" is a working title.

## How the intelligence works

There is no cloud and no ML model. The engine is interval inference over your
own completion log:

- Each "done" tap records a completion event per task. Taps close together
  (4 h, growing with the task's rhythm up to 24 h) count as one doing.
- The typical gap is the median of the last 12 gaps, so one six-week laundry
  lapse cannot move a weekly estimate. Irregularity is measured robustly
  (MAD-based) and expressed relative to the typical gap.
- New tasks cold-start from a rough seed interval (yours or a template's) that
  counts as two phantom gaps and fades to nothing by the twelfth real gap.
- The nudge fires half a "wobble" past the typical gap, so regular tasks are
  pinged close to their rhythm and irregular ones get more grace.
- **Not yet** stretches this cycle's expectation by 15% (capped at 2x) and
  repeat nudges back off; **Done** from a nudge is credited at the expected-due
  instant so doing it when asked confirms the schedule instead of drifting it.
- One-off to-dos with a due date bypass inference entirely.

The engine ("Tempo") lives in `src/engine/` as pure TypeScript — no I/O, no
dates read from the system clock — and is exhaustively unit tested. The full
specification, formulas and test plan are in [.claude/docs/engine-spec.md](.claude/docs/engine-spec.md).

## Stack

- [Expo](https://expo.dev) SDK 57 / React Native, TypeScript, expo-router
- Local-first storage (SQLite); no backend or accounts in v1
- Local scheduled notifications with Done/Snooze actions
- Jest (`npm test`) via jest-expo

## Development

```bash
npm install
npm test        # engine + component tests
npx expo start  # dev server
```

Note: `expo-notifications` is limited in Expo Go on recent SDKs — use a
[development build](https://docs.expo.dev/develop/development-builds/introduction/)
once notification work starts.
