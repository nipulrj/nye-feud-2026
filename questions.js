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
var SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwjF8er6_zvUl_GkLkFxL7bpLlCb_41Wyd4WguTPFBB27Sk75_phF76DYoDgHHpU18/exec";

/* Everyone who can be voted for. */
var ROSTER = [
  "Austin C", "Austin D", "Benson", "Grace", "Hank",
  "Jeanette", "Kellie", "Lydia", "Mike", "Nipul"
];

/* How many different people each voter names per question, and what each name
   is worth. The first name counts double, so one question tops out at
   10 voters x 3 points = 30. */
var PICKS_PER_QUESTION = 2;
var PICK_WEIGHTS = [2, 1];                                  // [first pick, second pick]
var POINTS_PER_BALLOT = PICK_WEIGHTS.reduce(function (a, b) { return a + b; }, 0);  // 3

/* The most answers the board will ever show. It shows fewer whenever fewer
   people were named: if a question only drew two names, only those two tiles
   appear. Ties at the cut-off are broken alphabetically so the board is
   the same every time it is drawn. */
var BOARD_SIZE = 6;

/* Strikes before control passes. Two, not three: with 10 names and a
   4-answer board, three strikes makes clearing it far too easy. */
var MAX_STRIKES = 2;

/* ---------------------------------------------------------------------------
   THE MAIN GAME -- 24 questions in 4 tiers.
   "play" is how many of that tier a shuffled game draws.
   "multiplier" is what each answer is worth in that tier.
   2 + 3 + 3 + 2 = 10 rounds.
   --------------------------------------------------------------------------- */
var TIERS = [
  {
    id: "warmup",
    label: "Warm-up",
    play: 2,
    multiplier: 1,
    multiplierLabel: "Regular",
    questions: [
      "Who takes the longest to get ready?",
      "Who says they're not hungry, then eats everyone's fries?",
      "Who sends voice memos long enough to be a podcast?",
      "Who is the parent of the group?",
      "Who would get us lost even with GPS on?",
      "Who laughs at their own joke before finishing it?"
    ]
  },
  {
    id: "heating",
    label: "Heating Up",
    play: 3,
    multiplier: 1,
    multiplierLabel: "Regular",
    questions: [
      "Who says \"I'm on my way\" while still in the shower?",
      "Who dies first in a horror movie because they went to \"check out that noise\"?",
      "Who has committed a kitchen crime so bad that Gordon Ramsay would just leave quietly?",
      "Who do you want around in an emergency?",
      "Who would you want to be stranded on a deserted island with?",
      "Who would write a tell-all book, and we'd all need lawyers?"
    ]
  },
  {
    id: "spicy",
    label: "Spicy",
    play: 3,
    multiplier: 2,
    multiplierLabel: "Double",
    questions: [
      "Who would start a pyramid scheme and call it \"a community\"?",
      "Who would join the pyramid scheme, then try to recruit the rest of us by dinner?",
      "Who wins Survivor by betraying everyone here and still gets invited to brunch?",
      "Who would win a seat in Congress and have a scandal by lunch?",
      "Who goes viral for something they'd have to explain to their parents?",
      "Whose life is a Reddit post where the comments all say \"there's no way this is real\"?"
    ]
  },
  {
    id: "nomercy",
    label: "No Mercy",
    play: 2,
    multiplier: 3,
    multiplierLabel: "Triple",
    questions: [
      "Who would accidentally text the screenshot to the person it's about?",
      "Who is most likely to get suspended from XYZ and still say \"I'd do it again\"?",
      "Who would accidentally join a cult because the snacks were good?",
      "Who would fall in love on day one of a dating show?",
      "Who says \"one drink\" and is later found making best friends in a bathroom line?",
      "Who would you call first with good news?"
    ]
  }
];

/* ---------------------------------------------------------------------------
   FAST MONEY -- played by both teams at the end, at face value (no multiplier).
   --------------------------------------------------------------------------- */
var FAST_MONEY = [
  "Who would survive the longest in a zombie apocalypse?",
  "Who would cry first on a reality show?",
  "Who would blow a lottery win in a week?",
  "Who would talk their way into a VIP section?",
  "Who would you trust to hold your phone unlocked?"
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
        multiplier: tier.multiplier,
        multiplierLabel: tier.multiplierLabel
      });
    });
  });
  return out;
}

/* Everything that needs to appear on the survey: all 24, then Fast Money. */
function allSurveyQuestions() {
  var out = allMainQuestions();
  FAST_MONEY.forEach(function (text) {
    out.push({
      text: text,
      tierId: "fastmoney",
      tierLabel: "Fast Money",
      multiplier: 1,
      multiplierLabel: "Face value"
    });
  });
  return out;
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
function drawRandomGame(isPlayable) {
  var rounds = [];
  TIERS.forEach(function (tier) {
    var pool = tier.questions.filter(function (q) {
      return typeof isPlayable === "function" ? isPlayable(q) : true;
    });
    shuffled(pool).slice(0, tier.play).forEach(function (text) {
      rounds.push({
        text: text,
        tierId: tier.id,
        tierLabel: tier.label,
        multiplier: tier.multiplier,
        multiplierLabel: tier.multiplierLabel
      });
    });
  });
  return rounds;
}

/* How many rounds a full game is meant to be (10). */
function plannedRoundCount() {
  return TIERS.reduce(function (sum, t) { return sum + t.play; }, 0);
}
