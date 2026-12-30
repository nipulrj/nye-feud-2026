# NYE Superlative Feud

A Family Feud–style party game built from your own group's anonymous votes.
Three files, no server:

| File | Who opens it | What it does |
|---|---|---|
| `vote.html` | everyone, beforehand | Anonymous ballot. Three ranked names per question. |
| `index.html` | the host, on the night | The game board. Shuffles rounds, runs Fast Money. |
| `results.html` | the host, **afterwards** | Full poll tally — the receipts. Spoilers. |
| `questions.js` | you, once | Sheet ID, script URL, roster, questions, rules. **Edit this and nothing else.** |
| `feud-data.js` | nobody | Shared sheet-reading and tallying, used by the board and the results page. |

Votes live in a Google Sheet that the pages read straight from the browser,
so GitHub Pages is enough to host the whole thing.

---

## The game

**35 questions in four tiers.** A shuffled game draws 10 of them, plus 5 for
Fast Money, so most of the bank sits out any given game:

| Tier | Drawn from pool |
|---|---|
| Warm-up | 2 of 7 |
| Heating Up | 3 of 10 |
| Spicy | 3 of 10 |
| No Mercy | 2 of 8 |

### Playing twice

**Play Again** starts a second game on the same votes: scores stay on the
board, everything else resets, and the 15 questions are ones the room has not
seen tonight. The bank is sized for exactly this — two games is 30 questions
of 35, and the tiers are balanced so neither Heating Up nor Spicy runs dry on
the second draw.

A third game has to repeat; the board says how many and carries on rather than
dealing a short game. The night's history is saved with the rest of the state,
so a refresh mid-second-game doesn't lose track of what's been asked.
**Reset Game** clears it along with everything else.

Every round scores at face value. The tiers set the running order, so the
game escalates from mild to savage, but a No Mercy answer is worth exactly
what a Warm-up one is — the board stays readable and a late round can't
swallow the whole game.

Then **Fast Money**: five questions, both teams, drawn fresh from the same
tiers — 2 Heating Up, 2 Spicy, 1 No Mercy. The draw skips whatever the main
ten already took, so no question comes up twice in a night, and the ending
is different every game.

**Press Shuffle Game** for a fresh draw, or **Choose Questions** to pick them
by hand. The picker greys out anything nobody has voted on yet, and a shuffle
never lands on one.

### Survey and scoring

