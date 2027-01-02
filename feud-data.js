/* =========================================================================
   SHARED DATA LAYER
   Reading the sheet, tallying ballots and choosing what goes on the board.
   Loaded by index.html (the game) and results.html (the evidence page), so
   both show numbers produced by exactly the same code.
   Depends on questions.js for PICK_WEIGHTS, BOARD_SIZE and POINTS_PER_BALLOT.
   ========================================================================= */

const norm = t => String(t || "").trim().toLowerCase();

// ===========================================================================
// BOARD SELECTION
//   Everyone who cleared MIN_TILE_POINTS goes up, capped at BOARD_SIZE -- but
//   a tie on the last slot puts every tied name up rather than cutting one. The
//   board therefore sizes itself to the survey: six names if six people were
//   named, two tiles if only two were. Ties at the cut-off break
//   alphabetically, so the same votes always draw the same board.
// ===========================================================================
function selectBoardAnswers(entries) {
  const ranked = (entries || [])
    .filter(e => e && e.rawPts >= MIN_TILE_POINTS)
    .sort((a, b) => b.rawPts - a.rawPts || a.name.localeCompare(b.name));
  if (ranked.length <= BOARD_SIZE) return ranked;

  /* Alphabetical order is fine for arranging answers that are all on the
     board, but it should never be what drops someone off it. Where the last
     slot is a tie, everyone level with it goes up and the board runs long. */
  const edge = ranked[BOARD_SIZE - 1].rawPts;
  let end = BOARD_SIZE;
  while (end < ranked.length && ranked[end].rawPts === edge) end++;
  return ranked.slice(0, end);
}

function withScaled(answers) {
  const total = answers.reduce((s, a) => s + a.rawPts, 0);
  if (total <= 0) return answers.map(a => ({ ...a, scaledPts: 0 }));
  const exact = answers.map(a => ({ ...a, floorVal: Math.floor((a.rawPts / total) * 100) }));
  let remainder = 100 - exact.reduce((s, a) => s + a.floorVal, 0);
  exact
    .map((a, i) => ({ i, frac: (a.rawPts / total) * 100 - a.floorVal }))
    .sort((x, y) => y.frac - x.frac)
    .forEach(({ i }) => { if (remainder-- > 0) exact[i].floorVal += 1; });
  return exact.map(a => ({ name: a.name, rawPts: a.rawPts, scaledPts: a.floorVal }));
}

// ===========================================================================
// CSV PARSING
// ===========================================================================
function extractSheetId(input) {
  const s = String(input || "").trim();
  if (!s) return "";
  if (/\/spreadsheets\/d\/e\//i.test(s)) return "";
  const m = s.match(/\/d\/([a-zA-Z0-9-_]{20,})/);
  if (m) return m[1];
  return /^[a-zA-Z0-9-_]{20,}$/.test(s) ? s : "";
}

function parseCsvRows(text) {
  const t = String(text || "").replace(/^\uFEFF/, "");
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '"' && q && t[i + 1] === '"') { cell += '"'; i++; }
    else if (c === '"') q = !q;
    else if (c === "," && !q) { row.push(cell.trim()); cell = ""; }
    else if ((c === "\n" || c === "\r") && !q) {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some(x => x !== "")) rows.push(row);
      row = []; cell = "";
    } else cell += c;
  }
  if (cell.length || row.length) { row.push(cell.trim()); if (row.some(x => x !== "")) rows.push(row); }
  return rows;
}

function canonName(raw, map) {
  const clean = String(raw || "").trim().replace(/\s+/g, " ");
  if (!clean) return "";
  const k = clean.toLowerCase();
  if (!map.has(k)) map.set(k, clean);
  return map.get(k);
}

const SKIP_HEADER = h =>
  !h || h.includes("timestamp") || h.includes("email") || h === "name" || h === "your name";

