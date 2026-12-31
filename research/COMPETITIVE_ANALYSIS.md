# Competitive analysis

Researched 31 December 2026.

## How far to trust this

Evidence is tagged:

| Tag | Meaning |
|---|---|
| **[O]** | Official page, documentation or source code |
| **[I]** | Independent: academic paper, university page, journalism, user reviews on G2, Capterra, Trustpilot or an app store |
| **[C]** | Written by a competitor or affiliate. Useful for leads, weak as proof |
| **[K]** | General product knowledge, not re-verified for this document |

Limits of this research:

- Reddit threads were **not** read directly. Where a Reddit opinion appears it was relayed by another site and is tagged [C].
- No YouTube demonstrations were watched and no product was installed. Interface remarks are [K] unless tagged otherwise.
- User reviews are a self-selected sample. They show what annoys people, not how often.

## Comparison matrix

Prices are USD from each vendor's own page on the research date, unless noted.

| Product | Core job | Price | Tasks | Habits | Focus | Daily ritual | Score / analytics | Game layer |
|---|---|---|---|---|---|---|---|---|
| Todoist | Task capture and lists | Free (5 personal projects); Pro $5–7/mo [O] | Excellent | Only as recurring tasks | No | No | Karma points | Light |
| TickTick | All-in-one tasks | Free (9 lists, 99 tasks each); $49.99/yr [O] | Strong | Basic | Timer | No | Focus stats | Light |
| Notion | Build anything | Free with a block limit; Plus $10/mo [O] | DIY | DIY | No | DIY | DIY | None |
| Motion | AI auto-scheduling | Sources conflict; plan page showed $19–29/seat [O, partly read] | Strong | No | No | No | Team | None |
| Sunsama | Guided daily planning | $17–22/mo, no free plan [O] | Good | No | Yes | **Best in class** | Time by channel | None |
| Akiflow | Task inbox + calendar | $19–34/mo, no free plan [O] | Strong | No | Basic | Yes | Light | None |
| Amazing Marvin | Configurable methods | $8/mo, no free plan [O] | Strong | Yes | Yes | Yes | Good | Optional |
| Habitica | Habits as an RPG | Free, optional subscription [K] | Basic | Yes | No | No | Weak | **Heavy** |
| Streaks | Habits on Apple devices | $5.99 once [O] | No | 24 max | Timed | No | Simple | Streak only |
| Loop | Open-source habits | Free [O] | No | **Best score maths** | No | No | Good | None |
| Finch | Self-care pet | Free core; Plus priced by region | Light goals | Yes | Light | Check-ins | Light | **Kind** |
| Forest | Don't touch the phone | Free core; Plus subscription | No | No | **Yes** | No | Focus time | Trees |
| RescueTime | Automatic time tracking | $7–15/mo solo [O] | No | No | Yes | No | **Pulse 0–100** | None |
| Toggl Track | Manual time tracking | Free for small teams; from $9/user/mo [O] | No | No | Pomodoro | No | Reports | None |
| Clockify | Team time tracking | Free; paid from about $4/user/mo [I] | No | No | Pomodoro | No | Reports | None |
| Freedom | Block sites and apps | Free tier; $3.33–8.99/mo; $99.50 once [O] | No | No | **Blocking** | No | Little | None |
| Exist | Correlate your data | $6.99/mo, 30-day trial [O] | No | Tags | No | Mood entry | **Correlations** | None |
| Daylio | Two-tap mood diary | Free core; $4.99/mo or $35.99/yr [I] | No | Goals | No | Mood entry | Good | Light |
| Beeminder | Pay if you slip | Free core; $8–81/mo; pledges on top [O] | No | By number | No | No | Goal graphs | **Money** |

## Product by product

**Todoist.** Fast natural-language capture is the thing people love, now extended to voice with Ramble [O]. Pro rose from $4–5 to $5–7 a month in December 2025 [O]. Weakness for this use: it records that something is done, never whether it mattered or what the day was like.

**TickTick.** The closest all-in-one: tasks, calendar, habits, focus timer. Reviewers call the habit tracker less robust than a dedicated one, and cite sync delays, calendar bugs and slow support [I]. Its parts sit side by side; nothing connects them into an answer.

**Notion.** Unlimited flexibility, paid for in upkeep. New limits on the free personal plan alienated some of the users who built its template culture [I, Fast Company]. A competitor estimates 30–60 minutes a week to maintain a "life OS" [C]. Lesson: ship opinions, not a construction kit.

