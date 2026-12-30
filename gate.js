/**
 * NYE Superlative Feud -- password gate for the host's pages.
 *
 * index.html and results.html show nothing until the password is entered, so
 * a guest who finds the link cannot wander onto the answers before the game.
 * vote.html deliberately has NO gate: everybody needs to reach the ballot.
 * One unlock covers both pages and is remembered on the device until "Lock
 * again" is used.
 *
 * WHAT THIS IS
 *   A door. It keeps a curious guest off the board on the night.
 *
 * WHAT THIS IS NOT
 *   Real security, and it cannot be on a static public site:
 *     - The hash below is served to everyone, so it can be attacked offline.
 *       A short or guessable password is worth very little; a phrase is worth
 *       a lot more.
 *     - The votes themselves live in a link-viewable Google Sheet whose id is
 *       in questions.js, so a determined person can read them without ever
 *       touching this page. The gate does not change that.
 *   Treat it as a sign on the door, not a lock on a vault.
 *
 * TO CHANGE THE PASSWORD
 *   Pick a phrase, hash it, and paste the result into BOARD_PASS_SHA256 in
 *   questions.js. In PowerShell:
 *
 *     $p = "your phrase here"
 *     [BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().
 *       ComputeHash([Text.Encoding]::UTF8.GetBytes($p))).Replace("-","").ToLower()
 */

(function () {
  "use strict";

  var UNLOCK_KEY = "nye-feud-unlocked";

  function gateEl() { return document.getElementById("pwgate"); }

  /* Unlocking is remembered on the device, so the board and the results page
     share one unlock and closing the tab does not ask again. That also means
     it stays unlocked until someone clears it: hence "Lock again". */
  function alreadyUnlocked() {
    try { return localStorage.getItem(UNLOCK_KEY) === hashTarget(); }
    catch (e) { return false; }
  }

  function hashTarget() {
    return (typeof BOARD_PASS_SHA256 === "string" ? BOARD_PASS_SHA256 : "").toLowerCase();
  }

  function unlock() {
    try { localStorage.setItem(UNLOCK_KEY, hashTarget()); } catch (e) {}
    var g = gateEl();
    if (g) g.parentNode.removeChild(g);
    document.body.classList.remove("locked");
    if (typeof window.onGateOpen === "function") window.onGateOpen();
  }

  function sha256Hex(text) {
    var bytes = new TextEncoder().encode(text);
    return crypto.subtle.digest("SHA-256", bytes).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ("0" + b.toString(16)).slice(-2);
      }).join("");
    });
  }

  function fail(msg) {
    var box = document.getElementById("pwgateMsg");
    if (!box) return;
    box.textContent = msg;
    box.style.visibility = "visible";
  }

  window.submitGate = function () {
    var input = document.getElementById("pwgatePass");
    var value = input ? input.value : "";
    if (!value) { fail("Enter the password."); return; }

    if (!hashTarget()) {
      fail("No password is set in questions.js, so the board cannot be unlocked.");
      return;
    }
    // crypto.subtle needs a secure context: https, or localhost.
    if (!(window.crypto && crypto.subtle)) {
      fail("This browser will not hash on an insecure page. Open the https link.");
      return;
    }

    sha256Hex(value).then(function (hex) {
      if (hex === hashTarget()) { unlock(); return; }
      fail("Not the password.");
      if (input) { input.value = ""; input.focus(); }
    }).catch(function () { fail("Could not check the password. Try again."); });
  };

  /* Drops the unlock on this device and reloads, so the gate comes back.
     Worth doing if the board was opened on a phone that is not yours. */
  window.lockAgain = function () {
    if (!confirm("Lock the board and results page again on this device?")) return;
    try { localStorage.removeItem(UNLOCK_KEY); } catch (e) {}
    location.reload();
  };

  function start() {
    if (!gateEl()) return;                 // page has no gate: nothing to do
    if (alreadyUnlocked()) { unlock(); return; }

    document.body.classList.add("locked");
    var input = document.getElementById("pwgatePass");
    if (input) {
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); window.submitGate(); }
      });
      input.focus();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