Everyone ranks **three different people** per question, and not themselves —
the ballot asks who you are up front and dims your own name everywhere.
First choice is worth **3 points**, second **2**, third **1**, so each ballot
spends 6 points a question and with 10 voters one question tops out at 54
(nine voters, since you can't pick yourself).

Three ranked picks spread the votes further than two did, which is what makes
a six-tile board worth having: with only two picks most questions named four
or five people, so the bottom tiles were often empty.

The board shows **everyone who got at least one vote, up to 6**, so it sizes
itself to the survey: six tiles when six people were named, two tiles when only
two were. Ties at the cut-off break alphabetically, so the same votes always
draw the same board.

### At the table (5 v 5)

- **Face-off** — one player a side; higher answer takes control.
- **Guessing** — down the line, 5 seconds each, no conferring.
- **Strikes** — **two**, not three. Three makes a 4-answer board far too easy.
  The second strike arms the steal automatically.
- **Steal** — the other team huddles 10 seconds and gives one answer. On the
  board, they take the whole pot.

**Award Pot** gives the round's revealed points to a team. Next to it, each
team has a **− [amount] +** box for everything else — type any number and add
or subtract it. There are no fixed ±5 buttons, because points come from real
vote counts and no one amount is the right one. Scores never go below zero.

Roughly 2–3 minutes a round, so about 30 minutes plus Fast Money.

> If the host is one of the 10 they have seen the results, so they shouldn't
> play. That makes it 5 v 4, with someone on the short team going twice in
> the face-offs.

### Setup Test

**Setup Test** loads one fixed question with four known answers and no survey
data behind it. Reveal all four tiles, take a strike, trigger the steal, award
the pot — if that all works, the board is fine and anything still wrong is in
the sheet connection, not the game.

### Saving

The whole game is written to `localStorage` as you play, so a refresh, a closed
tab or a sleeping laptop costs nothing — reopen the page and you're back on the
same round with the same scores, tiles and strikes. **Reset Game** clears all of
it and starts over on demo votes; it asks first.

### The receipts — `results.html`

Opens the same sheet with the same tallying code as the board and shows the
**complete** poll: every person named on every question, their point total, and
a dashed line marking where the board cut off. Gold rows made the board, grey
rows got votes and missed. Settle any "no way that was the answer" argument by
pointing at it.

It covers both routes at once, since `vote.html` and the Google Form write to
the same tab. **Print / Save PDF** and **Download CSV** give you a copy that
outlives the sheet.

> It sits behind a spoiler gate for a reason: it gives away every answer. Don't
> open it until the game is over, especially if you're hosting.

### Voting audit

Same page, above the tally, and safe to look at before the game — it shows who
*voted*, never what they voted for. Each submission writes a row to a
`Ballot Log` tab: the voter's name, a timestamp, and a random token for the
browser they used. The panel shows how many of the roster are in and names
whoever is still missing, so you know who to chase without asking the room.

A token means **a browser that has voted**. It isn't a phone ID, a person or an
IP — a web page can't see any of those. Incognito, a different browser or
cleared site data all produce a new one, and the tokens themselves are random,
so the log tells you *how many* ballots are in, never *whose*.

**Clear log & unlock phones** wipes the log, which reopens the ballot on every
phone that already voted, the next time they load the page. It needs the
`ADMIN_KEY` you set in Apps Script. It does **not** delete the ballots — someone
who votes again after a clear is counted twice, so use it to hand a shared
phone to the next person, not to let someone redo their answers.

> Route B (Google Form) has no audit log; Forms doesn't call the script. Use
> the Form's own response count instead.

---

## Setup

### Step 1 — the sheet

Create a Google Sheet and take its ID from the URL:

```
https://docs.google.com/spreadsheets/d/  THIS_LONG_STRING_IS_THE_ID  /edit
```

Share it so the board can read it:

> Share → General access → **Anyone with the link** → **Viewer**

Not optional. Without it the board's fetch returns `401` and the import fails
with "Failed to fetch" — easily the most common thing to get wrong.

Put the ID at the top of `questions.js`:

```js
var SHEET_ID = "your_sheet_id_here";
```

### Step 2 — pick a voting route

Both write the same columns to the same tab. Use either, or both at once.

#### Route A — `vote.html` + Apps Script *(recommended)*

A styled, mobile-first ballot: one question a screen, tap three names, review,
submit.

1. Sheet → **Extensions → Apps Script**.
2. Replace `Code.gs` with [`apps-script/Code.gs`](apps-script/Code.gs). Save.
3. **Deploy → New deployment → Web app**:
   - **Execute as:** Me
   - **Who has access:** **Anyone** ← must be *Anyone*, not *Anyone with a Google account*
4. Authorise, then copy the `/exec` URL into `questions.js`:

```js
var SCRIPT_URL = "https://script.google.com/macros/s/AKfy.../exec";
```

5. *Optional, but needed for the "clear log" button:* **Project Settings →
   Script properties → Add**, property `ADMIN_KEY`, value any phrase you like.
   It lives in Apps Script, never in the repo, so publishing the site can't
   leak it. Leave it unset and clearing is refused outright.
6. Send everyone `https://<you>.github.io/<repo>/vote.html`.

The script writes the header row itself on the first ballot.

> **Re-deploy after every edit** or the old version keeps serving:
> *Manage deployments → pencil → Version: New version → Deploy.*

#### Route B — Google Form

[`google-form/question-titles.txt`](google-form/question-titles.txt) lists the
58 question titles and the answer options, generated from `questions.js`.

1. Build a Form with those as dropdowns, titles copied **exactly** — the board
   keys off the trailing `[Pick 1]` / `[Pick 2]`.
2. **Settings → Responses**, turn **off**: Collect email addresses, Limit to 1
   response *(it forces a sign-in and ends anonymity)*, Allow response editing.
3. **Responses → Link to Sheets**, tab named `Form Responses 1`.

### Step 3 — run it

Open `index.html`, **Import Votes**, leave the tab on `Form Responses 1`,
**Fetch Votes**. It shuffles a fresh 10-round game on import.

Keys: `1`–`5` reveal, `X` strike, `S` steal, `←`/`→` change round.

---

## Changing the questions or roster

Everything lives in `questions.js` — roster, the four tiers, Fast Money, how
many rounds each tier contributes, pick weights, board size, strike count.
After editing it, regenerate the Form titles so the two can't drift:

```powershell
node tools/gen-form-titles.js
```

Changing `PICKS_PER_QUESTION` or `PICK_WEIGHTS` needs **no** Apps Script
re-deploy — the script stores names only, and the board applies the weights.

> **If you add, remove or reword a question after anyone has voted, clear the
> `Form Responses 1` tab — header row included.** The script writes the header
> once from the question text and never rewrites it, so an old header has no
> column for a new question. It now refuses a ballot that doesn't fit rather
> than dropping the extra answers, but that means voting is broken until you
> clear the tab. Clearing it also throws away the ballots already in, which is
> why it's worth settling the question list before you send the link.

---

## Password on the host's pages

`index.html` and `results.html` show nothing until a password is entered.
`vote.html` has **no** password — everyone needs to reach the ballot.

The password is **not written in this repo** — only its SHA-256 hash is, in
`BOARD_PASS_SHA256` in `questions.js`, and a hash cannot be read backwards.
To set a new one, hash your phrase and paste the result over it:

```powershell
$p = "your phrase here"
[BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($p))).Replace("-","").ToLower()
```

One unlock covers both pages and is remembered on that device, so a refresh
mid-game doesn't ask again. The **Lock** button on either page forgets it —
worth using if you opened the board on someone else's phone.

> **What this is:** a door that keeps a curious guest off the board.
> **What it isn't:** real security. The site is static and public, so the hash
> ships to every visitor and can be attacked offline — a phrase is worth far
> more than a short word. The votes also sit in a link-viewable sheet whose id
> is in `questions.js`, so the gate doesn't make them unreachable, it just
> stops someone wandering onto the answers.

## What each page keeps on your device

Five `localStorage` keys in all, none of which leaves the device.

| Key | Page | What it holds |
|---|---|---|
| `nye-feud-voter-name` | ballot | the name picked from the dropdown |
| `nye-feud-ballot-draft` | ballot | picks so far, ~700 bytes, deleted once the ballot sends |
| `nye-feud-voter-token` | ballot | a random id marking this browser as having voted |
| `nye-feud-state` | board | the whole game: scores, rounds, tiles, Fast Money, questions used |
| `nye-feud-unlocked` | board + results | that the password was entered on this device |

The draft is what lets someone close the tab, lock the phone or refresh
without losing 35 questions of work. It is written on every tap, with no
delay, so even a phone dying mid-ballot loses nothing.

What it cannot survive is a change of browser: storage is per browser, per
site, so starting in a messaging app's in-app browser and finishing in Safari
begins again from nothing. For that there is a **resume code** at the bottom
of the ballot -- the same picks as a 117-character string to send yourself
and paste in anywhere. It carries the name, the picks and the question you
were on, and it is stamped with the question list, so a code written against
different questions is refused rather than misfiled. The code holds roster
positions, not names, so it gives nothing away if someone else sees it. It is stamped with the question list it
was written against, so if the host edits the questions an old draft is
dropped rather than putting answers on the wrong questions, and every name in
it is checked against the roster on the way back in. Choosing a different name
on a shared phone wipes it, so nobody inherits the last person's picks.

## Messages

Everything the board says -- a right or wrong guess, the steal banner, the
notice when a game is restored -- appears in one band between the scores and
the question card. The band holds a fixed height whether or not anything is
showing, so a message coming and going never shifts the tiles under the
host's cursor. Its height is the steal banner's, and while that banner is up
it has the band to itself; a toast would otherwise stack beneath it.

## Covering Fast Money

Both teams answer the same five questions, so the pair waiting their turn
must not read them off the laptop, and a score appearing beside a name tells
the room the answer landed.

Both start **covered**, and a fresh draw re-seals them, so a host who never
touches the buttons is still safe. Click any single question or score to
uncover just that one, and click it again to put it back -- uncover each
question as you ask it.

**Show / Hide Questions** covers or shows all five; **Show / Hide Scores**
covers every point value, the team total and the summary cards with it.
Alongside them **Hide Player 1** blanks player 1's picks while you type
player 2's. All three read the same way round: a monkey to cover, an eye to
show.

The two are independent, so you can show a question while its score stays
hidden. Both are saved with the rest of the game.

## Team names

Names are stored uppercase, not merely styled that way. The team card used
`text-transform` in CSS while the stored string kept whatever was typed, so
the card showed HELLOWORDL and the face-off panel, steal banner, toasts and
Fast Money tabs all showed HellOwordl. Normalising at the one point where a
name is stored keeps every reader in step, including ones added later.

## The face-off (pass or play)

Every round opens with a duel, the way the televised game does. One player
from each team steps up, the host reads the question, and the first to buzz
in answers.

The board does not decide who buzzed first -- that is the buzzer app's job,
or the host's ear. Tap the team that got there and the panel takes it from
there:

- The **top answer** ends it at once. Nothing beats #1.
- **Any other answer** earns the other side a rebuttal: one guess, and the
  better-ranked of the two takes the board.
- **A miss** simply passes the turn over. A hit of any rank then wins it.
- **Both miss** and it becomes sudden death: the turn keeps passing back and
  forth, and the first answer that lands, wherever it ranks, ends the
  face-off for that team.

The rebuttal belongs to the opening hit alone. Once both sides have missed,
nobody has earned the right to be answered, so the next answer on the board
settles it outright. Play or pass comes up the same way however it ended.

Face-off answers reveal normally and count toward the pot. A wrong one costs
nothing but the turn -- **no strikes during the face-off**, because nobody
owns the board yet. Strikes begin once play or pass is chosen.

The winner then picks **Play** to keep the board or **Pass** to hand it over,
and the round becomes ordinary play. *Skip the face-off* jumps straight to
that for a round you would rather just play.

Steal is entered by striking out. There is no button for it.

One answer settles it, and the board awards the pot itself: name someone on
the board and the stealing team takes the whole pot, miss and it goes to the
team that built it. Either way the round is over, the banner goes, the
strikes reset, and the winning team becomes active. A miss is not a third
strike -- there is nothing left to strike out of.

A name already revealed still counts as a hit; it is on the board, which is
the only question a steal asks. Clear X's backs the whole thing out if the
steal was triggered by mistake.

## Icon

The tab icon is the Family Feud logo, supplied as a stock PNG whose
transparency was faked with a painted-on checkerboard. It was cut out by
flooding from the borders rather than keying out light pixels, so the white
ring inside the oval survived, then padded square and resized.

`favicon.ico` (16/32/48), `favicon-32.png`, `apple-touch-icon.png` (180) and
`icon-512.png`, linked from all three pages. The logo is nearly 2:1, so a
square icon letterboxes it; it reads well at 32 and above and is a blue
smudge at 16, which is the best a wide logo does in a cramped tab strip.

The logo is Fremantle's trademark. Fine for a private party page; not
something to put on anything public or commercial.

## Tiles

Tiles turn over rather than appearing. The flip was always in the stylesheet
but never once played: `renderBoard` rebuilds the grid from scratch, so a
tile revealed by a guess was *created* already wearing `.revealed` and the
browser had no change to animate. A tile is now built face-down and turned
over on the next frame, which is what gives the transition something to work
from. Tiles already showing stay put, so a re-render never replays them.

**Reveal All** is greyed out until the pot is awarded. It is one click from
giving the whole board away and it sits where the host's hand already is, so
it stays locked through the round and through a steal, and locks again the
moment the next round starts.

Once it is live, it turns the unplayed answers over from the bottom up, two
seconds apart, so the round finishes on the best answer nobody got instead
of dumping the board at once. Each tile dings as it lands. It disables
itself while it runs, and leaving the round part-way through cancels the
rest rather than firing tiles at a board that has moved on.

## Sound

`good-answer.mp3` plays on every right answer -- a correct guess, a tile
revealed by hand, Reveal All, a Fast Money answer -- and `wrong-answer.mp3`
on a strike, whether from a wrong guess or the Strike button. Both are
fetched when the page loads, and each play uses a clone so three quick
reveals overlap rather than cutting each other off. If either file is
missing the board falls back to its built-in tone rather than going silent.
The speaker button mutes everything, clips included.

Filling in Fast Money is silent. Those answers are typed in from the sheet a
dropdown at a time, so a ding on each one is noise rather than feedback --
only awarding the points makes a sound.

Winning a round still uses the built-in fanfare; drop in a file and wire it
to `sfxFanfare` the same way if you want one.

## Ties on the board

Answers are ordered by points, and names level on points are ordered
alphabetically. That is cosmetic while both are on the board -- they are worth
the same -- so it is only there to stop the host's ordering hinting at which
name is the "better" answer.

Where it would not be cosmetic is the cut. With ten ballots a tie lands on the
sixth slot in about 38% of questions, and dropping one of two identical scores
on alphabetical order alone would be arbitrary. So the board runs long
instead: everyone level with the last slot goes up. Boards come out 6 tiles
62% of the time, 7 at 28%, 8 at 8%, and 9 or 10 in under 2%.

## Anonymity -- what holds and what doesn't

Both tabs are written once per submission, so for a while ballot N lined up
with log entry N and anyone with the sheet link could read who voted for whom.
Two things close that: ballots are inserted at a **random row** rather than
appended, and the ballot's timestamp is the **date only**, so it cannot be
paired with the log's to-the-second one. Nothing is left to match on.

A ballot written before that fix still carries a full timestamp. Run the
scrub once to coarsen it and shuffle the rows:

    <script url>?action=scrub&key=<your ADMIN_KEY>

With only one ballot in the sheet there is nothing to hide -- one row and one
name means it is theirs. It becomes anonymous once others have voted.


**Holds.** No row of picks carries a name, email or account. Voters do choose
their name from a dropdown, but it is written only to the `Ballot Log` tab,
never to the `Form Responses 1` row holding their answers, and the two tabs
share no key that would join them — the browser token is random and the
timestamps are seconds apart at most. So the sheet shows *who voted* and
*what the group said*, never *who said what*. An Apps Script web app deployed
to *Anyone* receives no caller identity, so there is nothing else to leak.

**Doesn't.**

- A link-viewable sheet means the **raw ballot rows are publicly readable** by
  anyone with the ID, which is in `questions.js`. The rows are anonymous, so this
  is a spoiler risk rather than a privacy one.
- **Double voting is blocked by name, not by identity.** The ballot asks who
  you are and `Code.gs` rejects a second ballot from a name already in the log,
  checked inside a lock so two phones can't race. That survives a new phone, a
  cleared browser and incognito, which the old `localStorage` marker did not.
  What it can't do is stop someone **picking a name that isn't theirs** —
  nothing here proves identity, and nothing anonymous could. It stops the
  honest double-submit and the accidental resubmit, which are the cases that
  actually happen. Two ways past it on purpose: add `?again=1` to the URL, or
  clear the ballot log from the results page, which frees every name at once.

  If you ever need this enforced, hand each person a one-time code and have
  `Code.gs` reject a code it has already seen — still anonymous (the code says
  *a valid voter*, not *who*), but it means distributing codes.

- **The audit log records browsers, not people.** Its tokens are random and
  carry no link to a name or a ballot row. It does record *when* each ballot
  arrived, which is the same weak timing signal as the Timestamp column below.

- Voting for yourself is blocked in the UI: your own name is dimmed once you
  pick it from the dropdown. That is a nudge, not a guarantee.
- Timestamps are stored. If you know who picked up their phone when, that is a
  weak de-anonymising signal. Delete the Timestamp column after voting closes
  if it matters.

---

## Troubleshooting

| Symptom | Cause |
|---|---|
| `Failed to fetch` on import | Sheet isn't *Anyone with the link → Viewer*. |
| `Google returned a login page` | Same thing — Google served HTML, not CSV. |
| `nobody has voted yet` | Tab parsed fine but is empty, or titles lack `[Pick n]`. |
| Questions greyed out in the picker | No votes for them yet. |
| Fewer than 10 rounds shuffled | A tier doesn't have enough voted-on questions. |
| Ballot says "isn't connected yet" | `SCRIPT_URL` still blank in `questions.js`. |
| Ballot shows "Thanks for voting" | That device already voted. Add `?again=1` to the URL. |
| Results page says nothing loaded | Same sheet-sharing problem as the board. |
| Ballot won't send | Deployment isn't **Anyone**, or you edited `Code.gs` without re-deploying. |
| Board is blank after an edit | A saved game from the old `questions.js`. Press **Reset Game**. |

Open the `/exec` URL in a browser to check the backend is alive — it should
return `{"ok":true,"service":"nye-feud-ballot", ...}`.

---

## Credits

The board in `index.html` began as
[AustinEel/nye-ffeud-2026](https://github.com/AustinEel/nye-ffeud-2026) and has
been substantially reworked since: tiered question bank, shuffle and manual
picker, two-pick weighted survey, top-4 board with tie handling, two strikes,
Fast Money, setup test and save/restore. The ballot page, results page, Apps
Script backend, shared data layer and Form generator are new.