**Motion.** Praised for scheduling the day by itself. Complaints centre on price rises, double billing, trial conversion and schedules that keep moving [I, C]. Lesson: advise, never rearrange somebody's day for them.

**Sunsama.** A guided morning plan with estimates, workload warnings and an evening shutdown. One review concluded that complaints are about the phone app and the price, almost never the method [C]. **The method is the thing to learn from.**

**Akiflow.** Pulls tasks from many tools and blocks time on a calendar. Rated 4.7/5 on Capterra from 106 reviews [I]; billing and mobile bugs come up elsewhere [C].

**Amazing Marvin.** Behavioural features as switches, including a "procrastination wizard" and a counter for how often a task was pushed back, which reviewers liked [I]. The cost is a steep setup. Lesson: take the counter, not the settings page.

**Habitica.** Missed tasks cost health. Reviewers report guilt-checking and pressure [C], one G2 user called it "good idea, tiring on the long term" [I]. It closed its Guilds and Tavern in August 2023 [I]. Lesson: punishment teaches people to tick boxes.

**Streaks.** Elegant and cheap. Handles habits to avoid as well as habits to do [I]. Hard cap of 24 tasks; reviewers want grouping [I].

**Loop Habit Tracker.** The best idea in the category. Each habit has a *strength* that decays and recovers instead of resetting. We read the source: `multiplier = 0.5^(√frequency / 13)`, then `strength = strength × multiplier + today × (1 − multiplier)` [O]. A perfect daily habit reaches 80% after one month, 96% after two and 99% after three; skips change nothing [O]. Android only, habits only.

**Finch.** Proof that warmth retains people. Complaints are about the shop and subscription prompts [I]. Lesson: kindness yes, cosmetics store no.

**Forest.** One clear mechanic. It moved from a one-time purchase to a subscription in December 2025 [C]. Rewards time not touching a phone, not what got done.

**RescueTime.** The best-known productivity score: time weighted by category from 100% (focus work) to 0% (distracting) [O via search]. Its own blog says the score "doesn't tell you anything about what you actually produce" [O]. **This is the gap in the market stated by the market leader.**

**Toggl Track and Clockify.** Good stopwatches built for billing hours. Reviewers report Clockify clutter and weak mobile [I]. Neither relates time to intentions.

**Freedom.** Locked mode is loved: you cannot quit early [I]. A web app cannot block other apps, so we should not pretend to.

**Exist.** Finds correlations across your data. Depends on connected services [O]. Risk: correlation presented as insight from few data points.

**Daylio.** Entries take two taps, and "Year in Pixels" shows a year at a glance [I]. Export is a paid feature according to one review [I]. Lesson: capture speed decides whether a diary survives.

**Beeminder.** Money on the line works for some. Criticised for complex setup and dated interface [C]. Lesson: a visible path to the goal is useful without the fine.

## Best idea to learn from each

| From | Idea | What we do with it |
|---|---|---|
| Todoist | One-line capture | Quick add that parses dates, length, importance, category and repeats |
| Sunsama | Guided plan and shutdown | Commit the plan; close the day |
| Marvin | Postpone counter | Every postponement is recorded and shown neutrally |
| Loop | Strength that decays | Main habit number, ahead of the streak |
| Streaks | Habits to avoid | First-class "avoid" habits |
| Finch | No punishment | XP is never taken away for missing something |
| Daylio | Two-tap entry | Mood, energy, sleep and weight on one short screen |
| RescueTime | One daily number | Kept, but built from outcomes, and opened up |
| Exist | Compare things about yourself | Only with a stated sample size |

## Weaknesses shared across the market

1. **Scores measure activity.** Points per task or per minute. Ten trivial tasks beat one that mattered.
2. **Scores are opaque.** None of the products reviewed shows, in the product, which stored inputs made a given day's number.
3. **A miss is a cliff.** Streaks reset to zero.
4. **Overdue tasks pile up** and turn the list into something to avoid.
5. **Plans are never checked against reality.** Estimates go in; nobody reports how wrong they were.
6. **The pieces do not talk.** Tasks, habits, focus and goals live in separate apps, or in separate tabs of one app.
7. **Cost.** The best daily-planning products have no free plan and run about $96 to $400 a year.

