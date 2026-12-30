/**
 * NYE Superlative Feud -- anonymous ballot receiver.
 *
 * Takes a POST from vote.html and appends one row to "Form Responses 1",
 * shaped exactly like a Google Form would write it, so the game board's
 * existing import parses it with no changes.
 *
 * This script stores names only. The scoring weights (first pick 2, second
 * pick 1) are applied by the board when it reads the sheet, so changing them
 * is a questions.js edit and never needs a re-deploy here.
 *
 * Nothing identifying is read or stored. Deployed with "Who has access:
 * Anyone", Apps Script hands us no user identity to record even by accident.
 *
 * SETUP
 *   1. Open your Google Sheet -> Extensions -> Apps Script.
 *   2. Replace Code.gs with this file. Save.
 *   3. Deploy -> New deployment -> type "Web app".
 *        Execute as:      Me
 *        Who has access:  Anyone                 <-- must be "Anyone"
 *   4. Copy the /exec URL into SCRIPT_URL at the top of vote.html.
 *   5. Re-deploy (Manage deployments -> edit -> Version: New) after any edit,
 *      otherwise the old code keeps serving.
 */

var TAB_NAME = 'Form Responses 1';

/** Health check: open the /exec URL in a browser to confirm it is live. */
function doGet() {
  return json({ ok: true, service: 'nye-feud-ballot', tab: TAB_NAME });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    // Concurrent submissions would otherwise race on the same last row.
    lock.waitLock(20000);
  } catch (err) {
    return json({ ok: false, error: 'Server busy, try again.' });
  }

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return json({ ok: false, error: 'Empty request body.' });
    }

    var body = JSON.parse(e.postData.contents);
    var prompts = body.prompts;
    var picks = body.picks;

    if (!Array.isArray(prompts) || !Array.isArray(picks) || prompts.length !== picks.length) {
      return json({ ok: false, error: 'Malformed ballot.' });
    }
    if (!prompts.length) {
      return json({ ok: false, error: 'Ballot has no prompts.' });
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

    // Map this ballot's answers onto the header by column title, so a ballot
    // still lands correctly if prompts were reordered since the header was written.
    var row = new Array(header.length).fill('');
    row[0] = new Date();

    for (var i = 0; i < prompts.length; i++) {
      var names = Array.isArray(picks[i]) ? picks[i] : [];
      for (var p = 0; p < picksPer; p++) {
        var title = columnTitle_(i, prompts[i], p + 1);
        var at = header.indexOf(title);
        if (at >= 0) row[at] = cleanName_(names[p]);
      }
    }

    sheet.appendRow(row);
    return json({ ok: true, recorded: prompts.length });

  } catch (err) {
    return json({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

/** The exact header the board's parser expects: "<n>. <prompt> [Pick <k>]". */
function columnTitle_(index, prompt, pickNum) {
  return (index + 1) + '. ' + String(prompt).trim() + ' [Pick ' + pickNum + ']';
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(TAB_NAME);
  if (!sheet) sheet = ss.insertSheet(TAB_NAME);
  return sheet;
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
