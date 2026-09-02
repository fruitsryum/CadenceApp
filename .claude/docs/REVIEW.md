# Cadence — review and answer sheet

**How to use this file:** type your answers under each item (replace the `>` line), save it, and at the start of your next session tell Claude: **"Read .claude/docs/REVIEW.md and pick up where we left off."** Claude will read your answers, update the design, and continue.

**Where things stand (1 Sept 2026):** the design is done and every decision D1–D9 is taken (all as recommended). The design brief is published at https://claude.ai/code/artifact/63ecad6d-a16a-4254-a6f1-ea9d7b637387 (share it with your brother from the page's share menu). The engine spec is at `.claude/docs/engine-spec.md`. **v0 is done (2 Sept):** the engine is implemented, adversarially reviewed against its spec, and 307 tests pass (`npm test`). The next build step is **v1: the data layer and scheduler, then screens.**

---

## A. Things to do (checklist)

- [ ] 1. **Get the code onto GitHub.** This PC has no GitHub CLI. Either install it from https://cli.github.com/ and run `gh auth login`, then tell Claude "create the GitHub repo" — or create an empty *private* repo named `CadenceApp` on github.com and paste Claude the URL. The MacBook can't build anything until there's a remote.
- [ ] 2. **Share the design brief with your brother** (link above) and ask him to read "Objectives," "How it learns," and "Open questions."
- [ ] 3. **Answer section B** (at least items 1–5; the rest can wait).
- [ ] 4. **Add your feature ideas in section C.**
- [ ] 5. **Pick a direction in section D** (keeping the list from feeling overwhelming).
- [ ] 6. **Read section E** (the comparison with the Gemini conversation and the real market). Install **SinceWhen** and **CycleTap** from the App Store, use them for a few days, and note what they get wrong.
- [ ] 7. **Skim `.claude/docs/GUIDELINES.md`** (the principles and conventions Claude follows every session) and edit anything you disagree with; it is yours to change.
- [ ] 8. When ready, tell Claude **"go"** to start v0 (engine + tests). Nothing in v0 depends on the answers above.

---

## B. Questions to answer

### Needed before the first native build

1. **App name.** "Cadence" is taken many times over on the App Store (see E4), so it needs a new name before the bundle identifier is chosen. List candidates; Claude can check store and domain collisions for you.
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

### D2. Duplicate tasks under different names ("do laundry" vs "wash and fold clothes")

If two tasks are really the same chore, each one sees only half the completions and learns a cadence about twice as long as the truth, and a Done on one leaves the other still nudging. So duplicates are not cosmetic; they corrupt the learning. Options:

1. **Suggest at creation** (recommended). As you type a name, match it against your existing tasks and the template library's aliases (laundry = wash clothes = washing = wash and fold). Show "Same as *Wash and fold clothes*?" with **It's the same** (opens that task, or logs a Done if that is what you meant) and **Different** (creates a new task). No AI, works offline.
2. **Merge later.** In Edit, a "Merge into…" action that unions the two completion logs (safe because the log is append-only) and keeps one name. The merged task learns from the combined history.
3. **Do nothing** and rely on people noticing. Cheapest, and the failure is silent.

Recommendation: 1 and 2 together, both small. The template library gets an alias list per entry (your brother can own that too).

Your pick and notes (e.g. should the suggestion be automatic or only on request?):
> **Decided 1 Sept (in chat):** automatic, but as a quiet inline hint under the name field ("Looks like *Wash and fold clothes* — tap to use it"): at most one suggestion, never a dialog, Save works regardless. Merge lives in Edit. Alias lists are authored data shipped with the template library (brother's deliverable) plus plain word matching; no AI at runtime.

---

## E. Comparison with the Gemini conversation (and the real market)

Source: your Gemini chat in `.claude/review.md`, plus a live web sweep of about thirty apps and an adversarial pass that tried to knock down every "this is unique" claim. The verdict is more sobering than the Gemini chat alone would suggest, and you should read it before the first native build.

### E1. What Gemini told you, in one paragraph

Gemini's map of "intelligent reminders" has three camps: AI schedulers that move tasks around your calendar or energy (Motion, Reclaim, Lifestack); persistence tools that nag until you comply (Due's auto-snooze every 5 to 30 minutes, Galarm's buddy alerts, YouGot's "Nag Mode" over SMS); and OS-level context (Apple Reminders geofences, TickTick). Every one of them needs a schedule *from you*. When you asked the real question ("what if you don't know how often your laundry needs to be done?"), Gemini could not name an app that learns it and pivoted to three other things: Todoist's "Smart Schedule" (picked a free *day*, never an interval, and Todoist retired it in May 2020 saying it "was not accurate enough to be helpful"), Amplenote-style "stale task" ageing, and a Siri behaviour that does not ship. Gemini's sources were three YouGot marketing posts, so its silence on competitors is weak evidence. Several of its claims are wrong or outdated: Google Tasks neither learns habits nor has location triggers; Siri does not scan for ignored reminders; TickTick cannot geofence a desk; Logseq has no stale-task feature.

