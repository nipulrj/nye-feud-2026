/* =========================================================================
   SHARED QUESTION BANK
   Loaded by both index.html (the board) and vote.html (the ballot), so the
   two can never drift out of step. Edit this file and nothing else to change
   the roster or the questions.
   ========================================================================= */

/* ---------------------------------------------------------------------------
   CONNECTION SETTINGS -- the only two values you must fill in.
   --------------------------------------------------------------------------- */

/* Your Google Sheet ID: the long string in the sheet URL between /d/ and /edit.
   Used by index.html (the board) and results.html (the evidence page).
   The sheet must be shared "Anyone with the link can view". */
var SHEET_ID = "1-F6ZCE3s1nHt5xIJKI19TmY1rRYvDl-TPh5ZXmMB4GU";

/* The Apps Script Web App URL that receives ballots, ending in /exec.
   Used by vote.html. Leave blank if you are collecting votes with a Google Form. */
var SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwT7y_sjIXOrTPu3rxcOkRb4wrKc2DEpB4epS560QkI0zwIgzQzc-gOASZCi0mKMQsI/exec";

/* Everyone who can be voted for. */
/* SHA-256 of the password for index.html and results.html, lowercase hex.
   The ballot has no password -- everyone needs to reach it.

   The password itself is not written down anywhere in this repo, which is
   public. Only this hash is, and a hash cannot be read backwards.

   To set a new one, hash your phrase and paste the result here. PowerShell:

     $p = "your phrase here"
     [BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().
       ComputeHash([Text.Encoding]::UTF8.GetBytes($p))).Replace("-","").ToLower()

   This is a deterrent, not a lock: the hash ships to every visitor and the
   votes also sit in a link-viewable sheet. See the header of gate.js. */
var BOARD_PASS_SHA256 = "ef68b87f7f920a6901bd002962db86dd46da8d1e5c10f5ff37223a14fd2206b8";

var ROSTER = [
  "Austin C", "Austin D", "Benson", "Grace", "Hank",
  "Jeanette", "Kellie", "Lydia", "Mike", "Nipul"
];

/* How many different people each voter names per question, and what each name
   is worth. Ranked: first choice 3, second 2, third 1, so a ballot spends 6
   points a question and 10 voters put at most 60 on one question.
   Changing these needs no Apps Script re-deploy -- the script stores names
   and the board applies the weights -- but changing PICKS_PER_QUESTION does
   change the sheet's column count, so clear the tab first. */
var PICKS_PER_QUESTION = 3;
var PICK_WEIGHTS = [3, 2, 1];                                  // 1st, 2nd, 3rd
var POINTS_PER_BALLOT = PICK_WEIGHTS.reduce(function (a, b) { return a + b; }, 0);  // 6

/* The most answers the board will ever show. It shows fewer whenever fewer
   people were named: if a question only drew two names, only those two tiles
   appear. Ties at the cut-off are broken alphabetically so the board is
   the same every time it is drawn. */
var BOARD_SIZE = 6;

/* The fewest points a name needs before it earns a tile at all.

   A ballot gives 3 points to a 1st pick, 2 to a 2nd and 1 to a 3rd, so at 3
   a name needs someone to have put them first, or two people to have named
   them at all. At 1 -- the old behaviour -- a single person's 3rd pick was
   enough, which filled boards with names nobody else had thought of.

   Higher means thinner boards: at 3, roughly two thirds of questions still
   fill all six tiles and the rest run shorter. It also means the tiles no
   longer add up to 100%, since the votes below the floor are not shown. */
var MIN_TILE_POINTS = 3;

/* Strikes before control passes. Two, not three: with 10 names and a
   4-answer board, three strikes makes clearing it far too easy. */
var MAX_STRIKES = 2;

/* ---------------------------------------------------------------------------
   THE MAIN GAME -- 35 questions in 4 tiers.
   "play" is how many of that tier a shuffled game draws.
   Every round scores at face value; tiers set the order, not the points.
   2 + 3 + 3 + 2 = 10 rounds, so most of the bank sits out any given game.
   Tiers are sorted by how much a question stings, not by subject.
   --------------------------------------------------------------------------- */
var TIERS = [
  {
    id: "warmup",
    label: "Warm-up",
    play: 2,
    questions: [
      "Who takes the longest to get ready?",
      "Who says they're not hungry, then eats everyone's fries?",
      "Who is the parent of the group?",
      "Who laughs at their own joke before finishing it?",
      "Who is the smartest person in the group?",
      "Who has the most patience?",
      "Who is most likely to live the longest?"
    ]
  },
  {
    id: "heating",
    label: "Heating Up",
    play: 3,
    questions: [
      "Who dies first in a horror movie because they went to \"check out that noise\"?",
      "Who is the worst cook?",
      "Who is the most dramatic?",
      "Who do you want around in an emergency?",
      "Who gives the worst advice?",
      "Who is most likely to have a midlife crisis?",
      "Who is the most emotionally intelligent?",
      "Who would drop everything to help a friend?",
      "Who would be the best hostage negotiator?",
      "Who would cry first on a reality show?"
    ]
  },
  {
    id: "spicy",
    label: "Spicy",
    play: 3,
    questions: [
      "Who would start a pyramid scheme and call it \"a community\"?",
      "Who do you think would win at Survivor?",
      "Who would win a seat in Congress and have a scandal by lunch?",
      "Who goes viral for something they'd have to explain to their parents?",
      "Who would be the worst person to share a hotel room with?",
      "Who has the biggest ego?",
      "Who is most likely to get exposed by their search history?",
      "Who would blow a lottery win in a week?",
      "Who would talk their way into a VIP section?",
      "Who would you trust to hold your phone unlocked?"
    ]
  },
  {
    id: "nomercy",
    label: "No Mercy",
    play: 2,
    questions: [
      "Who would accidentally text the screenshot to the person it's about?",
      "Who is most likely to get thrown out of somewhere and still say \"I'd do it again\"?",
      "Who would accidentally join a cult because the snacks were good?",
      "Who would fall in love on day one of a dating show?",
      "Who says \"one drink\" and is later found making best friends in a bathroom line?",
      "Who would be the first to sell out the group for $1 million?",
      "Who would you least trust with a secret?",
      "Who overestimates their looks the most?"
    ]
  }
];

