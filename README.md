# NYE Superlative Feud

A Family Feud–style party game where the board is built from your own group's
anonymous votes. Two pages, no server:

| Page | Who opens it | What it does |
|---|---|---|
| `vote.html` | everyone, beforehand | Anonymous ballot. Pick a top three per superlative. |
| `index.html` | the host, on the night | The game board. Pulls the tallied votes and plays. |

Votes live in a Google Sheet. The board reads that sheet directly from the
browser, so there is nothing to host beyond static files — GitHub Pages is enough.

---

## How the pieces fit

```
          vote.html                 Google Form
        (custom ballot)            (the no-code option)
               |                           |
               |  POST                     |  built in
               v                           v
        Apps Script Web App  ------>  Google Sheet
          (apps-script/Code.gs)      "Form Responses 1"
                                           |
                                           |  public CSV read
                                           v
                                      index.html
                                     (game board)
```

Both routes write the **same 37-column shape** into the same tab, so you can use
one, the other, or both at once. The board does not care which produced a row.

---

## Setup

### Step 1 — Make the sheet

Create a Google Sheet. Grab its ID from the URL:

```
https://docs.google.com/spreadsheets/d/  THIS_LONG_STRING_IS_THE_ID  /edit
```

Then **share it so the board can read it**:

> Share → General access → **Anyone with the link** → **Viewer**

This step is not optional. Without it the board's fetch returns `401` and the
import fails with "Failed to fetch". It is the single most common thing to get
wrong.

Finally, put the ID into `index.html`:

```js
const SHEET_ID = "your_sheet_id_here";
```

### Step 2 — Pick a voting route

You only need one. Route A is nicer to use; Route B takes about twenty minutes
and no code.

---

### Route A — `vote.html` + Apps Script *(recommended)*

A styled, mobile-first ballot that matches the game board: one superlative per
screen, tap three names, review, submit.

1. Open your sheet → **Extensions → Apps Script**.
2. Replace the contents of `Code.gs` with [`apps-script/Code.gs`](apps-script/Code.gs). Save.
3. **Deploy → New deployment → Web app**, with:
   - **Execute as:** Me
   - **Who has access:** **Anyone** ← must be *Anyone*, not *Anyone with a Google account*
4. Authorise it when prompted. Copy the `/exec` URL.
5. Paste that URL into the top of `vote.html`:

```js
const SCRIPT_URL = "https://script.google.com/macros/s/AKfy.../exec";
```

6. Edit `PROMPTS` and `ROSTER` in the same config block to match your group.
7. Send everyone `https://<you>.github.io/<repo>/vote.html`.

The script writes the header row automatically on the first ballot.

> **Re-deploy after every edit.** Apps Script keeps serving the old version
> otherwise: *Manage deployments → edit (pencil) → Version: New version → Deploy.*

### Route B — Google Form

1. Open [`google-form/question-titles.txt`](google-form/question-titles.txt). It
   lists the 36 question titles and the answer options, generated from the same
   `PROMPTS` and `ROSTER` as `vote.html`.
2. Build a Google Form with those questions as dropdowns. **Copy the titles
   exactly** — the board keys off the trailing `[Pick 1]` / `[Pick 2]` / `[Pick 3]`.
3. In **Settings → Responses**, turn **off**:
   - Collect email addresses
   - Limit to 1 response *(it forces a Google sign-in, which ends anonymity)*
   - Allow response editing
4. **Responses → Link to Sheets**, pointing at your sheet. Make sure the tab
   ends up named `Form Responses 1`.

If you change `PROMPTS` or `ROSTER`, regenerate the titles rather than editing
them by hand, so the two stay in step.

---

## Step 3 — Run the game

Open `index.html`, hit **Import Form Votes**, leave the tab on
`Form Responses 1`, and press **Fetch Votes**. The badge flips from
*Demo Survey* to a live ballot count.

Controls: `1`–`5` reveal answers, `X` adds a strike, `S` toggles steal mode,
`←` / `→` change rounds.

The board ships with a demo survey so you can rehearse before any real votes
exist. **Demo: ON** in the header means you are not looking at live data.

---

## Anonymity — what is and isn't guaranteed

**What holds up.** No ballot carries a name, an email, or an account. An Apps
Script web app deployed to *Anyone* receives no caller identity, so there is
nothing to log even by mistake — `Code.gs` stores only a timestamp and the
picks. A Google Form with email collection off behaves the same way.

**What to know.**

- Making the sheet link-viewable means the **raw ballot rows are publicly
  readable** by anyone with the sheet ID, which is visible in `index.html`.
  Those rows are anonymous, so this is a *spoiler* risk, not a privacy one. If
  it bothers you, keep ballots in a separate sheet from anything else.
- **Nothing prevents ballot stuffing.** Anything that enforces one-vote-per-person
  needs to know who people are, which is exactly what we gave up. `vote.html`
  sets a `localStorage` flag that stops honest double-submits on the same
  device and nothing more. For a party among friends that is the right trade;
  don't use this to elect anyone.
- Timestamps are recorded. If two people vote minutes apart and you know the
  order they picked up their phones, that is a weak de-anonymising signal.
  Delete the Timestamp column after voting closes if you care.

---

## Troubleshooting

| Symptom | Cause |
|---|---|
| `Failed to fetch` on import | Sheet isn't shared as *Anyone with the link → Viewer*. |
| `Google returned an auth/HTML page` | Same as above — Google served a login page instead of CSV. |
| `0 votes have been submitted yet` | Tab parsed fine but is empty, or titles are missing `[Pick n]`. |
| Ballot says "isn't connected yet" | `SCRIPT_URL` is still blank in `vote.html`. |
| Ballot fails to send | Deployment isn't set to **Anyone**, or you edited `Code.gs` without re-deploying. |
| `fell back to START HERE` | The tab name doesn't match; check for a trailing space. |
| Prompts appear out of order | The board orders by first appearance in the header row, not by the leading number. |

A quick way to confirm the backend is alive: open the `/exec` URL in a browser.
It should return `{"ok":true,"service":"nye-feud-ballot", ...}`.

---

## Credits

The game board in `index.html` is adapted from
[AustinEel/nye-ffeud-2026](https://github.com/AustinEel/nye-ffeud-2026). The
ballot page, the Apps Script backend and the Google Form generator are additions
to it; the board's own vote parsing and gameplay are unchanged apart from a
configurable sheet ID.