### E2. What actually exists (the honest part)

The market splits into three tiers:

1. **Fixed calendar schedules** ("every Monday"): Apple Reminders, Google Tasks, most habit trackers. Nothing learned.
2. **Fixed interval anchored to completion** ("14 days after I tick it"): Todoist `every!`, TickTick "repeat from completion date," Things 3 "after completion," Tody, Sweepy, and a cluster of small iOS apps. This is what Gemini called "the smartest adaptable choice." You still type the number; the app only moves the anchor. Most people, and Gemini itself, already file this under "smart," which is the marketing problem: the difference has to be shown, not stated.
3. **Interval inferred from your history** (our core). This is **not empty**. Two indie iOS apps ship it today:
   - **SinceWhen: Days Since Tracker** (2026): "Smart intervals: learns your rhythm and predicts when you are next due," a choice of estimator (recent-focused / pattern-aware / simple average), nudges before or on the predicted date, lock-screen widget logging, Siri logging, iCloud sync, no accounts.
   - **CycleTap: Recurring Reminder** (2026): "learns the interval, predicts the next due date, and reminds you before it slips; flexible reminders that adjust when you log early or late."
   - Also: **Grocy** (self-hosted household software, "adaptive" chores since 2022, plain average), **Donetick** (open source, exponentially weighted mean, with a "TODO: implement a more sophisticated adaptive logic" comment in the code), **Greg** (plant watering: learns from your logs, adjusts when you water early or snooze, has a per-plant "learning mode"), **Rhythm Reminders** (one-time "pattern discovery" that then locks a cadence), **Last Time Tracker** (estimated next date from your average, abandoned 2019).

**Bottom line:** the idea "the app learns how often you actually do a task" is on the market. We cannot claim the mechanism, the category, or "first local-only mobile version." Any pitch built on "no app does this" must be retired before it is said out loud.

### E3. What is genuinely different (narrow, defensible)

1. **Learned recurring tasks and ordinary one-off to-dos in one list.** SinceWhen and CycleTap are "days since" trackers you keep *beside* your to-do app. Our bet is that people want it *inside* the list. This is a product-shape difference, not a capability difference, and it is thin.
2. **Copy that hedges when the estimate is thin.** "Been about 9 days — laundry?" versus "Laundry day." Period trackers do this; no to-do or chore app we found does. It is what keeps trust alive in the weeks the engine is guessing, and Todoist's retired Smart Schedule is the precedent for what happens when an assertive prediction is wrong.
3. **One-sentence explanation tied to that confidence** ("logged 9 times, usually every 7–8 days, it's been 8"). SinceWhen shows forecast lines and charts; nobody shows a sentence you can judge in a glance.
4. **The engine's specific properties:** median of recent gaps (robust to one lapse) where Donetick and Grocy use averages; a seed that fades out so a wrong guess cannot leave a permanent bias; crediting a nudge-driven completion at the expected-due instant so doing it when asked neither inflates nor deflates the estimate; skip-spanning gaps excluded; repeat nudges that *de-escalate* and go quiet. Bidirectional feedback itself (early speeds up, snooze slows down) exists in Greg and CycleTap; the anti-drift and de-escalation parts do not, as far as we found.
5. **No account, twenty-second setup, works on a plane.** True, but Tody's free tier, Due and Things say the same. Convenience, not a moat.

