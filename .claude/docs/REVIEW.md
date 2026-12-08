# Cadence — review and answer sheet

**How to use this file:** the quickest way to answer is the **answer page**, https://claude.ai/artifact/RDJ3khW8r8jvjCw1CCo6oQ: tap an answer and it saves by itself, and your brother can answer there too once invited as an Editor. Or type your answers under each item here (replace the `>` line). Either way, tell Claude **"Read .claude/docs/REVIEW.md and pick up where we left off"** and it will read both, copy the page's answers into this file, update the design, and continue. Claude never assumes an ambiguity: every question it has lands on the page and here (GUIDELINES §3).

**Where things stand (7 Dec 2026):** the design is done; D1–D9, G1–G4 and D are decided, and on 7 Dec, on the answer page, so are I1–I4, I7–I10, I12, I13, G5, B2, B6 and B9. v0, the engine, is done (313 tests; `npm run check` green on 7 Dec). The engine changes those answers decided (I2 merge window, I3 seed trust, G5 RangeError) are written into `engine-spec.md` but **not yet built**. **Answer on the answer page**, https://claude.ai/artifact/RDJ3khW8r8jvjCw1CCo6oQ: tap and it saves; this file stays the record. **Your brother has not answered Part 1 yet** (the name, the button labels, chore time, his chores, his role, the text-message test, designs first), so the four-screen designs have not started, and you chose to build after the designs. Still open: B1, I6, I11, J and K4; I5, K2 and K3 were decided later on 7 Dec. K1 is done: twelve Dependabot alerts and three more from `npm audit` were fixed by a lockfile update on 7 Dec; on 8 Dec (K5) the Expo SDK 57 patch upgrade cleared `zod`, `glob` 13, `uuid` and `terser` too; later on 8 Dec (K6) `decode-uri-component`, the one that reaches the app, was fixed with a vendored copy of the patched version, `minimatch` 10 was forced to 11, and the last alert (`glob` 7 under Jest) was dismissed as tolerable risk. `npm audit`: 23 moderate, no high, no critical. The design brief, https://claude.ai/code/artifact/63ecad6d-a16a-4254-a6f1-ea9d7b637387, was republished on 7 Dec with these decisions.

**Added 11 Sept:** `HANDBOOK.md` at the repo root is the document a developer follows to continue this project with no AI at all — commands with dated results, architecture, every decision with its reason, known problems. Regenerate it with `/handbook`. Name **round two** is under B1 (twenty coined words checked; four clean, all with `.com` gone, so Oftish still wins). Three stale claims were corrected: the two Dependabot advisories are not the same kind of problem (H1), the 3 Sept verifier's verdicts did land (H6), and the lockfile was regenerated so `npm install` no longer dirties the tree.

**Next, in order (about ten minutes of your time):** (1) invite your brother to the answer page by email as an **Editor** (the level that lets someone outside your organization save) and ask him to answer Part 1; (2) answer **K4** on the page (whether the engine changes wait for the designs) ("as recommended" is enough); (3) once Part 1 is in, say **"design the screens"** for the four-screen mockups; building starts after them. Type **/commit** to save the 7 Dec changes.

---

## A. Things to do (checklist)

- [x] 1. **Get the code onto GitHub.** *Done 3 Sept:* `origin` = https://github.com/fruitsryum/CadenceApp (private), branch renamed `main` and pushed; the repo was empty, so `main` is the default. Dependabot alerts and security updates are on; its two open alerts are the known transitive Expo advisories (leave until an SDK 57 patch clears them). *(Original note:)* This PC had no GitHub CLI. Either install it from https://cli.github.com/ and run `gh auth login`, then tell Claude "create the GitHub repo" — or create an empty *private* repo named `CadenceApp` on github.com and paste Claude the URL. The MacBook can't build anything until there's a remote. Before the first push: `git branch -m master main`, push with `-u origin main`, and make `main` the GitHub default, so CI and the harness agree on one branch.
- [x] 2. **Share the design brief with your brother** (link above) and ask him to read "Objectives," "How it learns," and "Open questions."
- [ ] 3. **Answer section B** (at least items 1–5; the rest can wait).
- [ ] 4. **Add your feature ideas in section C.**
- [x] 5. ~~**Pick a direction in section D**~~ Decided 2 Sept (in chat): options 1 + 2 + 4 plus a "Next up" line.
- [ ] 6. **Read section E** (the comparison with the Gemini conversation and the real market). Install **SinceWhen** and **CycleTap** from the App Store, use them for a few days, and note what they get wrong.
- [ ] 7. **Skim `.claude/docs/GUIDELINES.md`** (the principles and conventions Claude follows every session) and edit anything you disagree with; it is yours to change.
- [x] 8. ~~When ready, tell Claude **"go"** to start v0 (engine + tests).~~ Done 2 Sept.
- [x] 9. ~~Answer G1–G4~~ Done 2 Sept (in chat), all as recommended and applied.
- [ ] 10. **Answer G5 and B1** (the name; Claude can brainstorm and check collisions). Then tell Claude **"go"** to start v1: clock + ids + backtest harness, data layer, scheduler, screens. The data layer does not depend on B1; the first EAS build does.
- [x] 11. ~~**Commit the 2–3 Sept work**~~ Done 3 Sept (578a980) and pushed.
- [ ] 12. **Read section I** (thirteen questions with recommendations) and answer at least I1, I2 and I6.
- [ ] 13. **Read section J** and say "design the screens" when you want the four-screen canvas; tell Claude which tool you prefer if not Claude Design.

---

## B. Questions to answer

### Needed before the first native build

