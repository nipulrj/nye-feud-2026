/**
 * NYE Superlative Feud -- anonymous ballot receiver + audit log.
 *
 * Takes a POST from vote.html and appends one row to "Form Responses 1",
 * shaped exactly like a Google Form would write it, so the game board's
 * existing import parses it with no changes.
 *
 * This script stores names only. The scoring weights (first pick 2, second
 * pick 1) are applied by the board when it reads the sheet, so changing them
 * is a questions.js edit and never needs a re-deploy here.
 *
 * It also writes one row per submission to "Ballot Log": a timestamp and a
 * random voter token. The token identifies A BROWSER THAT HAS VOTED, not a
 * person and not a phone -- there is no device ID available to a web page.
 * Incognito, another browser or cleared site data all produce a new token.
 * It is a courtesy check and a head count, not identity.
 *
 * SETUP
 *   1. Sheet -> Extensions -> Apps Script. Replace Code.gs with this. Save.
 *   2. Deploy -> New deployment -> Web app.
 *        Execute as:      Me
 *        Who has access:  Anyone                 <-- must be "Anyone"
 *   3. Put the /exec URL in SCRIPT_URL in questions.js.
 *   4. To allow clearing the log from results.html, set an admin key:
 *        Project Settings -> Script properties -> Add
 *        Property: ADMIN_KEY     Value: <any phrase you choose>
 *      Leave it unset and the clear action is refused outright. The key lives
 *      in Apps Script, never in the repo, so publishing the site cannot leak it.
 *   5. Re-deploy after every edit (Manage deployments -> pencil -> New version).
 */

var TAB_NAME = 'Form Responses 1';
var LOG_TAB  = 'Ballot Log';

// ---------------------------------------------------------------------------
// GET: health check, head count, and the one-token lookup the ballot uses.
// ---------------------------------------------------------------------------
function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'health';

  if (action === 'scrub') return scrubBallots_(e.parameter.key);

  if (action === 'check') {
    // Two questions, same endpoint: "has this person voted?" (survives a new
    // phone or a cleared browser) and "is my token still logged?" (so clearing
    // the log re-opens the ballot). Either one being true means voted.
    var token = (e.parameter.token || '').trim();
    var voter = (e.parameter.voter || '').trim();
    if (!token && !voter) return json({ ok: false, error: 'Nothing to check.' });

    var log = logRows_();
    var byToken = token && log.some(function (r) { return r.token === token; });
    var byName = voter && log.some(function (r) { return sameName_(r.voter, voter); });
    return json({ ok: true, voted: !!(byToken || byName), byName: !!byName });
  }

  if (action === 'log') {
    var rows = logRows_();
    // The results page knows the roster and works out who is still missing.
    return json({ ok: true, count: rows.length, entries: rows });
  }

  return json({ ok: true, service: 'nye-feud-ballot', tab: TAB_NAME, log: LOG_TAB });
}

// ---------------------------------------------------------------------------
// POST: a ballot, or an admin action.
// ---------------------------------------------------------------------------
function doPost(e) {
  if (!e || !e.postData || !e.postData.contents) {
    return json({ ok: false, error: 'Empty request body.' });
  }

  var body;
  try { body = JSON.parse(e.postData.contents); }
  catch (err) { return json({ ok: false, error: 'Body was not JSON.' }); }

  if (body.action === 'clearLog') return clearLog_(body.key);
  return recordBallot_(body);
}

