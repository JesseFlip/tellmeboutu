# Put You At: product and build spec

Dec 26, 2026 · Jesse

## Summary

**Put You At is a daily browser game where you place your friends on a 0–100 line, then send one link to the group chat.** Each friend must answer the question about themselves before seeing where you put them.

Example: “How likely are you to text back within the hour?” Jesse puts Maya at 78. Maya opens the link, answers 41, and sees “Jesse put you at 78. 37 off.” Then she places Jesse and everyone else.

- **Why it can spread:** the invitation is the gameplay. A friend has already said something specific about you, and answering is the only way to see it.
- **Why it can last:** the same crew gets a new question every day, and a running record of who reads whom best.
- **What to build first:** the web game only, milestones 1 to 5 below. No app store, account, chat, custom questions or ads.

No spec can guarantee virality. This one maximizes the odds, measures the loop from day one, and sets a point at which to stop or change course. Names, targets and rules without a source link are design decisions or estimates.

## Research: what spreads, and why this concept

Friction-free web games with a result worth sending are the best fit for a solo builder. Forced invites and faked activity are the clearest traps.

| Evidence | What this spec does with it |
| --- | --- |
| Dialed, a free browser color game, launched in February 2026 and [passed 26 million completed plays by June](https://betakit.com/meet-the-father-son-duo-hoping-to-turn-their-ai-side-project-into-a-gaming-company/) as a suite. Its creator [first built it with Cursor and Claude](https://www.fastcompany.com/91541596/dialed-color-matching-game). | Web first, playable at once, one satisfying slider |
| Wordle spread through [results that were easy to share](https://techcrunch.com/2022/05/04/wordle-new-york-times-user-growth) in chats and on Twitter. Everyone had the same puzzle, once a day. | One global question a day and a spoiler-free result |
| Hot takes on a 0–100 scale are [a leading party format on TikTok in 2026](https://sofabox.tv/blog/viral-tiktok-party-games-2026). Outlier answers get the room arguing. | The 0–100 line is the whole interface |
| Lapse required invites, hit 218,000 downloads in a day, then [fell about 70% within weeks](https://appfigures.com/resources/insights/20231117/amp?f=5). | Never lock play behind inviting someone |
| NGL sent computer-generated messages posing as real people and [agreed to pay $5 million](https://www.ftc.gov/node/85806). | Every guess is real and carries its author’s name |

### Concepts compared

| Concept | Reason to send it | Reason to return | Cost per player | Verdict |
| --- | --- | --- | --- | --- |
| **Place your friends on a line** | Strong: it is about the recipient | Strong: same crew, new question | Very low | Build |
| Daily solo puzzle | Medium: a score to beat | Strong | Very low | Crowded, with [new ones listed every few weeks](https://allthedles.com/new/) |
| AI photo or roast generator | Strong once | Weak: the novelty fades | High: a model call each time | Skip |
| Live party game | Medium: needs everyone present | Weak between parties | Low | Skip |
| Photo-sharing network | Medium | Weak until friends join | High: storage and moderation | Skip |

The verdicts are judgments, not measurements.

### Closest rivals

The idea of guessing friends’ answers is not new, so the advantage has to come from the opening move.

| Rival | What it does | Gap this product takes |
| --- | --- | --- |
| [DoYouKnow](https://playdoyouknow.com/) | Daily question with four answers; guess your friends’ picks. Players sign in and add friends. In beta. | No sign-in. The first thing you see is a guess about you. |
| [100 Guesses](https://play.google.com/store/apps/details?id=com.hundredguesses.app&hl=en_US) | Eight daily games about what the crowd said, plus live rooms. | Your own friends, answering whenever they like |
| [Mainu](https://apps.apple.com/mx/app/mainu-whos-most-likely-to/id6835141764?l=en-GB) | Daily “who’s most likely to” with anonymous votes | Named guesses, placed on a scale, in the browser |

## Product

The launch audience is adults 18 to 29 with an active group chat of 3 to 8 people. The first round should take under 60 seconds, and a daily return under 30.

### Words used in the code and the copy

- **Crew:** one group of 2 to 8 seats, reached by one permanent link.
- **Seat:** a name in a crew. It is *open* until a person claims it.
- **Answer:** where you put yourself, a whole number from 0 to 100.
- **Placement:** where you put someone else, on the same scale.
- **Gap:** the distance between a placement and that person’s answer. Smaller is better.
- **Round:** one crew’s play on one day’s question.

### First visit, no link

1. The home page is the game: today’s question, the line and your marker. No splash screen or tutorial.
2. Drag your marker and tap **Lock it in**. On the first lock, ask for a first name and birth year.
3. Type 1 to 7 friends’ names. Drag each one onto the line.
4. Tap **Send it to them**. This opens the phone’s share sheet with the message and link.
5. While waiting, guess where the whole world averages. This gives solo visitors a complete game.

### Arriving from a friend’s link

1. The page says “Jesse put you on the line. Which one are you?” above the open names.
2. Tap your name, then answer the question about yourself. Show “Jesse’s guess is locked until you answer.”
3. Reveal: Jesse’s marker drops beside yours with the gap in large type.
4. Place Jesse and the others. Anyone who has already answered is revealed as you lock.
5. Two buttons follow: **Send your result** and **Start one with another chat**.

### Coming back

The crew link always opens today’s round. A returning player lands on the question, then the reveals, then the crew record. Yesterday’s late answers appear first, as one card.

### Rules

- Everyone gets the same question each day. A crew’s day starts at 6:00 a.m. in its creator’s time zone.
- A locked answer or placement is final for that round.
- You see a person’s answer only after both of you have answered and you have placed them. You never see a guess about you before you answer.
- A round stays open until the next one starts, then closes for good.
- Gap ratings: 0–5 🎯, 6–15 🟢, 16–30 🟡, over 30 🔴.
- **Reads you best** goes to the crew member with the lowest average gap on you, after at least 3 shared rounds.
- **Crew streak** counts consecutive days with 2 or more players. One missed day a week is forgiven automatically and free.
- The world average appears only after 100 real answers. Before that, say “Still counting.” Never seed or invent answers.

### Screens

| Route | Purpose | States to build |
| --- | --- | --- |
| `/` | Play today, start a crew | New, returning, already played, offline |
| `/c/:code` | Crew’s round and record | Claim, answer, place, reveal, waiting, closed, full, not found |
| `/me` | Your crews, name, email backup, delete my data | Empty, filled |
| `/how` | Rules on one screen | Static |
| `/privacy`, `/terms` | Plain-language policies | Static |
| `/admin` | Question schedule, reports, metrics | Behind Cloudflare Access |

### Question rules

A good question is about behavior, has an honest answer, and splits a friend group. Every question needs a label at each end and must make sense about yourself and about a friend.

Never ask about bodies, attractiveness, money, sex, health, religion, politics, crime or drug use. Avoid anything where a high or low answer would be humiliating.

### Starter questions

Each begins “How likely are you to…” unless written in full. The ends are **Never** (0) and **Every time** (100).

1. text back within the hour?
2. be early to the airport?
3. send food back at a restaurant?
4. cry at a movie?
5. survive a week with no phone?
6. read the instructions first?
7. say “on my way” while still at home?
8. talk to a stranger on a plane?
9. finish the book you started?
10. sing at karaoke without being asked twice?
11. sleep through three alarms?
12. order the same thing every time?
13. fall for a prank?
14. win a staring contest?
15. keep a surprise party secret?
16. eat the last slice without asking?
17. ask for directions?
18. leave a party without saying goodbye?
19. remember a birthday without a reminder?
20. laugh at the worst possible moment?
21. survive the first night of a zombie apocalypse?
22. pack the night before?
23. pet a dog mid-conversation?
24. check the ending before watching?
25. return the shopping cart in the rain?
26. double-text?
27. win an argument you are wrong about?
28. go back to check the door is locked?
29. try the spiciest thing on the menu?
30. call instead of texting?

## Viral mechanics

Inviting one crew fills that crew and stops there. Growth compounds only when an invited friend starts a second crew, so that button gets the most design and testing.

**Loop:** Place your friends (no account) → Send one link (the preview names them) → Friend answers (the guess stays hidden until then) → Reveal, then place back (the same crew returns daily) → **Start another crew** (family, work, old friends) → back to the start.

### The number to beat

K is the new players each new player brings in:

```latex
K = \text{crews started per new player} \times \text{friends who claim a seat per crew}
```

The target is 0.35 × 3.0 = 1.05. Above 1.0, growth sustains itself. Between 0.5 and 1.0, it multiplies whatever attention you bring. These are design targets, not forecasts.

### What gets sent

Everything here must work inside iMessage, WhatsApp, Discord and Instagram messages.

**Invite message**

```
I put you all on the line 👀
today: texting back
putyouat.com/c/K7Q2M9
```

**Result message**

```
Put You At #41: texting back
Maya 🎯  Dev 🟡  Sam 🔴
19 off on average
putyouat.com/c/K7Q2M9
```

- The result shows ratings, never the numbers, so nobody’s answer is spoiled.
- The link preview image reads “Maya, Dev, Sam: where did Jesse put you?” over a line with covered markers.
- The story image, 1080 × 1920, shows only the sharer’s own reveal, and only after both people have locked.

### Nudges

*Added December 26, 2026, at the owner's request.*

A nudge is a message one player sends to one friend they have already placed and who has not answered yet. It reaches friends who are not in the room.

- The player taps **Nudge**, picks the friend, and the phone's share sheet opens with the message. The player chooses where it goes. The app sends nothing itself.
- The message says that a guess exists, never what it is. The guess must not appear in the text, the link or the preview, even encoded.
- Milestone 1 has no server, so the message asks the friend to come and answer on the sender's phone. From milestone 3 the same message carries the crew link, and the friend answers remotely.
- **Copy** is the fallback wherever sharing is unavailable.

### Rules for honest growth

- Never require an invite to see something the player has already earned.
- Never read contacts, message anyone on a player’s behalf, or preselect recipients.
- Never send a nudge that is not caused by a real action from a real person.
- Every share button has a working **Copy link** fallback.

## Design direction

The look comes from a painted door frame where a family marks everyone’s height in pencil. The line is vertical, fills the phone screen, and carries everyone’s name at their mark.

### Principles

- **The line is the interface.** Question at the top, line in the middle, one button at the bottom. No cards, navigation bar or dashboard.
- **A fresh coat every day.** The whole screen takes the day’s paint color, so a screenshot is recognizable and datable at a glance.
- **People are handwriting; the product is print.** Names are handwritten. Everything else is set in clean type.
- **One big moment.** Save all the drama for the reveal. Other transitions stay under 200 ms.

### Color

White text passes a 4.5:1 contrast ratio on every coat.

| Day | Coat | Hex |
| --- | --- | --- |
| Monday | Porch blue | `#1F5F8B` |
| Tuesday | Garden green | `#2E6B3F` |
| Wednesday | Barn red | `#8C2F39` |
| Thursday | Plum | `#5B3F8C` |
| Friday | Brick orange | `#A32F1A` |
| Saturday | Deep teal | `#0F6B6B` |
| Sunday | Slate | `#3A3F47` |

- White `#FFFFFF`: text, ticks and other people’s markers.
- Yellow `#FFD84D`: your marker and the main button only, with `#14171A` text on the button.
- Color never carries meaning alone. Every gap rating also has a number or a word.

### Type

- **Hanken Grotesk** for the interface: question 28 px bold, body 17 px, labels 14 px minimum.
- **Hanken Grotesk 800**, tabular figures, for the gap number at 96 px.
- **Gochi Hand** for names on the line only, 24 px.
- Host both fonts yourself, subset them, and preload only the weights used on the first screen.

### The line

- It runs from 0 at the bottom to 100 at the top, with ticks every 10 and slightly uneven pencil strokes.
- Drag anywhere on the screen to move the active marker. The number follows beside the thumb, never under it.
- Light vibration every 10 points where the browser supports it.
- Markers closer than 28 px fan out sideways, with a thin leader to their true position.
- Keyboard: arrow keys move 1, Page Up and Page Down move 10. Use a native range input underneath for screen readers.

### The reveal

1. Hold on your own marker for 400 ms.
2. Your friend’s marker drops from the top and settles at their guess, in 600 ms.
3. A bracket draws between the two while the gap counts up.
4. The verdict line appears, such as “37 off. Jesse has never met you.”

With reduced motion turned on, show the final state at once. Sound is off by default.

### Voice

Write like the funniest calm person in the chat: short, specific, never cruel. Tease the guesser, not the person being guessed.

| Moment | Copy |
| --- | --- |
| 0–5 off | “3 off. Slightly creepy.” |
| 6–15 off | “11 off. Solid friend.” |
| 16–30 off | “24 off. You two should talk.” |
| Over 30 off | “37 off. Jesse has never met you.” |
| Waiting | “Dev hasn’t answered yet. Classic Dev?” |
| Offline | “No connection. Your spot is saved on this phone.” |
| Crew is full | “This crew has all 8 seats taken. Start your own.” |

### Avoid

Gradients, glass effects, confetti, mascots, stock illustrations, streak-loss guilt and pop-ups before the first answer.

## Technical build

One Cloudflare Worker serves the site, the API and the preview images, with a single SQL database behind it. A traffic spike should then cost dollars and need no servers to manage.

### Stack

| Part | Choice | Reason |
| --- | --- | --- |
| Language | TypeScript, strict mode | One language for site and API |
| Site | React and Vite, as a single-page app | Fast to build and well known to Claude Code |
| API | Hono on Cloudflare Workers | Small and quick to start |
| Database | Cloudflare D1 (SQLite) with Drizzle | No connection limits to manage |
| Validation | Zod, shared by site and API | One definition of every payload |
| Preview images | Satori and resvg, cached in R2 | Rendered once, then served as files |
| Event counts | Workers Analytics Engine | Keeps analytics writes out of D1 |
| Tests | Vitest and Playwright | Rules, API and full flows on mobile sizes |
| Scripts | Python, run only through `uv` | Question checks and the metrics report |

Use the latest stable versions at build time and commit the lockfiles. Style with plain CSS variables and CSS modules, not a component library.

Email codes go through one transactional email provider behind a small interface. Ask the owner which provider before milestone 4, and log codes to the console in local development.

### Repository

```
putyouat/
  CLAUDE.md            rules below, commands, definition of done
  apps/web/            React site
  apps/worker/         Hono API, link previews, scheduled jobs
  packages/shared/     Zod schemas, scoring, day rollover, share text
  db/migrations/
  content/questions.json
  tools/               uv project: lint_questions.py, report.py
  tests/e2e/
```

### Data model

Times are UTC epoch milliseconds. IDs are random and unguessable. Values are whole numbers with a 0–100 check in the database.

| Table | Columns | Constraints |
| --- | --- | --- |
| `players` | id, display_name, token_hash, email_hash?, origin_crew_id?, created_at, last_seen_at | token_hash unique |
| `crews` | id, code, creator_id, timezone, created_at | code unique |
| `seats` | id, crew_id, name, player_id?, created_by, claimed_at?, removed_at? | One player per crew once; at most 8 active seats |
| `questions` | id, text, short_label, low_label, high_label, status |  |
| `schedule` | day_number, date, question_id | date unique |
| `answers` | player_id, date, value, created_at | Key: player and date |
| `placements` | crew_id, date, from_player_id, to_seat_id, value, created_at | Key: all of the first four |
| `world_guesses` | player_id, date, value | Key: player and date |
| `reports` | id, crew_id, seat_id?, reason, created_at, resolved_at? |  |

- One answer serves all of a player’s crews that day.
- `origin_crew_id` is the crew whose link brought the player in. K is calculated from it, so set it once and never overwrite it.
- Store the question’s date with each answer, never the server’s current date.

Names are unique within a crew, ignoring case. Inside a crew the seat’s name is always shown, even if the player calls themselves something else elsewhere. The creator’s own seat is created and claimed with the crew.

### API

All bodies and responses are JSON. Every write accepts an `Idempotency-Key` header, so a retry on a bad connection is harmless.

| Method and path | Does |
| --- | --- |
| `GET /api/today?tz=` | Question for the day and the caller’s own state |
| `POST /api/answers` | Lock an answer; creates the player if new |
| `POST /api/world-guess` | Lock a guess at the world average |
| `POST /api/crews` | Create a crew with names and first placements |
| `GET /api/crews/:code` | Round state, filtered for this viewer |
| `POST /api/crews/:code/claim` | Claim an open seat |
| `POST /api/crews/:code/seats` | Add a seat |
| `DELETE /api/crews/:code/seats/:id` | Remove a name (creator, or the person named; anyone with the link while it is unclaimed) |
| `POST /api/crews/:code/seats/:id/reopen` | Let a claimed name be claimed again (creator) |
| `POST /api/crews/:code/placements` | Lock one or more placements |
| `POST /api/reports` | Report a name or crew |
| `POST /api/email/start`, `POST /api/email/finish` | Save or restore a player by email code |
| `DELETE /api/me` | Delete the player and all their data |
| `GET /og/c/:code/:date.png` | Preview image |

### The secrecy rule

The game dies if someone can read an answer early, so the server enforces secrecy and the browser is never trusted with it.

- A placement about you is returned only after your answer for that date is locked.
- Another person’s answer is returned only after both of you have answered, and you have placed them.
- Before then, the API returns `{"locked": true}` with no value, hint or rounding.
- Build the filter as one pure function in `packages/shared` and test every combination of states.

### Identity

- The first lock creates a player and sets a random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie lasting one year. Store only its hash.
- Links opened inside Instagram or TikTok may not share cookies with the main browser. After the first reveal, offer **Save your spot** by email code.
- If someone taps a claimed name, show “That’s taken. Is it you?” with email restore. Otherwise the crew’s creator can reopen the seat.
- Claiming is a single conditional update, so two people tapping one name cannot both succeed.

### Previews and speed

- The Worker writes the title, description and image tags into `/c/:code` before sending the page. Chat apps do not run JavaScript.
- Render images at 1200 × 630, under 300 KB, with a static fallback if rendering fails.
- A preview fetch must never claim a seat, create a player or count as a visit.
- First screen: at most 120 KB of compressed JavaScript, and largest paint under 2.0 s on a mid-range Android phone over 4G.
- Lock and reveal calls: under 300 ms at the 95th percentile.
- Dragging must hold 60 frames a second. Move markers with transforms, outside React state.

### Scale and cost

At 100,000 daily players, hosting comes to about $10 a month before processor time, image rendering and email. That assumes 8 API calls and 15 database rows written per player per day.

- API calls: 24 million a month. The $5 plan [includes 10 million and charges $0.30 per extra million](https://developers.cloudflare.com/workers/platform/pricing/). Static files are free.
- Rows written: 45 million a month, inside the [50 million included](https://developers.cloudflare.com/d1/platform/pricing/).
- Keep every crew query behind one module keyed by crew ID. If D1 write speed becomes the limit, crews can move to Durable Objects without touching the rest.
- Precompute the world average every 5 minutes with a scheduled job. Never calculate it per request.

## Safety, privacy and money

Launch for adults only, with named guesses and curated questions. Those three choices remove most of the risk in a game about judging friends.

### Age

- Ask for birth year on the first lock with a neutral picker that does not reveal the cutoff. Block anyone who could be under 18.
- Keep only the pass or fail result, not the birth year.
- Staying in the browser also defers app store work. Texas now requires developers to [check each user’s age category through the app store](https://www.privacyworld.blog/2026/11/app-store-age-verification-laws-your-questions-answered-updated/), with penalties up to $10,000 per violation. Alabama and California follow on January 1, 2027.
- Whether any of these laws reach a browser-only game is a question for a lawyer, before launch.

### People who never signed up

Players type in friends’ names, so those friends deserve control before they join.

- Accept first names or nicknames only, 12 characters at most, with no surnames, handles or numbers.
- Every link page shows **Take my name off this**, with no sign-in needed.
- Delete unclaimed names and their placements after 7 days.
- Block search engines from every crew page.

### Abuse

- Guesses are never anonymous.
- Filter names against a slur list, including common letter swaps. There is no other free text in version 1.
- Any member can leave, and the creator can remove a seat. Three reports hide a crew until it is reviewed.
- Rate limits per IP address and player: 10 crews a day, 30 claims an hour, 60 writes a minute. Crew codes use 6 characters from an alphabet without lookalikes, and failed lookups are limited too.

### Data

- Collect only what the data model lists. No advertising trackers, contact access or precise location.
- Store email as a keyed hash, and use the address only to send the code.
- **Delete my data** takes effect at once and removes answers, placements and names.
- Delete round-level data after 13 months.

### Making money

Version 1 is free with no ads. Add nothing paid until 30-day retention reaches the target in the metrics table.

1. **Crew pack:** $4.99 once per crew for themed question sets and paint colors. One person pays and everyone gets it.
2. **Sponsored day:** at most one a week, clearly labeled, and held to the same question rules.
3. **Year on the line:** a printed or digital keepsake of the crew’s year.

Never charge to see a guess, an answer or who made it.

## Build plan for Claude Code

Build in this order and stop at each gate. The line comes first because if dragging a name is not fun, nothing after it matters.

### Opening prompt

```
Read SPEC.md in full. Create CLAUDE.md from the standing rules in the
build plan, then give me a plan for milestone 1 only. Do not start
milestone 2 until I approve milestone 1 on my phone. If the spec is
silent or contradicts itself, ask me instead of guessing.
```

### Standing rules for CLAUDE.md

- The secrecy rule outranks every other requirement.
- Never invent players, answers, averages, activity or testimonials, including in demos that could be deployed.
- Run all Python with `uv`. Never call `pip` or a bare `python`.
- Write the test first for scoring, day rollover, secrecy and seat claims.
- Check every screen at 360, 390 and 768 px wide, with reduced motion on and off.
- Do not add features, dependencies or screens the spec does not name. Propose them instead.
- Keep secrets in Wrangler, never in the repository.
- A milestone is done when its checks pass in CI and it runs on a preview link.

### Milestone 1: the line

Build the line, markers, reveal and daily coats, using local data only.

- [ ] One thumb can place 7 names on a 360 px screen without misplacing any.
- [ ] Dragging holds 60 frames a second on a mid-range Android phone.
- [ ] Keyboard and screen reader users can set, hear and lock a value.
- [ ] **Gate:** five people try it, and at least four ask to do another question unprompted.

### Milestone 2: rounds and secrecy

Build the database, API, player cookie, scoring and day rollover.

- [ ] Tests cover every viewer and lock state, and no response leaks a hidden value.
- [ ] Repeating any write with the same key changes nothing.
- [ ] Rollover is correct in Honolulu, Dallas, London and Auckland, and across daylight saving changes.
- [ ] Two simultaneous claims on one seat give one success and one clear message.

### Milestone 3: crews and links

Build crew creation, claiming, sharing, previews and result images.

- [ ] A new person goes from tapping a link to seeing the reveal in under 45 seconds.
- [ ] Previews look right in iMessage, WhatsApp, Discord, Instagram and Slack.
- [ ] Sharing works, or falls back to copying, in Safari, Chrome and in-app browsers.
- [ ] A nudge carries the crew link, and the friend can answer and see the reveal on their own phone.
- [ ] **Gate:** three real group chats play for five days. At least two still play on day five without your prompting.

### Milestone 4: reasons to return

Build the crew record, streak, late reveals, world average and email backup.

- [ ] Records match a hand-calculated example of 5 players over 7 days.
- [ ] World average stays hidden below 100 answers.
- [ ] A player who clears their cookies can restore their seat by email.

### Milestone 5: ready for strangers

Build the age check, name filter, reports, deletion, admin page, metrics report and policies.

- [ ] Deleting a player removes every row that refers to them.
- [ ] A load test at 500 requests a second for 10 minutes has under 0.1% errors.
- [ ] Speed budgets are enforced in CI.
- [ ] `uv run tools/lint_questions.py` rejects a missing label, a duplicate or a banned topic.
- [ ] `uv run tools/report.py` prints every number in the metrics table.
- [ ] At least 60 approved questions are scheduled.

### Not in version 1

Native apps, push notifications, custom questions, chat, comments, public profiles, global leaderboards, AI-written questions shown without review, and payments.

## Launch, metrics and risks

Seed real group chats first, and look for public attention only once the loop works. A spike into a leaky loop is wasted.

### Launch order

1. **Ten chats.** Start ten crews among people you know, from different circles. Fix whatever makes someone ask “what do I do?”
2. **One hundred crews.** Offer it to clubs, meetups and student groups. Change one thing a week and watch K.
3. **Short video.** Post three clips a week of friends seeing their reveal on camera, with their permission. The gap number is the punchline.
4. **Makers and press.** Post the build story on Threads, X, Hacker News and daily-game directories. Dialed [started with a post on Threads and X](https://www.fastcompany.com/91541596/dialed-color-matching-game).
5. **World results.** Once answers are plentiful, publish one surprising average a week, with the number of answers behind it.

### Metrics

The retention targets are the “good” level in [a16z’s benchmarks for social apps](https://a16z.com/2023/03/03/how-to-benchmark-your-social-app/). The rest are estimates to correct with real data.

| Metric | Target | Stop and fix below |
| --- | --- | --- |
| New visitor locks an answer | 70% | 50% |
| Player who places friends and shares | 40% | 20% |
| Friends who claim a seat, per crew | 3.0 | 1.5 |
| Crews started per new player | 0.35 | 0.10 |
| **K** | **1.05** | **0.4** |
| Day 1 retention | 60% | 40% |
| Day 7 retention | 40% | 20% |
| Day 30 retention | 25% | 10% |
| Crews with 2 or more players on day 7 | 50% | 25% |

**Decision point:** after 500 crews started by people you do not know, look at K and day 7 retention. If either is still below its floor after two focused rounds of changes, stop and rethink the concept.

### First experiments

Run one at a time, and only on new crews.

1. Invite wording: “I put you all on the line” against “Which one of you is a 12?”
2. Second-crew button: right after the reveal, or after placing everyone back.
3. First question: the day’s question, or a proven opener for brand-new players.
4. A rotating picker who chooses tomorrow’s question from three options.

### Main risks

| Risk | Response |
| --- | --- |
| The concept is copied quickly | Speed, voice and crew history. The mechanic itself cannot be protected. |
| Crews fade after the first week | Test the rotating picker before building anything new |
| A placement hurts someone | Question rules, named guesses, easy exit, teasing aimed at the guesser |
| In-app browsers lose players’ identity | Email backup and creator-approved reclaim |
| Questions run dry | Keep 60 scheduled; retire any where most answers bunch together |

### Decide before launch

- [ ] Is the name free? A web search found no app called Put You At. The domain and trademark have not been checked.
- [ ] Has a lawyer reviewed the age check, the policies and the use of friends’ names?
- [ ] Which company owns the product and signs the accounts?
- [ ] Who approves questions each week?

## Decisions since the first draft

These override the text above where they differ.

| Date | Decision |
| --- | --- |
| Dec 26, 2026 | Milestone 1 is played by passing the phone: one person places friends, then each friend answers and sees a real reveal. |
| Dec 26, 2026 | Test builds have a hidden **Next question** control. Tapping the question three times shows it. It is absent from production builds. |
| Dec 26, 2026 | Placements lock one name at a time, in order. |
| Dec 26, 2026 | Crowded names stagger on both sides of the line, with leaders to their true positions. While a name is being placed, locked names stay on the left so the right side is free for the active one. |
| Dec 26, 2026 | Nudges are part of version 1. See "Nudges". |
| Dec 26, 2026 | Milestone 1 approved by the owner. |
| Dec 26, 2026 | A player answers each date once. Each crew shows its own current date's question, and that answer counts in every crew when the crew reaches the date. |
| Dec 26, 2026 | The data model gains an age-passed field on `players`, a table for retry keys, and in milestone 4 a table for email codes. Birth year is never stored. Someone who fails the age check gets no player record. |
| Dec 26, 2026 | The age check, data deletion and **Take my name off this** are built in milestone 3, before its gate. |
| Dec 26, 2026 | Milestone 2 approved. Milestone 3 also builds the rate limits. Reopening a seat deletes that day's placements on it. |
| Dec 26, 2026 | Crews on separate phones replace passing the phone, and the hidden **Next question** control is gone. |
| Dec 26, 2026 | The average in the result message waits until two friends are revealed. |
| Dec 26, 2026 | When a player leaves, a crew they started passes to its longest-standing other member. A crew with nobody else in it is deleted. |

### Still open

- **Copy to approve:** the lines a guesser sees: “3 off. Have you been following Jesse?”, “11 off. You pay attention.”, “24 off. Ask more questions.”, “37 off. Have you met Jesse?”
- **Milestone 4:** two people who share two crews can see each other's answer in one, then place perfectly in the other. Proposed: count only a player's first placement of someone each day toward the crew record.
- **Before launch:** the starter questions are still drafts, and `#41`-style numbering needs a launch date. Only approved questions can be scheduled outside local testing.
