# NYE Superlative Feud

A Family Feud–style party game built from your own group's anonymous votes.
Three files, no server:

| File | Who opens it | What it does |
|---|---|---|
| `vote.html` | everyone, beforehand | Anonymous ballot. Two names per question. |
| `index.html` | the host, on the night | The game board. Shuffles rounds, runs Fast Money. |
| `questions.js` | you, once | Roster, questions, weights, board rules. **Edit this and nothing else.** |

Votes live in a Google Sheet that the board reads straight from the browser,
so GitHub Pages is enough to host the whole thing.

---

## The game

**24 questions in four tiers.** A shuffled game draws 10 of them:

| Tier | Drawn | Worth |
|---|---|---|
| Warm-up | 2 | Regular |
| Heating Up | 3 | Regular |
| Spicy | 3 | **Double** |
| No Mercy | 2 | **Triple** |

Then **Fast Money**: five more questions, both teams, at face value — no
multiplier, so it sharpens the ending instead of drowning out the triples.

**Press Shuffle Game** for a fresh draw, or **Choose Questions** to pick them
by hand. The picker greys out anything nobody has voted on yet, and a shuffle
never lands on one.

### Survey and scoring

Everyone names **two different people** per question. Voting for yourself is fine.
First name is worth **2 points**, second is worth **1**, so with 10 voters a
single question tops out at 30.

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

Put the ID in `index.html`:

```js
const SHEET_ID = "your_sheet_id_here";
```

### Step 2 — pick a voting route

Both write the same columns to the same tab. Use either, or both at once.

#### Route A — `vote.html` + Apps Script *(recommended)*

A styled, mobile-first ballot: one question a screen, tap two names, review,
submit.

1. Sheet → **Extensions → Apps Script**.
2. Replace `Code.gs` with [`apps-script/Code.gs`](apps-script/Code.gs). Save.
3. **Deploy → New deployment → Web app**:
   - **Execute as:** Me
   - **Who has access:** **Anyone** ← must be *Anyone*, not *Anyone with a Google account*
4. Authorise, then copy the `/exec` URL into `vote.html`:

```js
const SCRIPT_URL = "https://script.google.com/macros/s/AKfy.../exec";
```

5. Send everyone `https://<you>.github.io/<repo>/vote.html`.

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

---

## Anonymity — what holds and what doesn't

**Holds.** No ballot carries a name, email or account. An Apps Script web app
deployed to *Anyone* receives no caller identity, so `Code.gs` has nothing to
log even by accident; it stores a timestamp and the picks. A Google Form with
email collection off behaves the same.

**Doesn't.**

- A link-viewable sheet means the **raw ballot rows are publicly readable** by
  anyone with the ID, which is in `index.html`. The rows are anonymous, so this
  is a spoiler risk rather than a privacy one.
- **Nothing stops ballot stuffing,** and nothing can enforce "don't vote for
  yourself" — both need to know who people are, which is what we gave up.
  `vote.html` sets a `localStorage` flag that stops honest double-submits on
  one device and no more. Fine among friends; don't elect anyone with it.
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
| Ballot says "isn't connected yet" | `SCRIPT_URL` still blank in `vote.html`. |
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
Fast Money, setup test and save/restore. The ballot page, Apps Script backend
and Form generator are new.