Things you might think are unique and are not: repeat-from-completion anchoring; a due meter that fills (Tody's indicator even draws a tolerance band like our wobble); one morning check-in; templates with default frequencies; backdating, undo, snooze presets, notification buttons, notes, areas, pause, export; going quiet when ignored (iOS and Android already do this to every app); an honest "still learning" state (Greg has one).

### E4. The name

"Cadence" is not available as an identity in this category. The App Store already has two "Cadence - Habit Tracker" apps, "Cadence - Medication Reminders" (which markets "smart reminders that adapt to when you actually take them"), "Cadence: Life Rhythm Tracker," "Cadence: Find Your Rhythm," and more, plus Cadence Design Systems' trademark. "Tempo" belongs to Tempo Software. Rhythm Reminders already uses "cadences" and "beats" as vocabulary. **Treat renaming as a v1 blocker**, because the bundle identifier is derived from it and is expensive to change. Claude can brainstorm names and check store and domain collisions in the next session; add candidates under B1.

### E5. What we adopted from the comparison

- **v1: "Still on your list?"** A task created with "Not sure" for cadence and no completions is silent until its *second* completion, which for a biweekly chore is a month of nothing, and it is exactly your last Gemini question. After about a week such tasks (and tasks that went quiet after five unanswered nudges) appear in a section on Today with Done / Not needed / "Roughly how often?" No engine change; in the morning digest only, never an individual notification.
- **v1: a due-score bar under each recurring row**, so Today reads like Tody's dashboard without a single notification. An hour of UI; the number already exists.
- **Copy, everywhere the engine is explained:** "Like 'repeat after completion' in Todoist or TickTick, except you never type the 14 and it corrects itself." That is the sentence a savvy user needs.
- **Templates should lean toward cue-less chores** (filters, sheets, plants, car, calls, bills, refills). For chores with a physical cue (an overflowing hamper), the cue beats any estimate, so laundry itself may be a weak showcase.
- **v1.1: "chore days"** (I mostly do chores on Sat/Sun): snap a nudge forward to the next chore day when it falls within the task's tolerance. No learning, cheap, and it batches nudges onto the day you act.
- **v2: partner alert on a missed task** (Galarm's buddy reminder) as the concrete household-sharing use case.
- **Rejected:** calendar or energy AI scheduling, SMS/WhatsApp delivery, minute-scale nagging on learned nudges (a "keep reminding me" toggle for *timed one-offs* only if a tester asks), sticky or full-screen prompts, routine timers, streaks.

### E6. The three risks that matter, and how to test each cheaply during dogfood

1. **People already know their own cadence, and Tody/Sweepy plus repeat-from-completion sell the rest.** If your guess is within ~20% of what the engine learns, learning is a nicety. Test: the seed chip already records the guess; at day 30 compute how many tasks with 4+ real gaps drifted more than 20% from it, and ask weekly "did any nudge arrive when you weren't expecting it and turn out to be right?" Run **SinceWhen or CycleTap in parallel for two weeks** on the same chores and write down what each app got wrong. Decision rule: if under a third of tasks drift and nobody reports a surprise-and-right nudge, lead with "zero-setup chore list" and ship the lock-cadence flag.
2. **The forgetful audience wants to be nagged; we back off.** Gemini's whole "forgetfulness" answer is persistence. Test: tag each completion with the rung that preceded it; count zombies (quiet and still undone at twice the interval); ask at day 14 "should it have nagged more, less, or about right?" Decision rule: if more than a quarter of nudge-driven completions come after the second follow-up, or one recurring task in five becomes a zombie, add a per-task "keep bugging me" toggle in v1.1.
3. **Nobody logs, so it never gets smart, and it churns inside its own cold-start window.** Test: share of weekly-or-faster tasks reaching real gaps by day 30 (target 70%); share of completions backdated more than two days (above 30% means in-the-moment logging isn't happening); and a one-week counterfactual with learning switched off for one tester. Decision rule: if logging is unchanged with learning off, the engine is not what motivates the tap, and the v1.1 budget goes to logging friction (widget, deep-link logging, background Done) before any engine polish.

Your reactions, disagreements, or "install these two apps and report back" notes:
>

---

## F. When you come back — what to tell Claude

1. "Read .claude/docs/REVIEW.md and pick up where we left off."
2. If you installed GitHub CLI: "create the GitHub repo."
3. To start building: "go" — Claude starts v0 (the engine, test-first from `.claude/docs/engine-spec.md`, including the skip-event addendum), then the data layer, then screens.
4. To change the design first: say what, and Claude updates the brief and this file.