/* ---------------------------------------------------------------------------
   FAST MONEY -- five questions drawn from the same tiers at the start of each
   game, so the ending is different every time. The draw skips anything the
   main 10 already took, so no question is ever asked twice in one night.
   --------------------------------------------------------------------------- */
var FAST_MONEY_PLAN = [
  { tierId: "heating", take: 2 },
  { tierId: "spicy",   take: 2 },
  { tierId: "nomercy", take: 1 }
];

/* ---------------------------------------------------------------------------
   SETUP TEST -- a fixed question with fixed answers and no survey data behind
   it. Load it from the board to prove the tiles, strikes, steal, pot and
   scoring all work before any real votes exist. Never appears in the survey
   and never gets drawn into a real game.
   --------------------------------------------------------------------------- */
var TEST_QUESTION = {
  text: "SETUP TEST \u2014 does this board work?",
  answers: [
    { name: "Top Answer",    rawPts: 9 },
    { name: "Second Answer", rawPts: 6 },
    { name: "Third Answer",  rawPts: 3 },
    { name: "Fourth Answer", rawPts: 2 }
  ]
};

/* ---------------------------------------------------------------------------
   Helpers shared by the board and the ballot.
   --------------------------------------------------------------------------- */

/* Every main-game question, flattened, each tagged with its tier. */
function allMainQuestions() {
  var out = [];
  TIERS.forEach(function (tier) {
    tier.questions.forEach(function (text) {
      out.push({
        text: text,
        tierId: tier.id,
        tierLabel: tier.label,
      });
    });
  });
  return out;
}

/* Everything the survey has to ask. Fast Money now draws from the same tiers,
   so every question on the ballot is one that could be played. */
function allSurveyQuestions() {
  return allMainQuestions();
}

/* How many questions Fast Money asks (5). */
function fastMoneyCount() {
  return FAST_MONEY_PLAN.reduce(function (n, p) { return n + p.take; }, 0);
}

/* Draw Fast Money: 2 Heating Up, 2 Spicy, 1 No Mercy.
   excludeTexts is usually the main game's 10, so the night never repeats a
   question. isPlayable, when given, keeps unvoted questions out. */
function drawFastMoney(excludeTexts, isPlayable, usedTexts) {
  var taken = {};
  (excludeTexts || []).forEach(function (t) { taken[t] = true; });
  var used = asSet(usedTexts);

  var out = [];
  FAST_MONEY_PLAN.forEach(function (plan) {
    var tier = TIERS.filter(function (t) { return t.id === plan.tierId; })[0];
    if (!tier) return;
    pickFresh(tier.questions, plan.take, taken, used, isPlayable).forEach(function (text) {
      taken[text] = true;
      out.push({ text: text, tierId: tier.id, tierLabel: tier.label });
    });
  });
  return out;
}

function asSet(list) {
  var set = {};
  (list || []).forEach(function (t) { set[t] = true; });
  return set;
}

/* Takes n from a tier, never one in `taken`, and preferring ones this night
   has not already played. If the tier runs out of fresh questions it repeats
   rather than handing back a short game -- the board says when that happens. */
function pickFresh(pool, n, taken, used, isPlayable) {
  var open = pool.filter(function (q) {
    if (taken[q]) return false;
    return typeof isPlayable === "function" ? isPlayable(q) : true;
  });
  var fresh = open.filter(function (q) { return !used[q]; });
  var repeats = open.filter(function (q) { return used[q]; });
  return shuffled(fresh).concat(shuffled(repeats)).slice(0, n);
}

/* Fisher-Yates, returning a new array. */
function shuffled(list) {
  var a = list.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

/* Draw one random game: tier.play questions from each tier, in tier order.
   `isPlayable` is optional; when given, only questions it approves are drawn,
   so a shuffle never lands on a question nobody voted on. */
function drawRandomGame(isPlayable, usedTexts) {
  var rounds = [];
  var taken = {};
  var used = asSet(usedTexts);
  TIERS.forEach(function (tier) {
    pickFresh(tier.questions, tier.play, taken, used, isPlayable).forEach(function (text) {
      taken[text] = true;
      rounds.push({ text: text, tierId: tier.id, tierLabel: tier.label });
    });
  });
  return rounds;
}

/* How many rounds a full game is meant to be (10). */
function plannedRoundCount() {
  return TIERS.reduce(function (sum, t) { return sum + t.play; }, 0);
}