## What the behavioural research says

| Finding | Source | Design consequence |
|---|---|---|
| Monitoring progress improves goal attainment (d = 0.40, 138 studies), more so when physically recorded | Harkin et al. 2016 [I] | Logging must be quick enough to actually happen |
| Habits took 66 days on average, range 18–254; one missed day did not significantly matter, many did | Lally et al. 2010 [I] | Strength, not streak. No "21 days" claims |
| Highlighting a broken streak reduces continuing; being able to repair it softens that | Silverman & Barasch 2023, seven studies [I] | Never headline a broken streak; offer reserve days |
| Goals with a small reserve led to more persistence than hard or easy goals (55% rebound with a weekly reserve vs 37% hard) | Sharif & Shu [I] | A limited number of reserve days per habit per month, spent by hand |
| People pick urgent over important even when importance pays more | Zhu, Yang & Hsee 2018 [I] | Importance is set by hand; urgency only breaks ties |
| About 30% of students finished a thesis when they predicted | Buehler et al. 1994 [I] | Finishing 100% of a plan is not normal, so thresholds must not assume it |
| If-then plans have a medium-to-large effect (d = 0.65, 94 tests) | Gollwitzer & Sheeran 2006 [I] | Habits take an optional cue: "after I…" |
| Making a specific plan for unfinished goals removes their mental interference | Masicampo & Baumeister 2011 [I] | Left-over tasks are triaged into a decision, not silently rolled over |
| Measuring enjoyable things can make them feel like work | Etkin 2016 [I] | Mood, weight, sleep and memorable moments are never scored |
| Goals can narrow focus and encourage gaming | Ordóñez et al. 2009 [I] | Padding rules, sealed snapshots, several dimensions |
| Output per hour falls at long hours; no rest day is especially harmful. Data are from munitions workers | Pencavel [I] | Nothing is earned past the focus target; rest days are free |
| Motivation rises at temporal landmarks | Dai, Milkman & Riis 2014 [I] | Weekly review and monthly challenges start clean |
| Gamification has a small-to-medium positive effect | Sailer & Homner 2020; 2023 meta-analysis g = 0.257 [I] | XP is worth having and not worth leading with |

The research supports the *mechanisms*. It does not support any specific weight or threshold. Those are design judgements, and `architecture/SCORING_ALGORITHM.md` says so.

## Missing across the market

- A score that cannot be raised by adding easy tasks.
- A score you can open and recompute.
- A record of plan versus reality that improves tomorrow's plan.
- A way to miss a day honestly.
- Tasks, habits, focus and goals feeding one explanation of the day.

## Recommended for this product

A guided plan with three most important tasks; an explainable, sealed daily score; habit strength with reserve days; a separate long-run consistency measure; postponement history; plan-versus-actual feedback; goals fed by daily work; a one-minute close to the day. Details and priorities are in `FEATURE_RECOMMENDATIONS.md`.

## Deliberately avoided

| Avoided | Why |
|---|---|
| Health loss, dying pets, wagers | Punishment produces box-ticking and avoidance |
| Loot, cosmetics, shops | Rewards detached from the work |
| Leaderboards | One user; comparison is the wrong motive here |
| Automatic rescheduling | Motion's most common functional complaint |
| Unlimited customisation | Notion and Marvin's upkeep problem |
| Claims of blocking distractions | A web page cannot |
| Correlations from small samples | Looks like insight, is noise |
| "Overdue" in red everywhere | Makes the list something to avoid |

## Where we can be different

1. **Important work sets the ceiling.** Busy days cannot score well.
2. **The receipt.** Every score opens into the inputs that produced it.
3. **Misses are priced, not punished.** Reserve days, rest days, strength that recovers.
4. **It corrects your planning.** It learns what you actually finish and says so before you commit.

## Sources