1. **App name.** "Cadence" is taken many times over on the App Store (see E4), so it needs a new name before the bundle identifier is chosen. List candidates; Claude can check store and domain collisions for you.
   > **Ten candidates, checked 3 Sept 2026** (exact or leading title matches on the US and GB App Store via the iTunes Search API, the Google Play search page, and the .app/.com registries; not a trademark search: run the pick through https://tmsearch.uspto.gov before the first store submission). Ranked; Claude's pick is the first.
   >
   > | # | Name | Says | App Store | Play | .app | .com | Notes |
   > |---|------|------|-----------|------|------|------|-------|
   > | 1 | **Oftish** | things you do often-ish; the hedge is in the name | none | none | free | free | Coined, so it is searchable and ownable. Say it "OFT-ish"; someone may read "off-ish". Reads fine in copy: "Oftish thinks it's about time." |
   > | 2 | **Dueish** | probably due | none | none | free | taken 2026 | The most on-message: "Laundry is due-ish." Sits next to the well-known reminder app *Due* in search. |
   > | 3 | **About Due** | the state a task is in | none by title | none | free | free | Two words; works as a phrase in copy ("Laundry is about due"). Same *Due* neighbour. |
   > | 4 | **About Now** | "it's about now" | none by title | none | free | taken | Plain words, low collision, low distinctiveness. |
   > | 5 | **Once in a While** | the category of task | none | none | free | taken | Four words; awkward as a sentence subject, so copy would say "the app". |
   > | 6 | **By and By** | "before long", a gentle "soon" | none by title | none | free | taken 2018 | Old-fashioned; hymn association; meaning not obvious to everyone. |
   > | 7 | **Thereabouts** | "every week or thereabouts" | none | none | taken 2026 | taken | Best-sounding single word left; no .app. |
   > | 8 | **Give or Take** | the tolerance band | none by title | *Give and Take* (unrelated) | taken 2026 | taken 2020 | Three words, domains gone. |
   > | 9 | **Ever So Often** (short: Everso) | the category of task | none by title, but *EverySo* (recurring-events tracker, 2025) and *Every So* exist | *Ever So Often* exists | free | free | Nicest phrase, boxed in by same-category neighbours. |
   > | 10 | **Perhaps** | the hedge | none by title | none | taken 2020 | taken | Reads oddly as a subject ("Perhaps is waiting"). |
   >
   > **Rejected on collisions** (each has one or more apps with that title, several in this exact category): Again (*Chores Tracker: Again*, *Again: Recurring Task Tracker*), Ago (*Ago: Last Time Tracker*), Since (*Since: Event & Habit tracker*), Lilt (*Lilt - Tasks & Habits Tracker*), Duly (*Duly: Reminders*), Time Again (*Time and Again: Track Routines*, a direct competitor), Sundry (*Sundry: Home Reminders*), Nowish, Whenish, Whenabouts, Awhile, Lately, Tend, Kept, Hum, Lull, Rondo, Rota, Oft, Ish, Spell, Reprise, Reckon, Hunch, Inkling, Roughly, Circa, Orso, Rubato, Andante, Lento, Largo, Cadenza, Wobble, Leeway, Wiggle, Psst, Ahem, Guesstimate, Duesday, Nearabouts, Betimes, Ballpark, Hamper, Sundial, Been a While. Every plain English word tried is crowded; a coined word or a phrase is the only clean ground.
   >
   > **Round two — coined and invented words, checked 11 Sept 2026.** You asked for a different direction after round one. Candidates came from four naming lenses (morphed English roots, non-English roots, metaphors from things that recur on a loose rhythm, and pure sound-first brandables); about forty were generated and **27 checked** the same way as round one. **Only four came back clean, and all four have `.com` already taken** — unsurprising for short words. Ranked:
   >
   > | # | Name | Says | App Store | Play | .app | .com | Notes |
   > |---|------|------|-----------|------|------|------|-------|
   > | 1 | **Oftin** | "often", bent one letter | none | none | free | taken 2003 | Closest in spirit to round one's Oftish and the only clean name that says what the app does. Reads as a subject ("Oftin thinks it's about time"). Risk: heard aloud, many will type "often" — a searchability cost Oftish does not have. |
   > | 2 | **Whenso** | from "whensoever" — whenever it next comes round | none | none | free | taken | Gentle and unmistakably about timing. Slightly archaic; a few will drop the h ("Wenso"). |
   > | 3 | **Nellow** | nothing — chosen for sound; soft, unhurried | none | none | free | taken | Pure brandable, so it is ownable and searchable, but it carries no meaning to help a first-time user. Rhymes with mellow, so spelling is safe on sight. |
   > | 4 | **Solsta** | a season turning on its own loose clock (from solstice) | none | none | free | taken 1998 | Clean and distinctive, but leans celestial and could read as a meditation or astrology app. |
   >
   > **Checked and rejected in round two** — store title collisions: Soonly, Whenly, Tanda, Velta, Ritma, Runda, Nimmo, Mella, Neev, Cresca, Frain, Apsa, Soonish, Tidely, Aften, Peria, Recura, Intervo. Stores clear but `.app` gone: Tiden, Whilo, Ostina, Lapso, Oftly. (Generated but not checked, as weaker on meaning or pronunciation: Yonda, Soothen, Eftsoon, Koro, Stunda, Olim, Ondo, Wenna, Vonna, Hessa, Sonna, Linna, Swynn, Proofa, Thirsa.)
   >
   > **Corrected 12 Sept, after an independent check caught an error in this paragraph.** The earlier wording here claimed Oftish was "the only candidate anywhere with both `.app` and `.com` free". That is false, and the round-one table above contradicts it. **Two candidates are fully clean** — clear on both storefronts *and* both domains free: **Oftish** and **About Due**. A third, **Ever So Often / Everso**, has both domains free but real store collisions (*EverySo*, a recurring-events tracker, and *Every So*), which is why it ranked ninth. Round two added no fully clean name: all four of its clean ones have `.com` gone.
   >
   > **So the real choice is Oftish versus About Due**, and it is a taste question, not an availability one. *Oftish* is a coined single word: ownable, searchable, distinctive, and it says the whole idea ("things you do often-ish"); its cost is that some people will read it "off-ish". *About Due* is two plain words: instantly understood, reads well in copy ("Laundry is about due"), but it is far less distinctive, harder to search for, and sits next to the well-known reminder app *Due*. Claude's pick is **Oftish** for ownability; **About Due** is the safe, plain-English alternative. If neither appeals, **Oftin** and **Whenso** from round two are clean except for `.com`.
   >
   > **Your pick** (or say "more names" for a third round in yet another direction):
   >

2. **Bundle identifier** (looks like `com.yourlastname.oftish` once B1 is picked). Claude will derive one from your surname and the name unless you say otherwise. Changing it later means everyone reinstalls. **Decided 7 Dec on the answer page by Carol:** derive it from her surname and the name (`com.tran.<name>` once B1 is picked).

### Shapes v1

3. **Your ten recurring things** you actually do, with rough frequency (e.g. "laundry ~weekly, sheets ~2 weeks, water plants ~5 days"). These become the first templates, the seed intervals, and the engine's test data.
   >

4. **Your brother's ten** (or have him fill this in).
   >

5. **Does your brother own** the template catalogue (~40 chores with a cadence and a one-line reason each), the nudge copy per tier, and the weekly dogfood diary? yes / no / partly
   >

6. **Boyfriend's phone:** brand and Android version. (Android 13+ has a runtime notification permission; Samsung/Xiaomi need a battery exemption for reliable alarms.) **Answered 7 Dec on the answer page by Carol:** "pixel 10, prob android 17".

7. **Do you and your boyfriend share Wi-Fi day to day?** (If yes, a live dev build on his phone is worth setting up next to his daily-use build.)
   > yes

8. **Default check-in time 9:00 — right?** Should weekends nudge at all?
   > *Reframed 3 Sept (I7): the better question is "when do you usually get to chores? Mornings / Evenings / Weekends".*

9. **How many tasks do you each expect to keep?** 10 / 40 / 100+. Above ~40, the Tasks screen needs search. **Answered 7 Dec on the answer page by Carol:** about 40, right at that line; whether Tasks gets search in v1 is K3.

10. **Should "Not yet" say out loud that it stretched the estimate** ("allowing 15% longer"), or keep that behind "Show the numbers"?
    > *Recommended 3 Sept (I6): say it in time units ("waiting about 2 days longer"); percentages stay behind Show the numbers.*

11. **"Done earlier" at day granularity** (stored at noon) — fine, or do you want "yesterday evening"?
    > *Recommended 3 Sept: day granularity is fine; "Earlier today" is stored an hour before now, never in the future.*

12. **Sub-daily tasks** (medication twice a day) are out of v1 because the session clustering makes them wrong. Any objection?
    > hm so you're saying we don't need this for v1 mvp?
    > *Claude, 3 Sept: yes, out of v1 on purpose, and probably for good. The engine merges completions logged within one session window into a single "doing", so a twice-a-day medication would be learned as once a day and nudged wrong. Fixed-time medication reminders are a different product (the phone's Clock app and Medisafe do them well). If a tester asks, it would come back as a fixed "times per day" mode, not through learning; FUTURE.md §3 has it as rejected with that reason.*

13. **Diagnostics exports.** OK to exchange raw exports (every completion timestamp) between the three of you during dogfood?
    > okay! would it be better to set up accounts & a backend with secure auth before implementing this though, or do you think i should just do manual for research purposes firsrt
    > *Claude, 3 Sept: manual, and keep it manual through dogfood. Accounts and a backend are the whole of FUTURE.md §1: weeks of work, a security surface, and against principle 7 (no server, no accounts). Three people sending a JSON file by AirDrop or WhatsApp costs nothing and is all the research needs. The import-side rules (schema, size cap, no non-finite numbers, one transaction) are already in GUIDELINES §2, so a hand-shared file is safe to load.*

### Team and logistics

14. **How often do you and your brother meet in person?** (Decides whether any free iPhone option beyond Expo Go demos is realistic before paying Apple.)
    > like a couple times a year, we don't live in the same city

15. **Whose name goes on the Apple Developer account** when the time comes? (Individual enrollment is fastest; it becomes the App Store publisher identity.)
    > me (Carol Tran)

16. **Household tool or a business?** (Sets when the $99 gets paid and whether the App Store is ever a goal.)
    > currently a household tool

### Sharing (v2 planning only, no rush)

17. **A household is:** two partners, or several roommates with rotation?
    >they get the choice, is that ok
    > *Claude, 3 Sept: yes. A household is a group; partners versus roommates only changes the defaults (a rota on or off), which can be a per-group setting. It is v2 either way and changes nothing in v1. Recorded in FUTURE.md §1.*

18. **One shared list for everyone, or per-task sharing** (some tasks mine, some ours)?
    > oooh not a bad idea, how abt give options for groups vs individual and be able to allow multiple owners? idk if each owner needs to sign off first before its truly complete though. maybe thats a setting on the item/shared list
    > *Claude, 3 Sept: good, and it fits the data model: a shared task's completions union into one log, so the task learns the household's cadence whoever did it, and "who" is metadata on the completion. Groups versus individual, and several owners per task, are per-task ownership (v2). "Everyone signs off before it counts" is a different shape (a per-person checklist inside one task); worth having as a per-task or per-list setting, off by default, because it turns a one-tap log into a wait. Both recorded in FUTURE.md §1.*

### Licence and ownership (decide before anything public or paid)

19. **Licence and ownership** (added 3 Sept; no decision needed while the repo is private and B16 says "household tool"; decide before the repo goes public, a non-founder contributes code, or the app is ever sold). The LICENSE file is deliberately "all rights reserved" and grants nothing, which keeps every option open. When the moment comes, the choice is what strangers may do with the code: nothing without asking (keep the file as is, even on a public repo); anything with credit (MIT, what nearly all our dependencies use; the default for hobby and portfolio work); anything but their changes must be shared back (GPL-3.0: lets anyone ship a free clone and has caused App Store friction, so a poor fit if you might charge). Checked 3 Sept: the production dependency tree (588 packages) is entirely permissive (MIT, ISC, BSD, Apache; two MPL-2.0 in the build-time CSS tool `lightningcss`; `node-forge` dual-licensed, taken as BSD). Nothing copyleft reaches the shipped app, so nothing forces the choice; the one standing obligation is keeping their copyright notices, which means an "Open-source licences" screen in Settings before a store release (not for testers). Separate from the licence and more important: your brother co-owns work in this repo (templates, aliases, copy), and between founders that is settled by a written agreement, not a licence file. Recommendation: leave LICENSE alone; before money changes hands or anything goes public, write a one-paragraph note between the two of you on who owns what and what happens if one of you steps away; if it ever goes public as a hobby, MIT.
    > 

---

## C. Feature ideas — yours

The backlog in the brief came from a design panel. The best ideas usually come from the people who'll use the app. Some prompts:

- What do you each **forget** that isn't a chore? (prescription refills, contact lenses, pet flea meds, car registration, calling someone, fertilizing plants, computer backups, renewing things)
    > i mean, does it have to be a known chore? vs a to do item? is this a question bc you're not sure about it?
    > *Claude, 3 Sept: no, it does not have to be a chore. The app is a real to-do list, and one-off items with a due date are in v1 (engine-spec §1, kind 'one-off'). The prompt was not doubt: it asks for your real recurring non-chore things (refills, calls, renewals) because those have no physical cue, which is where a learned nudge earns the most (GUIDELINES §1.11), and your list becomes the first templates and the engine's test data.*
- Is there anything you'd want the app to do **the moment you finish a task** (e.g. offer "buy more filters" as a to-do)?
- Is there a rhythm you'd want it to **notice for you** that you'd never set up yourself?
    > yes, maybe either 2 weeks or a month?
    > *Claude, 3 Sept: that is exactly the range the engine learns from the log alone, with no setup (anything from a few days to a few months). Noted.*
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
4. **Tasks grouped by Area, collapsible.** Kitchen / Yard / Car / Me, each group collapsed with a count, recurring tasks inside sorted by next nudge. Areas are already in v1 after your decision.
5. **A "focus" toggle** that hides everything except what's due today, app-wide.
6. **Something else** — describe it.

Your pick and any notes:
> **Decided 2 Sept (in chat, via G2): options 1 + 2 + 4 together,** plus one "Next up: plants, around Thursday" line under "All caught up" so the resting state never looks dead. Today's "Now" shows at most three rows (top by due score) and "and N more"; "Coming up" is a count that expands; Tasks is grouped by Area, each group collapsed with a count and sorted by next due. Option 3 stays as designed (recurring tasks appear on Today only when due).
> hm, but it's still easy to be able to see the full list of upcoming stuff right?
> *Claude, 3 Sept: yes. "Coming up · 4" expands in place to the full list in due order, and Tasks holds the whole inventory grouped by Area with each group one tap from expanded. What was decided is only what Today shows at rest, not what you can reach.*

### D-dup. Duplicate tasks under different names (decided 1 Sept; "D2" is reserved for the brief's persistence decision) ("do laundry" vs "wash and fold clothes")

If two tasks are really the same chore, each one sees only half the completions and learns a cadence about twice as long as the truth, and a Done on one leaves the other still nudging. So duplicates are not cosmetic; they corrupt the learning. Options:

1. **Suggest at creation** (recommended). As you type a name, match it against your existing tasks and the template library's aliases (laundry = wash clothes = washing = wash and fold). Show "Same as *Wash and fold clothes*?" with **It's the same** (opens that task, or logs a Done if that is what you meant) and **Different** (creates a new task). No AI, works offline.
2. **Merge later.** In Edit, a "Merge into…" action that unions the two completion logs (safe because the log is append-only) and keeps one name. The merged task learns from the combined history.
3. **Do nothing** and rely on people noticing. Cheapest, and the failure is silent.

Recommendation: 1 and 2 together, both small. The template library gets an alias list per entry (your brother can own that too).

Your pick and notes (e.g. should the suggestion be automatic or only on request?):
> **Decided 1 Sept (in chat):** automatic, but as a quiet inline hint under the name field ("Looks like *Wash and fold clothes* — tap to use it"): at most one suggestion, never a dialog, Save works regardless. Merge lives in Edit. Alias lists are authored data shipped with the template library (brother's deliverable) plus plain word matching; no AI at runtime.
> question, would incorporating machine learning or AI be a better move? or is that too expensive? i'd rather stay cheap/as free as possible
> *Claude, 3 Sept: no, and cheap wins here. Matching "do laundry" to "wash and fold" needs a handful of authored aliases plus plain word matching: free, offline, explainable. Cloud AI costs per call, needs a server and a network, and breaks the works-on-a-plane and privacy rules (GUIDELINES §1.7); an on-device model adds tens of megabytes and battery for a marginal gain on a forty-entry catalogue. The engine's own learning is statistics on your log, not ML, and stays free. If dogfood shows duplicates slipping past the aliases, that is measurable from the exports, and the upgrade is parked as a later item in FUTURE.md §3.*

---

## E. Comparison with the Gemini conversation (and the real market)

Source: your Gemini chat in `.claude/docs/research/gemini-chat-2026-08.md`, plus a live web sweep of about thirty apps and an adversarial pass that tried to knock down every "this is unique" claim. The verdict is more sobering than the Gemini chat alone would suggest, and you should read it before the first native build.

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

## G. Questions from the 2 Sept review

The review found no engine bug (all 33 spec scenarios recompute correctly, 100% line and branch coverage, every hostile input handled) but it did find the forks below. Recommended option first. Answer here or in chat.

### G1. What does Snooze teach the engine? (changes the engine)

The brief's notification table says **Snooze = "yes, but not now"** (no lesson; just ask again) and **Not yet = "you're early"** (+15% stretch). The spec and the code stretch on *both*. Simulated: a person who snoozes one day every cycle and then completes from the snoozed nudge drifts a weekly estimate from 7 days to 8.05 after 7 cycles, 9.26 after 14 and 10.75 after 24. With a non-teaching snooze it stays at exactly 7.

1. **Snooze does not teach; only Not yet does** (recommended: it is what the brief promises, and the snooze presets are "later today / tomorrow / this weekend", i.e. convenience, not evidence). Engine change: `'snooze'` stops incrementing `snoozesSinceCompletion`; spec §4.4/§4.8 and about ten tests change.
2. **Keep the engine; change the brief.** Snooze counts as "not yet". Simpler code, but a habitual snoozer's estimate keeps growing.
3. **Snooze teaches less** (say 5% instead of 15%). A second tunable; only if 1 feels too blunt after dogfood.

> **Decided 2 Sept (in chat): option 1.** Applied the same day: `applyNudgeAction('snooze')` no longer touches the counter; the counter is now `notYetSinceCompletion`, the tunable `stretchPerNotYet`, and the action `'notYet'` (was `'dismiss'`, renamed so nobody wires it to a swiped-away notification). Spec §1, §4.4, §4.8, §4.9 and test 33 updated; the brief's engine section updated to match.

### G2. Section D (keeping the list from feeling overwhelming) — still unanswered

Recommended: **1 + 2 + 4 together.** Cap Today's "Now" at three rows with "and N more"; show "Coming up" as a count that expands; group Tasks by Area, collapsed with counts. Plus one line under "All caught up" ("Next up: plants, around Thursday") so the resting state does not look dead.

> **Decided 2 Sept (in chat): 1 + 2 + 4 plus the "Next up" line.** Recorded under D and in the brief's Screens table.

### G3. Which tier do these belong in? (the documents disagree)

The roadmap puts the three-per-morning cap, the digest and the snooze picker in **v1.1**; decision D4, the Notifications section, the backlog table and GUIDELINES put the cap, digest and interval-relative snooze presets in **v1**.

1. **All three in v1** (recommended: the cap is what makes "at most three reminders a day" true from the first build, and the snooze presets are one sheet).
2. **Cap and digest in v1, snooze picker in v1.1** (a single "Snooze until next check-in" button in v1).
3. **All three in v1.1** as the roadmap says; v1 ships without the cap (a trip could produce a burst).

> **Decided 2 Sept (in chat): option 1, all three in v1.** The brief's roadmap now says so.

### G4. May Claude do the tooling clean-up now, before the data layer?

Type-check is red (TypeScript 6 no longer auto-includes `@types/*`, and the CSS imports have no declarations), lint has one error and 42 warnings, the LICENSE is Expo's, the app is still the "Welcome to Expo" template, and `.claude/review.md` was a raw chat transcript (moved to `docs/research/`). None of it changes product behaviour.

1. **Yes, all of it** (recommended): fix `tsconfig` (`"types": ["jest", "node"]` + a CSS module declaration), add `typecheck`/`lint` scripts, fix or delete the template hook, fix the fast-check imports, delete the Explore tab and template assets/components, replace the LICENSE with yours, add `engines`, keep `theme.ts` and the themed components as the base.
2. **Only the type-check and lint fixes**; leave the template screens until the real ones replace them.
3. **Not yet**; do it inside the v1 work.

> **Decided 2 Sept (in chat): option 1.** Done the same day: `tsconfig` types, `src/types/css.d.ts`, `typecheck` and `check` scripts, `engines`, the web colour-scheme hook rewritten, fast-check imported as a namespace, the Explore tab and every template component/asset/script deleted, placeholder Today and Tasks screens with native-tab icons, LICENSE replaced (no license granted yet; pick one before any public release).

### G5. Smaller items (answer if you have an opinion) — decided 7 Dec on the answer page by Carol: backtest harness first in v1, RangeError on a non-finite `now`, and `nudge_ratings` in migration 001, all as recommended; applied 7 Dec: engine-spec §5, GUIDELINES §2 and the brief. The name item is B1.

- **Backtest harness.** The brief lists "a backtest harness that replays any exported log" as a v0 exit criterion; it does not exist. Recommended: build it as the first piece of v1 (engine-only, ~2 h) because it is also the Stats screen's prediction-error metric. Alternative: move it to v1.1 explicitly.
- **Name.** B1 is still empty. Recommended: Claude brainstorms 10 candidates with App Store and domain checks in the next session; the working title stays in `app.json` until then and must be replaced before the first EAS build (the `slug` and `scheme` are as sticky as the bundle id).
- **Non-finite `now`.** The engine does not validate `now`; NaN propagates. Recommended: throw a `RangeError`, one line plus one test.
- **Where the D7 ratings live.** The schema in the brief has no table for the dogfood "early / on time / late" ratings that the laundry-moment metric needs. Recommended: a `nudge_ratings` append-only table in migration 001.

---

## H. Things to keep in view (from the 2 Sept review)

### H1. Security and privacy, state on 2 Sept; alerts re-triaged 7 Dec

**8 Dec update (K6):** `decode-uri-component` is now the patched 0.5.1, vendored as CommonJS in `vendor/decode-uri-component/` (the denial-of-service is gone: a 3 KB malformed URL took 33 s on 0.2.2 and about 1 ms now). The "safe only without deep-link handlers" caveat below no longer applies to this package, though deep links still deserve a security review when they come.

Nobody can promise zero issues, but the surface is small: no server, no accounts, no network calls, no analytics. Checked: no secrets in tracked files; keystores, certificates and env files are gitignored; `npm audit` reports 14 moderate findings in two transitive chains, whose only offered "fix" downgrades Expo by eleven major versions (`npm audit fix --force --dry-run` says "Updating expo to 46.0.21"). **Corrected 11 Sept:** the two chains are *not* the same kind of problem, and the earlier wording here ("all transitive inside Expo's build tooling") was wrong about one of them. `@expo/config-plugins` → `xcode` → `uuid` is build tooling only and never runs on a phone. `expo-router` → `query-string` → `decode-uri-component` **ships inside the app bundle**: `expo-router` is a runtime dependency and the app's entry point, and it uses `query-string` for URL parsing. It is still safe to leave open, but for a different reason than "the code isn't there": v1 registers no deep-link handlers and parses no untrusted URL, so nothing reaches the vulnerable path. **If deep-link logging is ever built (FUTURE.md §5), re-examine this alert first.** **Do not run `npm audit fix --force`.** The standing rules (parameterized SQL, strict import validation, no deep links in v1, lock-screen previews, Android backup decision, deliberate diagnostics sharing, Dependabot, scrub personal details before anything public) are now in `GUIDELINES.md` §2 "Security and privacy". Dependabot alerts and security updates are on for the GitHub repo. **7 Dec:** it shows sixteen open alerts (1 critical, 4 high, 8 moderate, 3 low). The triage, `.claude/docs/research/dependabot-triage-2026-12-07.md`, found `decode-uri-component` is still the only one that reaches the app; the other fifteen, the critical `shell-quote` included, are build, dev-server or test tooling. K1 (decided 7 Dec) fixed twelve of them, and three `npm audit` findings Dependabot never listed, with a lockfile update; the four Expo pins wait for Expo.

### H2. Snooze: the known failure mode and its tripwire

Decision G1 (snooze teaches nothing) is right for v1. The one case it gets wrong: a person whose true rhythm is nine days, who snoozes two days every cycle and taps **Done on the snoozed notification**, teaches the engine nothing forever, because Done-from-a-nudge confirms the schedule (the recorded gap is 7 d every time). Mitigations in v1, both cheap: put **Not yet** first on the snoozed notification and in the snooze sheet, so the teaching path is the obvious one; and count, in the diagnostics export, nudge-driven completions that came from a snoozed nudge whose snooze was longer than a quarter of the task's interval. **Tripwire:** if that share passes a quarter of nudge-driven completions over 30 days, revisit with "long snoozes credit the completion at the snoozed time" (short snoozes must never do this, or the anti-ratchet guard is lost).

### H3. Decisions to watch, not reopen

- **D9 (no fixed schedules) is the likeliest to bite.** A weekly task done Tuesday morning gets its ideal nudge Tuesday afternoon, which the check-in slot snaps to Wednesday 9:00: useless for bins collected Tuesday. The planned outs are chore-day snapping (v1.1) and the lock-cadence flag; expect to add the flag during dogfood, and note which tasks asked for it.
- **Android home-screen widget:** native code, Android only, one developer. Treat it as "v1 if time allows, otherwise v1.1"; it stays last in the build order.
- Everything else (D1–D8, G1–G4, D) stands.

### H4. Other things to consider before and during v1

- **Time zones and travel** move the 9:00 check-in; the engine is epoch-only, the scheduler must resolve "next 9:00" in the phone's current zone at scheduling time.
- **Android battery management** can delay inexact alarms by hours; acceptable at day granularity, but Samsung/Xiaomi may need the one-time exemption (B6).
- **The phone is the only copy** until v2: export and import must exist before anyone relies on the app, and the export round-trip gets its own test.
- **Free-signed iPhone builds stop opening after seven days** but keep their data; re-sign from the Mac before the weekend it expires.
- **Your brother's deliverables need a file format he can edit** (templates, aliases, per-tier copy): decide in v1 whether that is a JSON file in the repo or a TypeScript module; JSON is friendlier to a non-developer.
- **Test notifications on real phones early**, especially the killed-app Done case (D3) and the Android 13 permission prompt (channels must exist first).
- **The D7 ratings need a table** (`nudge_ratings`, append-only) in migration 001; the brief's schema does not list it (G5).
- **Multi-agent review runs count against a daily session limit** that resets early morning; schedule big runs at the start of a day.
- **Before anything public or paid:** the licence choice and the founders' ownership note (B19), an "Open-source licences" screen for the dependencies' notices, and scrubbing the founders' names and phones from `.claude/` (H1).

### H5. Rerun the multi-agent review?

Yes, targeted, after the commit: an independent refute-by-default pass over the 2 Sept findings (one reviewer found and verified them inline), a check of the snooze change and renames, and a design review of the scheduler before it is coded (the fold rules in engine-spec §7 came from one simulation). About ten agents, in the background. Say "rerun the review".

---

### H6. Added by the 3 Sept re-review

- **Not-yet slowness tripwire.** The flat 15% stretch is slow and forgotten when the eventual completion is an outlier: a person twice as slow as the estimate who says "not yet" to every nudge gets about 25 unwanted nudges before the median moves, and five explicit not-yets leave no trace if the realized gap is an outlier. Do not change the estimator now. In the diagnostics export count not-yets per completed cycle and cycles that ended quiet; if the median cycle has two or more not-yets after 30 days, promote "proper censoring" (FUTURE.md) from v2 to v1.1.
- **DST and time zones belong to the scheduler, and its tests.** Rungs must be snapped independently with calendar arithmetic in the phone's current zone (never fire time + N days in epoch ms: Friday 12 March 2027 09:00 EST + 3 days is Monday 10:00 EDT), the zone offset persisted with the plan and the plan rebuilt on foreground when it differs, and the scheduler tests pinned to a fixed zone with rungs straddling both DST edges and a zone change between runs. The copy "never at night" needs "in the time zone you scheduled them in".
- **The verifier for this re-review ran out of session budget once.** *Resolved:* it was re-run and its verdicts are in `.claude/docs/research/rereview-2026-09-03.md` under "Verifier verdicts (33 of 39 confirmed by reproduction)" — all 39 findings carry one, 33 marked CONFIRMED and 6 marked lowercase "not confirmed" (#5, #25, #30, #31, #34, #36). Nothing is outstanding from that run. **Audited 11 Sept:** every background run this project has ever started was checked. Four were interrupted by session limits: this verifier (re-run, complete); the 2 Sept whole-repo review, all eleven agents lost but the work redone by hand and then superseded by this re-review; the 11 Sept name round, one of four generators lost and since finished (B1 round two); and a 4 Sept run about Claude Code skills documentation, which belongs to the `my-claude-skills` repo, not this one. Nothing in CadenceApp is left hanging. Likewise the three mutants that survived the 3 Sept mutation testing (M4 "not yet" silently dropping a pending snooze, M5 the skip-exclusion boundary, M6 negative persisted counters) were all closed the same day by tests still present in `feedback-and-actions.test.ts`, `skip-and-edge-cases.test.ts` and `tuning-and-hygiene.test.ts`; the summary paragraphs in the findings file still say "three SURVIVE" because that file is a dated record and is not rewritten. (Checked 11 Sept.)

## I. Questions from the 3 Sept re-review

**Headline, if you read nothing else.** The engine is sound and the documents now agree with it, but three things are humanly wrong in the wiring around it: (1) a Done from the Today row the evening after a morning nudge is treated as self-initiated, so the drift the engine was built to prevent comes back: 7 days becomes 11 over 24 weeks (I1; an app rule, no engine change); (2) laundry done in two sittings, Saturday and Sunday, collapses the merge window and the engine learns "every 3.5 days", per-load logging learns "every 0.83 days", and a new task's first weekend yields "Probably time for laundry" on day 5 (I2; an engine rule, the one real engine weakness found); (3) "Not yet" reads as "not now" but teaches "too early", and a habitual mis-tap moves a Saturday chore to the following Wednesday within 14 weeks (I6; the labels). Everything else below is a default or a delivery path. Verifier tally: 33 of 39 findings reproduced; the six it did not confirm are marked in the headings.

A fresh four-lens adversarial pass (document consistency, engine and tests after the rename, how the engine behaves in fourteen realistic multi-week scenarios, and product/UX realism from a skeptical user-researcher's seat). Result: no engine bug under the spec; the docs are consistent with the code; the doc contradictions it found (stale "dismiss" wording, the 36-event trim, tiers for Stats and the lock flag, the D2 name clash, the branch name, "32 scenarios") were fixed the same day. What remains are wiring and default choices that only you can settle. **Nothing here reopens D1–D9, G1–G4 or D.** "All as recommended" is a valid one-line answer; the simulation numbers are in the findings file if you want them (`.claude/docs/research/rereview-2026-09-03.md`).

### I1. Which completions count as "from a nudge"? (app contract, no engine change) — decided 7 Dec on the answer page by Carol: as recommended; applied 7 Dec: engine-spec §4.7 and the brief.
The spec credited only notification-button and in-app-banner completions at the expected-due instant. But Done on the 9:00 notification opens the app (D3), and at 9:00 the laundry is not done; the realistic completion is the Today-row tap at 19:00, which the spec classed as self-initiated. Simulated: weekly task, nudge at 9:00, Done from the row 10 h later, every cycle → 7 d becomes 8 d after 7 cycles, 10 d after 14, 11 d after 24. Built with `completionFromNudge` instead, the same taps hold 7.00 d for 24 cycles.
- **Recommended: by state.** Any Done on a recurring task whose current cycle has a delivered nudge (or is due), landing before the next check-in, is credited at expected-due, whichever button or row was tapped; only a Done before expected-due with no nudge this cycle, and backdated completions, are plain. The spec §4.7 already says this as "recommended, confirm".
- Alternative: keep "by surface" and accept the drift.

### I2. Clustering when a doing spans two days or is logged per load (engine change; the panel's rule) — decided 7 Dec on the answer page by Carol: as recommended; applied 7 Dec: engine-spec §4.1 and the brief; not yet built, and three details it needs are K2.
The merge window is 15% of the *median* raw gap, so once half the raw gaps are intra-doing (Saturday load + Sunday load, every week) the median collapses and the window floors at 4 h. Measured: laundry every Saturday 10:00 and Sunday 11:00 for 12 weeks → 24 sessions, interval **3.5 days**; three loads per weekend → **0.83 days**; a monthly chore double-logged 20 h apart every month → **15 days** (half the truth; the verifier corrected the lens's 0.83 d figure). A seeded task's very first weekend (three loads) yields a bogus 21 h gap and "Probably time for laundry" on day 5. This is the brief's north-star chore.
- **Recommended:** derive the window from the **75th percentile** of raw gaps instead of the median, and when there are fewer than four raw gaps derive it from the seed (15% of the seed, clamped) so the first weekend stays one doing. Prototype numbers: 20 h weekend → 6.17 d, three loads → 5.96 d, monthly double-log → 29.17 d, with no change to single weekly, weekly with a 42 d lapse, every-2-days, daily, or the 12 h medication case. Still misses a 25 h Saturday/Sunday pair (above the 24 h ceiling): also consider a 36 h ceiling for tasks whose estimate is a week or more. Pin with tests "two-sitting weekend for 12 weeks", "three loads per weekend", "monthly double-logged every month", "first weekend, three loads, seed 7 d".
- Alternative: keep the rule and tell people "tap once per wash day" in the laundry template.

### I3. A category-wrong seed fades too slowly on slow chores (engine, one tunable) — decided 7 Dec on the answer page by Carol: as recommended; applied 7 Dec: engine-spec §2 and §4.3 (new tunable `seedTrustRatio` 2.5) and the brief; not yet built.
Seed "weekly" for a truly quarterly chore, Not yet to every nudge, Done from the list at day 90: five false nudges per cycle for two cycles, the estimate still 7 d after cycle 1, 36 d after cycle 2, 62 d after a year, tone "confident" while the truth is 90 d. Reverse (template "3 months", truth 6 weeks): every nudge lands after the cue for five cycles.
- **Recommended:** once at least one real gap exists, drop the seed from the interval blend when the median and the seed disagree by more than 2.5× either way (new tunable `seedTrustRatio`), keeping the spread prior; plus a Why-card hint after the first disagreeing gap: "Looks more like every ~3 months. Update the guess?" (one tap, no dialog).

### I4. Daily and two-day tasks under a single 9:00 slot (scheduler rule; D1 stands) — decided 7 Dec on the answer page by Carol: as recommended; applied 7 Dec: GUIDELINES §2, engine-spec §7 and the brief.
Forward snapping halves their nudge rate: a daily task done at 09:30 has its nudge point at +25.2 h, the next 09:00 slot is +47.5 h, so it is nudged every other day; every-2-days plants become every third day. Weekly tasks are unaffected.
- **Recommended:** let the snap pull back to the earliest slot at or after expected-due minus half the tolerance (the span the engine already treats as "due"); for a daily task that is the same morning; for Saturday laundry it becomes Saturday 09:00, which is what "Laundry day" should mean anyway.
- Alternative: pure forward snapping, and the create screen says daily tasks are reminded the morning after.

### I5. Seasonal skips and pause/resume (actions layer + spec §7) — decided 7 Dec on the answer page by Carol: as recommended (after first marking it Discuss); applied 7 Dec: engine-spec skip addendum, GUIDELINES §2 and the brief.
Skip is per cycle: a weekly lawn task skipped from every nudge through a winter costs 25 nudges and 25 skips, each counting against the morning cap. Pause exists in the backlog but nothing says what the engine sees on resume: without a skip written at resume, the spring anchor is the October mow, the task is instantly "nudge now", and History shows "180 d after previous".
- **Recommended:** after the second consecutive skip, one inline hint "Pause until spring?" (never a dialog); on resume write a skip event at the resume instant so the anchor restarts and the paused gap is excluded by the existing rule; a scheduler test "paused tasks register nothing; resume anchors at resume".

### I6. The button labels: "Not yet" reads as "not now" but teaches "too early"
In plain English "Not yet" and "yes, but not now" are the same sentence. Simulated: your boyfriend taps Not yet at the Tuesday 9:00 nudge meaning "not now", does the chore Saturday from the re-nudge, every week → 7 d drifts to 8.05 after 7 cycles, 9.26 after 14, 10.75 after 24; the nudge moves from Saturday to the following Wednesday. These are the exact numbers G1 used to reject a teaching snooze. H2's "Not yet first on the snoozed notification" makes the mis-tap the default.
- **Recommended:** rename the buttons to what they mean: **"Too soon"** (teaches) and **"Later"** (snooze); keep `notYet` as the internal name; test the labels on five people with a lock-screen mockup before wiring them (I11); reverse the H2 ordering (Later first) once the labels are unambiguous. This also answers B10: the Why card says "you said too soon twice, so Cadence is waiting about 2 days longer", percentages behind Show the numbers.
>

### I7. The 9:00 default, and what Snooze means on the notification (reframes B8; the verifier notes the daily-snoozer behaviour is by design per spec §4.7–4.8, so this is a framing question, not a defect) — decided 7 Dec on the answer page by Carol: as recommended (the first-run chore-time chip, chore-day snapping pulled from v1.1 into v1, and a task-relative Snooze); applied 7 Dec: the brief and FUTURE.md.
At 9:00 on a weekday nobody has done the laundry, so the truthful reply is always "later". Simulated: snoozing "until next check-in" every morning fires on days 8, 9, 10, 11, 12 (five in five days) while ignoring the same nudge fires on days 8, 9, 11: the engaged user is nagged more than the ignorer. The templates are home chores that happen evenings and weekends.
- **Recommended, keeping one slot (D1):** (a) ask at first run, one chip row: "When do you usually get to chores? Mornings / Evenings / Weekends" → 9:00, 18:30, or Saturday 10:00 with chore-day snapping (pull "chore days" from v1.1 into v1; it is a few lines in the scheduler); (b) make the notification's single Snooze task-relative by default (weekly or slower: this weekend; daily: tonight) instead of "next check-in".

### I8. The Android widget contradicts D3 and the no-deep-links rule — decided 7 Dec on the answer page by Carol: as recommended; applied 7 Dec: the brief and FUTURE.md.
A widget tap on a killed app may be the same background path D3 rejected for Done (the verifier could not confirm the equivalence: Android widget click handlers run as headless tasks, and a launcher intent is not the URL-scheme handler GUIDELINES forbids), so a spike decides; H3 already makes the widget "if time allows".
- **Recommended:** if a v1 widget ships at all, it is display-only (next three due tasks) and a tap opens the app to Today via the launcher intent; tap-to-log moves to the v1.1 spike next to silent Done.

### I9. "Still on your list?" cannot reach anyone as "digest only" — decided 7 Dec on the answer page by Carol: as recommended; applied 7 Dec: the brief.
The digest exists only when four or more nudges collide; a person with two unseeded tasks and a couple of one-offs never sees one, and the weekly catch-all fires only after seven days without opening the app.
- **Recommended:** append "Still on your list? Call mum" to any digest that fires and to the weekly catch-all text, and allow one low-priority individual "Still on your list?" notification per task per week (counts toward the cap of three, trimmed first). Its Done carries no credit (kind 'none' has no expected due).

### I10. First-run chips and the first morning — decided 7 Dec on the answer page by Carol: as recommended; applied 7 Dec: the brief.
"About a month ago" on four ordinary templates makes every one of them overdue, so the brother's first ever notification is the buttonless digest; "About a week ago" already makes a 5-day plant overdue; and there is nothing between "Yesterday" and "About a week ago" although most 5–7-day chores were last done two to four days ago.
- **Recommended:** add "A few days ago" (3 d), rename Skip to "Can't remember"; if more than three picks are already due, say so on the last onboarding step ("Three of these are due now; they're on Today") and register only the top three by due score that first morning so the first notification has buttons. Mock this screen before building it.

### I11. Learn before building: who does what, and when (a methodology recommendation, not a defect; the verifier notes dogfood-first was your explicit choice)
Every risk test in E6 starts on day 14 or 30 of dogfood, after 80–115 hours of v1, and the brother's only exposure is Expo Go demos. The engine already exists and is pure, so most of this can start now.
1. **Wizard-of-Oz, 14 days:** your brother and boyfriend each give six chores with "last done"; you run `getSchedule` daily from a 20-line Jest script and send the copy-table text by WhatsApp at the chosen hour; they reply done / too soon / later or nothing. Ten minutes a day for you, one for them. Measures welcome rate, what people reply at 9:00 versus 19:00, and whether the buttons are understood.
2. **Lock-screen comprehension test:** five people outside the household, ten minutes each, shown the notification rows as lock-screen mockups: "what would you tap, what do you think happens next?" Settles I6 and B10.
3. **Ten-chore interview** (B3/B4) extended to three friends each, adding "how do you notice it is due?" Cue-less chores become templates; the guesses become the day-30 drift baseline for E6 risk 1.
4. **SinceWhen and CycleTap in parallel** (A6) for all three of you for two weeks with a one-line diary per nudge.
5. **A log-only week:** Add / Today / Done in Expo Go, no notifications, for your boyfriend; replay the log through the backtest harness afterwards. Answers E6 risk 3 before the scheduler exists.
- **Recommended:** 1, 2 and 4 before the scheduler is coded; put dates in section A.
>

### I12. Areas collapsed by default, and Bulk log (keeps D; changes only a default; the verifier notes this restates decided items, so ignore it if you are happy with the current choice) — decided 7 Dec on the answer page by Carol: as recommended; applied 7 Dec: the brief and FUTURE.md.
With eight tasks in four areas, Tasks would open as four headers with counts and no task names. Bulk log duplicates what Today's row circles already do (five taps, with undo); the one thing they cannot do is "did all of these yesterday".
- **Recommended:** groups expanded until a group exceeds six tasks or the list exceeds twenty, remembering each collapse; replace Bulk log with a long-press on Today → "Log several as done earlier…" only if the log-only week shows backdated batches, otherwise move it to v1.1 in FUTURE.md.

### I13. The row due-score bar — decided 7 Dec on the answer page by Carol: as recommended (rows carry the status line only until the Today mockup decides); applied 7 Dec: the brief.
The detail meter gets ticks precisely because the number is not progress, but the row bar has none: it is half full when a task is due, exactly full the morning the nudge fires (reads as "100%, overdue"), and a neglected plant scores 14.8.
- **Recommended:** decide after the Today mockup; until then rows carry the status line only. If the bar ships, draw it only from a score of 0.5, clamp at 1.0 with a colour change past it, and one "typical" tick.

## J. UX and design: how we will know people like it, and what to mock (3 Sept)

You asked how anyone can tell whether a human will appreciate the features, what UI/UX to design, whether you should work on it, and whether Claude Design is required.

**How we will know.** Nobody can know in advance; the plan is cheap bets and measurement, in three layers. (1) Before code: four mocked screens and one fake lock-screen notification shown to your brother and boyfriend with a single instruction, "talk me through what you would tap," counting the confusions; a week each on SinceWhen or CycleTap to feel what a learned reminder is like; and the five cheap tests in I11. (2) During v1: the on-device metrics already designed (laundry-moment rate, false-nudge rate, time-to-log, the early / on-time / late rating) and a one-line weekly diary. (3) The honest tell: whether anyone is still logging in week three. Retention beats opinions; people ask for features and then do not use them.

**What to design.** The brief specifies every screen's contents; the visual layer does not exist yet. Four screens deserve a mockup before code:
1. **Today**, at rest ("All caught up" with the "Next up" line) and with three nudges plus "and N more"; the row bar question (I13) gets decided here.
2. **The notification itself**, on iPhone and Android, including the digest: label comprehension is the product (I6).
3. **Task detail** with the "Why this timing" card and the due meter: the trust screen; the sentence generator needs real numbers on a card first.
4. **First run**: the chip wording and count decide day two (I10).

Everything else (Tasks list, Add/Edit form, Log sheet, History, Settings, the snooze sheet) is stock lists and forms: build straight in Expo on the placeholder tabs and iterate on a phone.

**Your part.** Yes, please. Your taste and your brother's copy are exactly what the design is missing. Proposal: Claude drafts two or three variants of each of the four screens on one canvas; you two pick and annotate; Claude builds the winners. Then the ten-minute lock-screen test with five people outside the household settles the button labels before they are wired.

**Tools.** Claude Design is not required. It is the fastest way to get phone-shaped screens your brother can react to without a Mac or a build, and it gives an editable canvas you can tweak by hand and export as PNG or PDF. Figma works if you already know it; so does pen and paper photographed. Either way the mockups are disposable; the real screens are built in Expo.

Your answers (tool of choice; who reviews; anything you want to sketch yourself first):
>

## K. Questions from the 7 Dec run (answer on the answer page)

**Headline, if nothing else gets read.** Three questions, all on the answer page: how to clear the sixteen Dependabot alerts (K1; nothing new reaches the app), three details the I2 merge window needs before it can be built (K2), and whether Tasks gets search now that you expect about 40 tasks (K3).

### K1. How to clear the 16 Dependabot alerts — decided 7 Dec in chat by Carol: option 1, done as one local `npm update` rather than merging the pull requests; applied 7 Dec (see below)
On 7 Dec GitHub showed sixteen open alerts (1 critical, 4 high, 8 moderate, 3 low), all in packages that Expo and its tools pull in. Only `decode-uri-component` reaches the app (known since 3 Sept, H1); the critical `shell-quote` sits inside the desktop React DevTools app, and the rest are the Expo CLI and dev server, config plugins, ESLint and Jest. Twelve are fixed by versions the existing ranges already allow; four (`zod`, `glob`, `uuid`, `decode-uri-component`) need Expo to change its own pins. **Dependabot has already opened pull requests** for most of this: #1, #2, #3 and #5 (brace-expansion 1.x, shell-quote, compression, node-forge) passed CI and wait to be merged; only brace-expansion 5.0.10 has none. #4 moves zod to 4 and Expo to **SDK 58**, and failed CI because its lockfile is out of sync, so it cannot be merged as it stands. Detail: `.claude/docs/research/dependabot-triage-2026-12-07.md`.
1. **Refresh the lockfile for the twelve now, and wait for Expo on the four** (recommended): merge Dependabot PRs #1, #2, #3 and #5 on GitHub (each already passed CI), then `npm update brace-expansion` for the last one; only `package-lock.json` changes.
2. **Also force the four with npm `overrides`**: clears every alert, but pushes major versions under the Expo CLI and router that they never asked for; the gate does not build the app, so a break could go unseen until a device build.
3. **Change nothing and wait for Expo SDK 57 patch releases**: nothing can break, but the alerts stay open.
4. **Move to Expo SDK 58**: it exists (Dependabot PR #4, 1 Nov), and may clear the four Expo-pinned alerts (unverified); the largest job of the four, a real upgrade read against the SDK 58 docs, not a merge of #4.
- **Recommended:** option 1, because it clears twelve of sixteen, including the critical and three of the four highs, inside version ranges the packages already declare, and leaves the four that need Expo to Expo.
- **Cost to reverse:** cheap — a lockfile change, reverted with git.
- **Applied 7 Dec:** `npm update shell-quote brace-expansion compression node-forge` moved shell-quote to 1.12.0, compression to 1.8.2, node-forge to 1.4.4 and brace-expansion to 1.1.22 and 5.1.4, clearing the twelve. `npm audit` then showed three findings Dependabot never listed, all build or dev tooling with in-range fixes; Carol chose (in chat) to include them: cross-spawn 7.1.2 (critical, Expo build fingerprinting), ws 7.5.14 and 8.23.1 (Expo dev server, Metro, Jest), source-map-js 1.3.0 (postcss in Metro). Only `package-lock.json` changed; `npm run check` stayed green. Left for Expo: `zod`, `glob`, `uuid`, `decode-uri-component`. Dependabot PRs #1, #2, #3 and #5 are superseded and should close themselves (unverified until they do); #4 stays unmerged.

### K2. Three details the I2 merge window needs before it is built — decided 7 Dec on the answer page by Carol: K2a, K2b and K2c as recommended; applied 7 Dec: engine-spec §4.1.
I2 (decided 7 Dec) bases the merge window on the 75th percentile of raw gaps, and on the seed while there are fewer than four. Three details were not part of the recommendation:
- **K2a. Fewer than four raw gaps and no seed.** Recommended: keep today's 4 h floor as the window, the current behaviour for a new unseeded task.
- **K2b. How the 75th percentile is computed.** Recommended: linear interpolation between ranks (a spreadsheet's PERCENTILE.INC), so the window moves smoothly as gaps arrive.
- **K2c. The 36 h ceiling** the 3 Sept review suggested for weekly-or-slower tasks, which would catch a Saturday/Sunday pair more than 24 h apart. Recommended: not now; revisit if dogfood shows such pairs, so the rule changes once, on evidence.
- **Cost to reverse:** cheap until the change reaches phones; after that a different window re-clusters existing logs, so estimates move.

### K3. Search on Tasks, now that you expect about 40 tasks (B9) — decided 7 Dec on the answer page by Carol: option 1, a filter-as-you-type field in v1; applied 7 Dec: the brief.
The brief says "No search in v1; revisit above ~40 tasks", and your B9 answer is about 40.
1. **Add a filter-as-you-type field to Tasks in v1** (recommended): small, and a 40-task inventory stays usable from day one.
2. **No search in v1**: revisit when someone passes 40.
- **Recommended:** option 1, because the expected size sits on the threshold.
- **Cost to reverse:** cheap — one UI element.

### K4. Do the three decided engine changes wait for the designs too?
You chose to build after the four-screen designs (answer page, 7 Dec), and the designs wait on your brother's Part 1. The three decided engine changes (I2 merge window, I3 seed trust, G5 RangeError) are pure engine work with no screen in them, and K2 has settled the last details they needed.
1. **Build them now, test-first; only the app screens wait for the designs** (recommended): the engine is independent of every screen, and the specification is complete.
2. **Nothing is built until the designs are done**: the engine stays exactly as it is until then.
- **Recommended:** option 1, because the designs cannot change anything in these three changes, and building them now uses the wait.
- **Cost to reverse:** cheap — only the order of work changes.
>

### K5. Five new Dependabot alerts and the Expo SDK 57 patch releases — decided 8 Dec in chat by Carol: the SDK 57 patch upgrade; applied 8 Dec
GitHub rescanned after K1: the twelve it fixed closed, and five new moderate alerts appeared (#21–25: `glob`, `minimatch`, `terser`), plus Dependabot PRs #7 (`uuid` via `@expo/config-plugins` 57.0.13), #8 (`decode-uri-component` via `expo-router` **58**) and #9 (`terser`). All five are tooling. Step one, in range and in the spirit of K1: `npm update terser glob minimatch uuid @expo/config-plugins @expo/config @expo/fingerprint` (lockfile only; `uuid` gone with `xcode` 4). The rest needed newer Expo SDK 57 patch releases, and `npx expo install --check` already listed 15 packages behind the versions Expo expects (`expo` 57.0.18 vs 57.0.34).
1. **SDK 57 patch upgrade with `npx expo install --fix`** (recommended, chosen): Expo's own route; `package.json` and the lockfile, still SDK 57.
2. **Lockfile-only nudge** of `@expo/cli`, `@expo/metro-config` and `zod`: the same alerts, but a mix of Expo patch versions Expo never released together.
3. **Stop at step one.**
- **Applied 8 Dec:** `npx expo install --fix` moved 15 packages (`expo` ~57.0.34, `expo-router` ~57.0.32, `@expo/ui` ~57.0.26, `jest-expo` ~57.0.6 and the rest) and added the `expo-image` and `expo-web-browser` config plugins to `app.json`; both are no-ops as added (read in their source: `expo-image` writes its default `disable-libdav1d: false` Podfile property, `expo-web-browser` does nothing without options). Then `npm update zod` moved zod to 4.6.7 (only `eslint-plugin-react-hooks` still uses it, and it declares `^3.25.0 || ^4.0.0`). `npm run check` green (313 tests); `npx expo export` built both the Android and the iOS bundle; `npx expo install --check` reports up to date. `npm audit`: 34 (31 moderate, 3 high, no critical).
- **Expected to close on GitHub's next scan:** #1 `uuid`, #9 `zod`, #18 and #22 `glob` 13, #24 `terser`, and PRs #7 and #9. **Left after K5** (all handled the same day in K6): #2 and #20 `decode-uri-component`, #21 and #23 `minimatch` 10.2.6, #25 `glob` 7.2.3. PR #8 moves `expo-router` to 58 and is not merged.
- **Cost to reverse:** cheap — revert the commit; no native project exists yet.

### K6. The three alerts K5 left — decided 8 Dec in chat by Carol ("fix these all"); applied 8 Dec
None had an in-range fix. Each was asked separately, with a recommendation; Carol took all three recommendations.
- **`decode-uri-component` (#2, #20; high; ships in the app) — vendored CommonJS copy, chosen.** Every fixed version (0.4+) is ESM-only, and `query-string` 7 under `expo-router` 57 loads it with `require()`, so a plain override would crash the router. Alternatives offered: patch `query-string` with patch-package; leave it and dismiss. **Applied:** `vendor/decode-uri-component/` holds upstream 0.5.1 with one change (`export default` became `module.exports`), its MIT licence and types; `package.json` lists it as `file:./vendor/decode-uri-component` and overrides it with `$decode-uri-component` (npm 10 mis-resolves a bare `file:` override on a nested package). `vendor/decode-uri-component/index.test.js` pins that `query-string` resolves to it and that 50 000 malformed bytes decode in milliseconds; measured on 8 Dec, 0.2.2 took 7 s on 500 and 33 s on 1 000. **Correction:** the question said even SDK 58's router still used `query-string` 7; that was wrong — `expo-router` 58.0.34 no longer depends on it (the check read older 58.x releases). The vendored copy therefore retires with the move to SDK 58.
- **`minimatch` 10.2.6 (#21, #23; build tooling) — forced to 11, chosen.** `overrides` gives `@expo/fingerprint` `minimatch` ^11.0.11 (same API). Removing the shared copy exposed a second user, `typescript-eslint` 8.69 (lint); `npm update` of the `@typescript-eslint/*` packages to 8.75, in range, moved it to `minimatch` 11 too. Verified by running `createFingerprintAsync` with an ignore pattern.
- **`glob` 7.2.3 under Jest 29 (#25; test tooling) — dismissed on GitHub as tolerable risk, chosen.** Jest 30 still uses an affected `glob` 10, and forcing `glob` 14 breaks Jest's `glob.default.sync` calls (`jest-runtime`, the coverage reporter). The bug concerns `ignore` patterns in paths containing braces.
- **Checked:** `npm run check` green (318 tests in 8 suites), `npx expo export` for Android and iOS, `npx expo install --check` up to date, `npm audit` 23 moderate, no high, no critical (the only advisory left is `glob` ≤ 14.0.5, i.e. Jest's `glob` 7).
- **Cost to reverse:** cheap — revert the commit; remove the vendor folder and both overrides when moving to SDK 58.

## F. When you come back — what to tell Claude

1. "Read .claude/docs/REVIEW.md and pick up where we left off."
2. If you installed GitHub CLI: "create the GitHub repo."
3. To start building: "go" — Claude starts v1 (clock + ids + backtest harness, the SQLite data layer and migrations, the scheduler, then screens). v0 (the engine) and the tooling clean-up are done.
4. To change the design first: say what, and Claude updates the brief and this file. The brief was republished on 2 Sept with G1, G3 and D applied and the two stale "Open questions" bullets answered.
- **Reaching the skills.** They live in `g:/SoftwareDev/my-claude-skills` and are installed for every project. Six start on their own — `/preflight`, `/review-sheet`, `/tighten`, `/next`, `/coverage`, `/decide` — so "are we good", "what next", "coverage" or "what should I decide" reaches them unprompted. Five must be typed: `/commit`, `/rereview`, `/name-check`, `/integrate-feedback`, `/run-web`. This project uses `/rereview`, `/name-check` and `/commit` from that list. Preflight's third result is **not run** (a check the profile names but the project does not define), and it stops `/commit` rather than passing quietly.
