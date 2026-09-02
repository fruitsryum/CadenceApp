@AGENTS.md
@docs/GUIDELINES.md

# Cadence (working title) — project notes for Claude

**What this is.** A to-do/reminder app that learns each recurring task's cadence from its completion log and nudges when it's probably due ("It's been about a month since you logged laundry — time again?"). Founders: Carol (developer), Carol's brother (originated the idea; owns templates, aliases and copy). First testers: Carol's boyfriend (Android), Carol (iPhone via free signing). No paid Apple account until the brother wants the app daily. The name "Cadence" is not final and collides on the App Store.

**Start every session by reading `.claude/docs/REVIEW.md`** (Carol's answer sheet and to-do checklist), then this file for status. Principles and conventions are in `.claude/docs/GUIDELINES.md` (imported above). The engine contract is `.claude/docs/engine-spec.md`. The published design brief: https://claude.ai/code/artifact/63ecad6d-a16a-4254-a6f1-ea9d7b637387

**Status (2026-09-01).** Design complete; decisions D1–D9 plus the duplicate-task hint (D2 in REVIEW.md) are taken; market comparison done (REVIEW.md section E). **v0 is done (2 Sept):** `src/engine/tempo.ts` implemented to the spec including the skip addendum; 307 Jest tests across seven suites (`npm test`), all green: unit, property-based (fast-check), multi-cycle integration simulations, tuning-override (every tunable load-bearing) and persisted-data hygiene. Adversarially reviewed against the spec on 2 Sept (no conformance bugs; hygiene, degenerate-tuning and coverage findings all fixed). No GitHub remote yet (no gh CLI on this PC; Carol to install it or create the repo). **Next: v1 data layer (clock, ids, SQLite repositories, migrations), then the scheduler, then screens.**
