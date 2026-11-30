// Admin page: move everyone between levels live, edit the levels, and show the student QR code.
// There is no login screen: this browser keeps a random admin token. The first browser to start the
// classroom becomes its admin, and the server (api/admin.mjs) rejects changes from any other browser.
import * as C from "./common.js";

const $ = (id) => document.getElementById(id);

// ----- Keep each level's percentages at exactly 100% -----
// Work in hundredths of a percent so the total is always exactly 10000 (= 100.00%).
function toHundredths(value) { return Number.isFinite(value) ? Math.round(value * 100) : 0; }
// Split `amount` across `weights` proportionally (equally if all weights are 0),
// using the largest-remainder method so the parts add up exactly to `amount`.
function distribute(amount, weights) {
  if (!weights.length) return [];
  const sum = weights.reduce((s, w) => s + w, 0);
  const exact = weights.map(w => sum > 0 ? amount * w / sum : amount / weights.length);
  const parts = exact.map(Math.floor);
  let left = amount - parts.reduce((s, p) => s + p, 0);
  exact.map((x, i) => [x - parts[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { parts[i]++; left--; } });
  return parts;
}
function percentInputs(card) { return [...card.querySelectorAll(".percent-input")]; }
function setPercent(input, hundredths) { input.value = String(hundredths / 100); }
function normalize(card) {
  const inputs = percentInputs(card);
  distribute(10000, inputs.map(i => toHundredths(Number(i.value)))).forEach((h, k) => setPercent(inputs[k], h));
}
function rebalance(card, edited) {
  const others = percentInputs(card).filter(i => i !== edited);
  if (!others.length) { setPercent(edited, 10000); return; }
  const raw = Number(edited.value);
  const own = Math.min(10000, Math.max(0, toHundredths(raw)));
  if (edited.value !== "" && (raw < 0 || raw > 100)) setPercent(edited, own);
  distribute(10000 - own, others.map(i => toHundredths(Number(i.value)))).forEach((h, k) => setPercent(others[k], h));
}

// ----- Level editor -----
function cards() { return [...document.querySelectorAll(".level-card")]; }
function readCard(card) {
  return [...card.querySelectorAll(".color-row")].map(row => ({
    name: row.querySelector(".name-input").value.trim(),
    hex: row.querySelector('input[type="color"]').value,
    percent: Number(row.querySelector(".percent-input").value)
  }));
}
function readLevels() { return cards().map(readCard); }

function addColorRow(card, color) {
  const row = document.createElement("div");
  row.className = "color-row";
  const name = document.createElement("input"); name.className = "name-input"; name.value = color.name; name.maxLength = 40; name.setAttribute("aria-label", "Color name");
  const picker = document.createElement("input"); picker.type = "color"; picker.value = C.validHex(color.hex) ? color.hex : "#3b82f6"; picker.setAttribute("aria-label", "Choose color");
  const wrap = document.createElement("div"); wrap.className = "percent-wrap";
  const percent = document.createElement("input"); percent.className = "percent-input"; percent.type = "number"; percent.min = "0"; percent.max = "100"; percent.step = "0.01"; percent.value = Number(color.percent); percent.setAttribute("aria-label", "Probability percentage");
  const suffix = document.createElement("span"); suffix.textContent = "%"; wrap.append(percent, suffix);
  const remove = document.createElement("button"); remove.className = "remove-button"; remove.type = "button"; remove.textContent = "×"; remove.title = "Remove color"; remove.setAttribute("aria-label", "Remove color");
  remove.addEventListener("click", () => {
    if (card.querySelectorAll(".color-row").length === 1) return; // a level keeps at least one color
    row.remove(); normalize(card); onEdit();
  });
  percent.addEventListener("input", () => { rebalance(card, percent); onEdit(); });
  percent.addEventListener("change", () => { setPercent(percent, toHundredths(Number(percent.value))); });
  [name, picker].forEach(el => el.addEventListener("input", onEdit));
  row.append(name, picker, wrap, remove);
  card.querySelector(".color-rows").append(row);
}

function addLevelCard(colors) {
  const card = document.createElement("section");
  card.className = "panel level-card";
  card.innerHTML = `
    <div class="level-head">
      <div><h2 class="level-name"></h2><p class="muted level-summary"></p></div>
      <button class="button button-quiet remove-level" type="button">Remove level</button>
    </div>
    <div class="color-list-heading"><span>Color name</span><span>Color</span><span>Probability</span><span></span></div>
    <div class="color-rows"></div>
    <button class="button button-secondary add-color" type="button">＋ Add color</button>`;
  colors.forEach(c => addColorRow(card, c));
  card.querySelector(".add-color").addEventListener("click", () => {
    if (card.querySelectorAll(".color-row").length >= C.MAX_COLORS) { showStatus(`A level can have at most ${C.MAX_COLORS} colors.`, true); return; }
    addColorRow(card, { name: "New color", hex: "#3b82f6", percent: 0 }); onEdit();
  });
  card.querySelector(".remove-level").addEventListener("click", () => {
    if (cards().length === 1) return;
    card.remove(); onEdit();
  });
  $("levels").append(card);
  normalize(card);
}
function renderEditor(levels) {
  $("levels").innerHTML = "";
  levels.forEach(addLevelCard);
  refreshCards();
}
function refreshCards() {
  const all = cards();
  all.forEach((card, i) => {
    card.querySelector(".level-name").textContent = `Level ${i + 1}`;
    card.querySelector(".level-summary").textContent = C.oddsText(readCard(card));
    card.querySelector(".remove-level").disabled = all.length === 1;
  });
}
function showStatus(message, isError) {
  const status = $("save-status");
  status.className = "status" + (isError ? " error" : "");
  status.textContent = message;
}
function onEdit() {
  refreshCards();
  showStatus("You have unsaved changes. Click \"Save levels\" to use them.", false);
}

// ----- Live classroom -----
const TOKEN_KEY = "class-color-randomizer:admin-token";
let token = null, classroom = null, editorLoaded = false;

function loadToken() {
  try {
    let t = localStorage.getItem(TOKEN_KEY);
    if (!t) {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      t = [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(TOKEN_KEY, t);
    }
    return t;
  } catch (e) { return null; }
}
async function api(action, extra = {}) {
  let res;
  try {
    res = await fetch("api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, action, ...extra }) });
  } catch (e) {
    throw Object.assign(new Error("Can't reach the server. Check your internet connection."), { code: "offline" });
  }
  if (!res.ok) { const err = await C.apiError(res); throw Object.assign(new Error(err.message), { code: err.code }); }
  return res.json();
}

function showSetup(message, { start = false, checkAgain = false, isError = false } = {}) {
  $("setup-panel").hidden = !message;
  $("setup-message").textContent = message || "";
  $("setup-message").classList.toggle("error", isError);
  $("start-classroom").hidden = !start;
  $("check-again").hidden = !checkAgain;
}
function setControlsEnabled(on) {
  $("admin-content").hidden = !on;
}

function renderLive() {
  const levels = classroom.levels;
  const level = classroom.currentLevel;
  $("live-title").textContent = `Level ${level + 1} of ${levels.length}`;
  $("live-odds").textContent = levels[level] ? C.oddsText(levels[level]) : "";
  const track = $("live-track"); track.innerHTML = "";
  levels.forEach((_, i) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "level-chip" + (i === level ? " current" : "");
    chip.textContent = i + 1;
    chip.title = `Move everyone to Level ${i + 1}`;
    chip.setAttribute("aria-label", `Move everyone to Level ${i + 1}`);
    chip.addEventListener("click", () => goToLevel(i));
    track.append(chip);
  });
  $("prev-level").disabled = level === 0;
  $("next-level").disabled = level >= levels.length - 1;
}

// If the session ended (timed out, or another browser took over), reload the state so the page
// shows the right screen instead of an error.
function sessionGone(err) {
  if (err.code !== "not-started" && err.code !== "not-owner") return false;
  checkAgain();
  return true;
}

let busy = false;
async function liveAction(action, extra, okMessage) {
  if (busy) return;
  busy = true;
  document.querySelectorAll(".live-panel button").forEach(b => b.classList.add("is-busy"));
  try {
    onResult(await api(action, extra));
    $("live-status").className = "status";
    $("live-status").textContent = okMessage;
  } catch (err) {
    if (sessionGone(err)) return;
    $("live-status").className = "status error";
    $("live-status").textContent = "That didn't save: " + err.message;
  } finally {
    busy = false;
    document.querySelectorAll(".live-panel button").forEach(b => b.classList.remove("is-busy"));
  }
}
function goToLevel(i) {
  liveAction("goto", { level: i }, `Everyone moved to Level ${i + 1}. Phones pick their new colors within a few seconds.`);
}

async function startClassroom() {
  const levels = C.defaultLevels(); // the server uses the last session's levels instead, if there are any
  $("start-classroom").disabled = true;
  try {
    onResult(await api("start", { levels }));
    $("live-status").className = "status";
    $("live-status").textContent = "Session started. Show students the QR code below.";
  } catch (err) {
    showSetup("Couldn't start a session: " + err.message, { start: err.code !== "taken", checkAgain: err.code === "taken", isError: true });
  } finally { $("start-classroom").disabled = false; }
}

async function endSession() {
  if (!confirm("End the session for everyone?\n\nStudents' screens go back to \"Waiting for your teacher\", and any browser can then start a new session. Your levels are kept for the next session.")) return;
  $("end-session").disabled = true;
  try {
    onResult(await api("end"));
    showSetup("Session ended. Any browser can now start a new session, including this one. The next session starts with the same levels.", { start: true });
  } catch (err) {
    if (sessionGone(err)) return;
    $("live-status").className = "status error";
    $("live-status").textContent = "Couldn't end the session: " + err.message;
  } finally { $("end-session").disabled = false; }
}

async function checkAgain() {
  $("check-again").disabled = true;
  try { onResult(await api("status")); }
  catch (err) { showSetup("Couldn't load the session: " + err.message, { checkAgain: true, isError: true }); }
  finally { $("check-again").disabled = false; }
}

async function saveLevels() {
  const levels = readLevels();
  const problem = C.problemWithLevels(levels);
  if (problem) { showStatus(problem, true); return; }
  try {
    onResult(await api("saveLevels", { levels }));
    showStatus("Saved. Students get the new chances the next time you change the level or press \"New color for everyone\".", false);
  } catch (err) {
    if (sessionGone(err)) return;
    showStatus("That didn't save: " + err.message, true);
  }
}

function onResult({ isOwner, state }) {
  classroom = state && state.exists ? state : null;
  if (!classroom) {
    editorLoaded = false; // the next session may come with different levels
    showSetup("No session is running. Start one on this browser to become its admin. Only this browser will be able to change the levels until the session ends.", { start: true });
    setControlsEnabled(false);
    return;
  }
  if (!isOwner) {
    showSetup("A session is running from another browser, so you can't change it here. When its admin presses \"End session\" (or after 4 hours without changes), you can start one here.", { checkAgain: true, isError: true });
    setControlsEnabled(false);
    return;
  }
  showSetup("");
  setControlsEnabled(true);
  if (!editorLoaded) { renderEditor(classroom.levels); editorLoaded = true; }
  renderLive();
}

function renderQR() {
  const href = new URL("./", location.href).href; // the student page, next to admin.html; it never changes
  $("student-link").href = href; $("student-link").textContent = href;
  const qr = $("qrcode"); qr.innerHTML = "";
  if (window.QRCode) new QRCode(qr, { text: href, width: 220, height: 220, colorDark: "#111827", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.H });
  else qr.textContent = "QR library did not load. You can still share the student link.";
}

// ----- Start up -----
renderQR();
$("copy-link").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("student-link").href); $("copy-link").textContent = "Copied!"; setTimeout(() => $("copy-link").textContent = "Copy student link", 1600); }
  catch (e) { $("live-status").textContent = "Copy was blocked by your browser. Copy the link manually."; }
});