Official: [Todoist pricing](https://www.todoist.com/pricing) · [Todoist 2025 price change](https://www.todoist.com/help/articles/todoist-pro-pricing-update-in-2025-bxBvHZuJZ) · [TickTick](https://ticktick.com/about/upgrade) · [Sunsama](https://www.sunsama.com/pricing) · [Motion](https://www.usemotion.com/pricing) · [Akiflow](https://akiflow.com/pricing) · [Amazing Marvin](https://amazingmarvin.com/pricing) · [Notion](https://www.notion.com/pricing) · [RescueTime](https://www.rescuetime.com/pricing) · [RescueTime on its score](https://blog.rescuetime.com/breaking-down-the-rescuetime-productivity-score/) · [Exist](https://exist.io) · [Beeminder](https://www.beeminder.com/premium) · [Freedom](https://freedom.to/premium) · [Toggl](https://toggl.com/track/pricing/) · [Streaks](https://apps.apple.com/app/id963034692) · [Loop score code](https://github.com/iSoron/uhabits/blob/dev/uhabits-core/src/commonMain/kotlin/org/isoron/uhabits/core/models/Score.kt) · [Loop score discussion](https://github.com/iSoron/uhabits/discussions/689)

Independent: [G2: Motion](https://www.g2.com/products/motionapp/reviews) · [Capterra: Akiflow](https://www.capterra.com/p/232035/Akiflow/) · [G2: Habitica](https://g2.com/products/habitica-habitica/reviews) · [Wikipedia: Habitica](https://en.wikipedia.org/wiki/Habitica) · [Fast Company on Notion](https://fastcompany.com/91654035/notions-ai-pivot-is-alienating-the-users-who-made-it-popular) · [Slate on Finch](https://slate.com/technology/2026/09/finch-app-self-care-wellness-review.html) · [Trustpilot: Finch](https://www.trustpilot.com/review/finchcare.com) · [Daylio review](https://www.choosingtherapy.com/daylio-app-review/) · [iMore on Streaks](https://www.imore.com/apps/hate-losing-a-daily-streak-this-iphone-app-is-perfect-for-your-habit-tracking) · [GetApp: TickTick](https://www.getapp.com/collaboration-software/a/ticktick/reviews/) · [Software Advice: Clockify](https://www.softwareadvice.com/hr/clockify-profile)

Competitor or affiliate written: [Morgen on Sunsama](https://www.morgen.so/blog-posts/sunsama-pricing) · [Morgen on Akiflow](https://www.morgen.so/blog-posts/akiflow-review) · [Carly on Sunsama](https://www.usecarly.com/blog/sunsama-review/) · [Saner on Motion](https://blog.saner.ai/motion-reviews) · [Habi on Habitica](https://habi.app/insights/habitica-alternatives/) · [Lifestack on Forest](https://lifestack.ai/blog/forest-app-review) · [HabitDoom on streak anxiety](https://habitdoom.com/blog/streak-anxiety-habit-trackers)

Research: [Harkin 2016](https://eprints.whiterose.ac.uk/id/eprint/87431/) · [Lally, UCL summary](https://www.ucl.ac.uk/news/2009/aug/how-long-does-it-take-form-habit) · [Silverman & Barasch](https://www.insead.edu/faculty-research/publications/journal-articles/or-track-how-broken-streaks-affect-consumer) · [Sharif & Shu 2019](https://anderson-review.ucla.edu/wp-content/uploads/2021/03/Sharif-Shu_EmergencyReserveFailure_OBHDP2019.pdf) · [Emergency reserves overview](https://anderson-review.ucla.edu/emergency-reserves/) · [Zhu et al., Johns Hopkins](https://hub.jhu.edu/2018/05/31/meeting-deadlines-time-management-behaviors) · [Planning fallacy](https://en.wikipedia.org/wiki/Planning_fallacy) · [Gollwitzer & Sheeran](https://kops.uni-konstanz.de/entities/publication/2e749bfb-8533-437c-8203-7e788c910c5f) · [Masicampo & Baumeister](https://pubmed.ncbi.nlm.nih.gov/21688924/) · [Etkin](https://www.fuqua.duke.edu/duke-fuqua-insights/etkin-counting-steps) · [Goals Gone Wild](https://business.columbia.edu/faculty/research/goals-gone-wild-systematic-side-effects-overprescribing-goal-setting) · [Pencavel](https://siepr.stanford.edu/publications/working-paper/productivity-working-hours) · [Fresh start effect](https://faculty.wharton.upenn.edu/wp-content/uploads/2014/06/Dai_Fresh_Start_2014_Mgmt_Sci.pdf) · [Sailer & Homner](https://link.springer.com/article/10.1007/s10648-019-09498-w) · [2023 meta-analysis](https://link.springer.com/article/10.1007/s11423-023-10337-7)

Most papers were read as abstracts, author copies or university summaries, not in full.
