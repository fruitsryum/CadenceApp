@../AGENTS.md

# Cadence — project notes for Claude

**What this is.** Working title "Cadence": a to-do/reminder app that learns each recurring task's cadence from its completion log and nudges when it's probably due ("It's been about a month since you logged laundry — time again?"). Founders: Carol (developer), Carol's brother (originated the idea; owns templates and copy). First testers: Carol's boyfriend (Android), Carol (iPhone via free signing). No paid Apple account until the brother wants the app daily.

**Start every session by reading `docs/REVIEW.md`** — Carol's answer sheet and to-do checklist — and `docs/engine-spec.md`, the engine contract. The published design brief (objectives, screens, notifications, data, platform, decisions D1–D9, backlog, roadmap): https://claude.ai/code/artifact/63ecad6d-a16a-4254-a6f1-ea9d7b637387

**Status (2026-09-01).** Design complete; all nine decisions taken as recommended (one daily check-in time; 3-rung follow-up ladder + weekly catch-all; Done from the lock screen opens the app; 3 nudges per morning then a digest; pay Apple when the brother wants it daily; template multi-select first run; dogfood-only nudge ratings; private GitHub repo wanted but not yet created (no gh CLI on this PC); seed-only cadence, always learns). Pulled into v1: Skip this cycle, Android widget, Bulk log, Areas/tags. Nothing implemented yet. **Next: v0 = `src/engine/tempo.ts` built test-first from the spec (including the skip addendum).**

**Conventions.** The engine is pure: no `Date.now`, `Math.random`, or `new Date` in `src/engine/`; one clock in `src/services/clock.ts`. Append-only logs; tombstones, never deletes. Raw expo-sqlite with repositories (no ORM); Zustand store with write-through actions; Jest via `npm test`; LF line endings; generated `ios/` and `android/` folders are never committed (continuous native generation).

**Working style.** Carol wants to be asked design questions when there's a fork or an opportunity, and wants feature ideas offered. Prefer a recommendation with each question.