token = loadToken();
if (!token) {
  showSetup("This browser is blocking saved site data, which the admin page needs to remember that it's the admin. Allow site data (or leave private browsing), then reload.", { isError: true });
} else {
  showSetup("Connecting…");

  $("start-classroom").addEventListener("click", startClassroom);
  $("check-again").addEventListener("click", checkAgain);
  $("end-session").addEventListener("click", endSession);
  $("prev-level").addEventListener("click", () => goToLevel(classroom.currentLevel - 1));
  $("next-level").addEventListener("click", () => goToLevel(classroom.currentLevel + 1));
  $("restart").addEventListener("click", () => goToLevel(0));
  $("redraw").addEventListener("click", () =>
    liveAction("redraw", {}, "Everyone's phone picks a new color for this level within a few seconds."));
  $("add-level").addEventListener("click", () => {
    if (cards().length >= C.MAX_LEVELS) { showStatus(`You can have at most ${C.MAX_LEVELS} levels.`, true); return; }
    const last = cards().at(-1);
    addLevelCard(last ? readCard(last) : C.defaultLevels()[0]); // start from a copy of the last level
    onEdit();
    cards().at(-1).scrollIntoView({ behavior: "smooth", block: "center" });
  });
  $("reset-defaults").addEventListener("click", () => {
    if (!confirm("Replace all levels with the defaults (10 levels, green 90% down to 5%)?")) return;
    renderEditor(C.defaultLevels());
    onEdit();
  });
  $("save-levels").addEventListener("click", saveLevels);

  api("status").then(onResult).catch((err) => {
    showSetup(err.code === "no-storage"
      ? "Almost ready: " + err.message.replace(/^The database/, "the database") + " (See README.md.)"
      : "Couldn't load the classroom: " + err.message, { isError: true });
  });
}
