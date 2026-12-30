// Regenerates google-form/question-titles.txt straight from questions.js,
// so the Google Form route can never drift from the ballot page.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const repo = process.argv[2] || path.join(__dirname, "..");
const src = fs.readFileSync(path.join(repo, "questions.js"), "utf8");

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(src, sandbox);

const { ROSTER, PICKS_PER_QUESTION, PICK_WEIGHTS, BOARD_SIZE, MAX_STRIKES } = sandbox;
const questions = sandbox.allSurveyQuestions();
const titleCount = questions.length * PICKS_PER_QUESTION;

const out = [];
out.push("GOOGLE FORM SETUP -- exact question titles");
out.push("=========================================");
out.push("");
out.push("Generated from questions.js. Re-run the generator after editing it;");
out.push("don't hand-edit this file, or the form and the board will drift apart.");
out.push("");
out.push("HOW THE SURVEY WORKS");
out.push("  Each voter names " + PICKS_PER_QUESTION + " DIFFERENT people per question.");
out.push("  Voting for yourself is allowed.");
PICK_WEIGHTS.forEach((w, i) =>
  out.push("    Pick " + (i + 1) + " is worth " + w + " point" + (w === 1 ? "" : "s")));
out.push("  With 10 voters that is up to " +
  (10 * PICK_WEIGHTS.reduce((a, b) => a + b, 0)) + " points on a single question.");
out.push("  The board shows everyone who got a vote, up to " + BOARD_SIZE + ".");
out.push("  Fewer names voted for means fewer tiles -- a question only two people");
out.push("  were named on shows exactly two.");
out.push("  Strikes per round: " + MAX_STRIKES + ".");
out.push("");
out.push("SETTINGS THAT MUST BE OFF, or the ballot stops being anonymous:");
out.push("  Settings -> Responses -> Collect email addresses .... OFF");
out.push("  Settings -> Responses -> Limit to 1 response ........ OFF  (it forces sign-in)");
out.push("  Settings -> Responses -> Allow response editing ..... OFF");
out.push("");
out.push("Add each line below as a DROPDOWN question, title copied EXACTLY --");
out.push("the board keys off the trailing [Pick n]. Give every question the same");
out.push(ROSTER.length + " options, listed at the end of this file.");
out.push("");
out.push("Then: Responses -> Link to Sheets. The tab must end up named: Form Responses 1");
out.push("");
out.push("----- " + titleCount + " QUESTION TITLES -----");

let lastTier = null;
questions.forEach((q, i) => {
  if (q.tierLabel !== lastTier) {
    out.push("");
    out.push("### " + q.tierLabel.toUpperCase() + " ###");
    lastTier = q.tierLabel;
  }
  out.push("");
  for (let k = 1; k <= PICKS_PER_QUESTION; k++) {
    out.push((i + 1) + ". " + q.text + " [Pick " + k + "]");
  }
});

out.push("");
out.push("----- ANSWER OPTIONS (identical for every question) -----");
out.push("");
ROSTER.forEach(r => out.push(r));

fs.writeFileSync(path.join(repo, "google-form", "question-titles.txt"), out.join("\n") + "\n");
console.log("questions:", questions.length,
            "| picks each:", PICKS_PER_QUESTION,
            "| titles:", titleCount,
            "| roster:", ROSTER.length);