function recordBallot_(body) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); }
  catch (err) { return json({ ok: false, error: 'Server busy, try again.' }); }

  try {
    var prompts = body.prompts;
    var picks = body.picks;
    if (!Array.isArray(prompts) || !Array.isArray(picks) || prompts.length !== picks.length) {
      return json({ ok: false, error: 'Malformed ballot.' });
    }
    if (!prompts.length) return json({ ok: false, error: 'Ballot has no prompts.' });

    // Checked inside the lock, so two phones submitting the same name at the
    // same moment cannot both get through. The browser checks this too, but
    // that check is advisory: this one is the real gate.
    var voter = String(body.voter || '').trim();
    if (voter) {
      var already = logRows_().some(function (r) { return sameName_(r.voter, voter); });
      if (already) {
        return json({
          ok: false,
          duplicate: true,
          error: voter + ' has already voted. If that was not you, pick your own name.'
        });
      }
    }

    // How many names a voter gives per question. Taken from the ballot itself
    // rather than hardcoded, so changing PICKS_PER_QUESTION in questions.js
    // needs no edit here.
    var picksPer = picks.reduce(function (m, row) {
      return Math.max(m, Array.isArray(row) ? row.length : 0);
    }, 0);
    if (!picksPer) return json({ ok: false, error: 'Ballot has no picks.' });

    var sheet = getSheet_();
    var header = ensureHeader_(sheet, prompts, picksPer);

    // A header written for an older, shorter question list has no column for
    // the new questions, and appendRow would drop them without a word. Refuse
    // the whole ballot instead: a visible error on one phone is recoverable,
    // silently losing a third of everyone's answers is not.
    var missing = 0;
    for (var qi = 0; qi < prompts.length; qi++) {
      for (var pi = 1; pi <= picksPer; pi++) {
        if (header.indexOf(columnTitle_(qi, prompts[qi], pi)) < 0) missing++;
      }
    }
    if (missing) {
      return json({
        ok: false,
        error: 'This sheet was set up for a different question list, so ' + missing +
               ' answer column(s) are missing. Tell the host to clear the "' + TAB_NAME +
               '" tab (header row included) and try again.'
      });
    }

    // Map this ballot's answers onto the header by column title, so a ballot
    // still lands correctly if prompts were reordered since the header was written.
    var row = new Array(header.length).fill('');
    // The date, not the moment. A full timestamp here matches the one in the
    // Ballot Log to the second, which would pair every ballot with the name
    // that submitted it.
    row[0] = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

    for (var i = 0; i < prompts.length; i++) {
      var names = Array.isArray(picks[i]) ? picks[i] : [];
      for (var p = 0; p < picksPer; p++) {
        var title = columnTitle_(i, prompts[i], p + 1);
        var at = header.indexOf(title);
        if (at >= 0) row[at] = cleanName_(names[p]);
      }
    }

    insertAtRandom_(sheet, row);
    appendLog_(body.token, voter);
    return json({ ok: true, recorded: prompts.length, ballots: logRows_().length });

  } catch (err) {
    return json({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Wipes the ballot log so locked-out phones can vote again.
 * Deliberately does NOT touch "Form Responses 1": ballots already cast stay
 * counted, so anyone who votes again after a clear is counted twice.
 */
function clearLog_(key) {
  var expected = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!expected) {
    return json({ ok: false, error: 'No ADMIN_KEY is set in Script properties, so clearing is disabled.' });
  }
  if (String(key || '') !== expected) {
    return json({ ok: false, error: 'Wrong admin key.' });
  }

  var sheet = sheetByName_(LOG_TAB);
  var cleared = 0;
  if (sheet && sheet.getLastRow() > 1) {
    cleared = sheet.getLastRow() - 1;
    sheet.deleteRows(2, cleared);
  }
  return json({ ok: true, cleared: cleared });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** The exact header the board's parser expects: "<n>. <prompt> [Pick <k>]". */
function columnTitle_(index, prompt, pickNum) {
  return (index + 1) + '. ' + String(prompt).trim() + ' [Pick ' + pickNum + ']';
}

function sheetByName_(name) {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(TAB_NAME) || ss.insertSheet(TAB_NAME);
}

var LOG_HEADER = ['Submitted at', 'Voter', 'Browser token'];

function logSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(LOG_TAB);
  if (!sheet) {
    sheet = ss.insertSheet(LOG_TAB);
  } else if (sheet.getLastColumn() >= LOG_HEADER.length) {
    return sheet;
  }
  // Written on creation, and widened in place for a log from an older version
  // that only had two columns.
  sheet.getRange(1, 1, 1, LOG_HEADER.length).setValues([LOG_HEADER]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  return sheet;
}

/* Both tabs are append-only, so ballot N used to line up with log entry N and
   anyone with the sheet could read who voted for whom. Ballots now land in a
   random row, which leaves the order carrying nothing. */
function insertAtRandom_(sheet, row) {
  var last = sheet.getLastRow();
  var at = last <= 1 ? 2 : 2 + Math.floor(Math.random() * last);
  if (at > last) {
    sheet.appendRow(row);
    return;
  }
  sheet.insertRowBefore(at);
  sheet.getRange(at, 1, 1, row.length).setValues([row]);
}

/* One-off repair for ballots written before the above: coarsens their
   timestamps to the date and shuffles the rows. Needs the admin key. */
function scrubBallots_(key) {
  var want = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!want) return json({ ok: false, error: 'No ADMIN_KEY is set on this script.' });
  if (String(key || '') !== want) return json({ ok: false, error: 'Wrong admin key.' });

  var sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(TAB_NAME);
  if (!sheet) return json({ ok: false, error: 'No "' + TAB_NAME + '" tab.' });

  var last = sheet.getLastRow(), wide = sheet.getLastColumn();
  if (last < 2) return json({ ok: true, scrubbed: 0, note: 'No ballots to scrub.' });

  var range = sheet.getRange(2, 1, last - 1, wide);
  var rows = range.getValues();
  var tz = Session.getScriptTimeZone();

  rows.forEach(function (r) {
    r[0] = (r[0] instanceof Date)
      ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd')
      : String(r[0] || '').slice(0, 10);
  });
  for (var i = rows.length - 1; i > 0; i--) {         // Fisher-Yates
    var j = Math.floor(Math.random() * (i + 1));
    var t = rows[i]; rows[i] = rows[j]; rows[j] = t;
  }
  range.setValues(rows);
  return json({ ok: true, scrubbed: rows.length });
}

function appendLog_(token, voter) {
  logSheet_().appendRow([
    new Date(),
    String(voter || '').trim().slice(0, 64) || '(not given)',
    String(token || '').trim().slice(0, 64) || 'no-token'
  ]);
}

/* Every logged submission, oldest first. */
function logRows_() {
  var sheet = sheetByName_(LOG_TAB);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var width = Math.max(sheet.getLastColumn(), 2);
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues().map(function (r) {
    // Two-column logs from the older version had the token in column 2.
    var hasVoter = width >= 3;
    return {
      at: r[0] ? new Date(r[0]).toISOString() : '',
      voter: hasVoter ? String(r[1] || '').trim() : '',
      token: String((hasVoter ? r[2] : r[1]) || '').trim()
    };
  });
}

function sameName_(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

/**
 * Returns the header row, writing it first if the tab is still empty.
 * An existing header is left alone so Google Form responses and ballots
 * from this script can share one tab.
 */
function ensureHeader_(sheet, prompts, picksPer) {
  if (sheet.getLastRow() > 0) {
    return sheet.getRange(1, 1, 1, sheet.getLastColumn())
                .getValues()[0]
                .map(function (h) { return String(h).trim(); });
  }

  var header = ['Timestamp'];
  for (var i = 0; i < prompts.length; i++) {
    for (var p = 1; p <= picksPer; p++) header.push(columnTitle_(i, prompts[i], p));
  }

  sheet.getRange(1, 1, 1, header.length).setValues([header]);
  sheet.getRange(1, 1, 1, header.length).setFontWeight('bold');
  sheet.setFrozenRows(1);
  return header;
}

function cleanName_(value) {
  return String(value == null ? '' : value).trim().replace(/\s+/g, ' ');
}

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
