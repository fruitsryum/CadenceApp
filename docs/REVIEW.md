# Cadence — review and answer sheet

**How to use this file:** type your answers under each item (replace the `>` line), save it, and at the start of your next session tell Claude: **"Read docs/REVIEW.md and pick up where we left off."** Claude will read your answers, update the design, and continue.

**Where things stand (1 Sept 2026):** the design is done and every decision D1–D9 is taken (all as recommended). The design brief is published at https://claude.ai/code/artifact/63ecad6d-a16a-4254-a6f1-ea9d7b637387 (share it with your brother from the page's share menu). The engine spec is at `docs/engine-spec.md`. Nothing is implemented yet; the next build step is **v0: the engine, test-first from the spec.**

---

## A. Things to do (checklist)

- [ ] 1. **Get the code onto GitHub.** This PC has no GitHub CLI. Either install it from https://cli.github.com/ and run `gh auth login`, then tell Claude "create the GitHub repo" — or create an empty *private* repo named `CadenceApp` on github.com and paste Claude the URL. The MacBook can't build anything until there's a remote.
- [ ] 2. **Share the design brief with your brother** (link above) and ask him to read "Objectives," "How it learns," and "Open questions."
- [ ] 3. **Answer section B** (at least items 1–5; the rest can wait).
- [ ] 4. **Add your feature ideas in section C.**
- [ ] 5. **Pick a direction in section D** (keeping the list from feeling overwhelming).
- [ ] 6. **Read section E** (the comparison with the Gemini conversation) and note any disagreement.
- [ ] 7. When ready, tell Claude **"go"** to start v0 (engine + tests). Nothing in v0 depends on the answers above.

---

## B. Questions to answer

### Needed before the first native build

1. **App name.** Is "Cadence" final? If not, list candidates (Claude can check App Store / Play name collisions for you).
   >

2. **Bundle identifier** (looks like `com.yourlastname.cadence`). Claude will derive one from your surname and the name unless you say otherwise. Changing it later means everyone reinstalls.
   >

### Shapes v1

3. **Your ten recurring things** you actually do, with rough frequency (e.g. "laundry ~weekly, sheets ~2 weeks, water plants ~5 days"). These become the first templates, the seed intervals, and the engine's test data.
   >

4. **Your brother's ten** (or have him fill this in).
   >

5. **Does your brother own** the template catalogue (~40 chores with a cadence and a one-line reason each), the nudge copy per tier, and the weekly dogfood diary? yes / no / partly
   >

6. **Boyfriend's phone:** brand and Android version. (Android 13+ has a runtime notification permission; Samsung/Xiaomi need a battery exemption for reliable alarms.)
   >

7. **Do you and your boyfriend share Wi-Fi day to day?** (If yes, a live dev build on his phone is worth setting up next to his daily-use build.)
   >

8. **Default check-in time 9:00 — right?** Should weekends nudge at all?
   >

9. **How many tasks do you each expect to keep?** 10 / 40 / 100+. Above ~40, the Tasks screen needs search.
   >

10. **Should "Not yet" say out loud that it stretched the estimate** ("allowing 15% longer"), or keep that behind "Show the numbers"?
    >

11. **"Done earlier" at day granularity** (stored at noon) — fine, or do you want "yesterday evening"?
    >

12. **Sub-daily tasks** (medication twice a day) are out of v1 because the session clustering makes them wrong. Any objection?
    >

13. **Diagnostics exports.** OK to exchange raw exports (every completion timestamp) between the three of you during dogfood?
    >

### Team and logistics

14. **How often do you and your brother meet in person?** (Decides whether any free iPhone option beyond Expo Go demos is realistic before paying Apple.)
    >

15. **Whose name goes on the Apple Developer account** when the time comes? (Individual enrollment is fastest; it becomes the App Store publisher identity.)
    >

16. **Household tool or a business?** (Sets when the $99 gets paid and whether the App Store is ever a goal.)
    >

### Sharing (v2 planning only, no rush)

17. **A household is:** two partners, or several roommates with rotation?
    >

18. **One shared list for everyone, or per-task sharing** (some tasks mine, some ours)?
    >

---

## C. Feature ideas — yours

The backlog in the brief came from a design panel. The best ideas usually come from the people who'll use the app. Some prompts:

- What do you each **forget** that isn't a chore? (prescription refills, contact lenses, pet flea meds, car registration, calling someone, fertilizing plants, computer backups, renewing things)
- Is there anything you'd want the app to do **the moment you finish a task** (e.g. offer "buy more filters" as a to-do)?
- Is there a rhythm you'd want it to **notice for you** that you'd never set up yourself?
- Anything you'd **expect from any to-do app** that would make you uninstall it if missing?
- Anything your **boyfriend** would want, as the first daily user?

Your ideas:
-
-
-

Reactions to the backlog in the brief (pull in, push out, reject, or "why isn't X there?"):
-

---

## D. Design question: keeping the list from feeling overwhelming

Your concern: continuously seeing a ton of items in a to-do list is discouraging and overwhelming.

The current design already keeps the inventory off the home screen: **Today** shows only what's due now plus a short "coming up," and the full list lives in **Tasks**. But "what's due now" can still be a wall after a trip, and Tasks can be long. Options (pick one, or mix):

1. **Cap Today at three.** Today's "Now" section shows the top three by due score and an "and 5 more" expander. Mirrors the notification cap of three. *Recommended.*
2. **Collapse "Coming up" to a count** ("Coming up · 4") instead of rows, so Today at rest is usually zero to three lines and "All caught up" is the normal state.
3. **Hide recurring tasks from Today until they're due.** They only ever appear when nudging; the inventory is Tasks. (Already the design; listed so you can confirm.)
4. **Tasks grouped by Area, collapsible.** Kitchen / Yard / Car / Me, each group collapsed with a count, recurring tasks inside sorted by next due. Areas are already in v1 after your decision.
5. **A "focus" toggle** that hides everything except what's due today, app-wide.
6. **Something else** — describe it.

Your pick and any notes:
>

---

## E. Comparison with the Gemini conversation

*(Claude fills this in from `.claude/review.md` — see below.)*

---

## F. When you come back — what to tell Claude

1. "Read docs/REVIEW.md and pick up where we left off."
2. If you installed GitHub CLI: "create the GitHub repo."
3. To start building: "go" — Claude starts v0 (the engine, test-first from `docs/engine-spec.md`, including the skip-event addendum), then the data layer, then screens.
4. To change the design first: say what, and Claude updates the brief and this file.