function parseFormResponses(rows) {
  const headers = rows[0] || [];
  const byKey = new Map(), order = [], cols = [], people = new Map();

  headers.forEach((h, idx) => {
    const t = String(h || "").trim();
    if (SKIP_HEADER(t.toLowerCase())) return;
    const m = t.match(/(?:\[|\(|\s[-\u2013\u2014]\s)\s*pick\s*(\d+)\s*(?:\]|\))?\s*$/i);
    if (!m) return;
    const weight = PICK_WEIGHTS[Number(m[1]) - 1];
    if (!weight) return;
    const text = t.replace(/^\d+[\.\)]\s*/, "")
                  .replace(/\s*(?:\[|\(|[-\u2013\u2014])\s*pick\s*\d+\s*(?:\]|\))?\s*$/i, "").trim();
    const key = norm(text);
    if (!byKey.has(key)) { byKey.set(key, { text, counts: {} }); order.push(key); }
    cols.push({ idx, key, weight });
  });

  const data = rows.slice(1).filter(r => r.some(c => String(c || "").trim() !== ""));
  data.forEach(r => cols.forEach(({ idx, key, weight }) => {
    const n = canonName(r[idx], people);
    if (!n) return;
    const q = byKey.get(key);
    q.counts[n] = (q.counts[n] || 0) + weight;
  }));

  const bank = {};
  order.forEach(k => {
    const q = byKey.get(k);
    bank[k] = { text: q.text, entries: Object.entries(q.counts).map(([name, rawPts]) => ({ name, rawPts })) };
  });
  return { bank, responseCount: data.length, playerCount: people.size };
}

function parseBoardTally(rows) {
  const header = (rows[0] || []).map(h => String(h || "").trim());
  const numIdx = header.findIndex(h => /^(prompt|round)\s*#?$|^#$/i.test(h));
  const textIdx = header.findIndex(h => /superlative|question|prompt/i.test(h) && !/^(prompt|round)\s*#?$|^#$/i.test(h));
  const nIdx = numIdx >= 0 ? numIdx : 0;
  const tIdx = textIdx >= 0 ? textIdx : (nIdx === 0 ? 1 : 0);

  const people = new Map(), cols = [];
  header.forEach((h, idx) => {
    if (idx === nIdx || idx === tIdx) return;
    const low = h.toLowerCase();
    if (!h || low.includes("total") || low === "sum") return;
    const n = canonName(h, people);
    if (n) cols.push({ idx, name: n });
  });

  const bank = {}; let maxTotal = 0;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const text = String(r[tIdx] || "").trim();
    if (!text || text.toLowerCase().includes("total")) continue;
    const entries = cols
      .map(c => ({ name: c.name, rawPts: Number(String(r[c.idx] || "").replace(/,/g, "")) || 0 }))
      .filter(e => e.rawPts > 0);
    maxTotal = Math.max(maxTotal, entries.reduce((s, e) => s + e.rawPts, 0));
    bank[norm(text)] = { text, entries };
  }
  return {
    bank,
    responseCount: Math.round(maxTotal / POINTS_PER_BALLOT),
    playerCount: cols.length
  };
}

/* Fetch one tab of a sheet as CSV rows. Throws with a readable message. */
async function fetchSheetRows(sheetId, tabName) {
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}` +
              `/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Fetch failed (HTTP ${res.status}). Share the sheet as "Anyone with the link can view."`);
  }
  const text = await res.text();
  if ((res.headers.get("content-type") || "").includes("text/html") || text.trimStart().startsWith("<")) {
    throw new Error('Google returned a login page instead of CSV. Share the sheet as "Anyone with the link can view."');
  }
  const rows = parseCsvRows(text);
  if (!rows.length) throw new Error(`"${tabName}" came back empty.`);
  return rows;
}

/* Pick the right parser for whatever the tab turned out to be. */
function parseSheetRows(rows, tabName) {
  const isTally = String(tabName || "").toLowerCase().includes("tally") ||
    (!rows[0].some(c => /pick\s*\d/i.test(c)) && rows[0].some(c => /superlative|question/i.test(c)));
  const parsed = isTally ? parseBoardTally(rows) : parseFormResponses(rows);
  parsed.isTally = isTally;
  return parsed;
}

/* How many questions actually have at least one vote. */
function countAnswered(bank) {
  return Object.values(bank).filter(q => q.entries.some(e => e.rawPts > 0)).length;
}
