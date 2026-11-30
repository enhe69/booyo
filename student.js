// Student page: shows this phone's color for the current level.
// It asks the server for the current level every few seconds. When the admin moves everyone to a
// new level (a new "round"), the phone picks a new color. The pick is remembered, so reloading
// the page doesn't give a new color.
import * as C from "./common.js";

const $ = (id) => document.getElementById(id);
const DRAW_KEY = "class-color-randomizer:draw";
const POLL_MS = 3000;
let timer = null, showingColor = false;

function loadDraw() {
  try { return JSON.parse(localStorage.getItem(DRAW_KEY)); } catch (e) { return null; }
}
function storeDraw(draw) {
  try { localStorage.setItem(DRAW_KEY, JSON.stringify(draw)); } catch (e) { /* the color still shows */ }
}

function showMessage(title, note) {
  showingColor = false;
  const screen = $("student-color");
  screen.classList.add("waiting"); screen.style.backgroundColor = ""; screen.style.color = "";
  $("student-eyebrow").textContent = "COLOR RANDOMIZER";
  $("student-color-name").textContent = title;
  $("student-note").textContent = note || "";
  $("student-odds").textContent = "";
}

function showColor(draw, levelCount, colors, isNew) {
  showingColor = true;
  const screen = $("student-color");
  screen.classList.remove("waiting");
  screen.style.backgroundColor = draw.hex;
  screen.style.color = C.readableText(draw.hex);
  $("student-eyebrow").textContent = `LEVEL ${draw.level + 1} OF ${levelCount}`;
  $("student-color-name").textContent = draw.name;
  $("student-odds").textContent = C.oddsText(colors);
  $("student-note").textContent = "Your color changes when your teacher moves to the next level.";
  if (isNew) { screen.classList.remove("pop"); void screen.offsetWidth; screen.classList.add("pop"); }
}

function handle(data) {
  if (!data.exists) { showMessage("Waiting for your teacher…", "Keep this page open. Your color will appear here."); return; }
  const levels = data.levels || [];
  const level = data.currentLevel;
  const colors = levels[level];
  if (!Number.isInteger(level) || C.problemWithLevel(colors)) {
    showMessage("Not ready yet", "Your teacher is still setting up the levels.");
    return;
  }
  let draw = loadDraw();
  const isNew = !draw || draw.round !== data.round || draw.level !== level;
  if (isNew) {
    const pick = C.chooseColor(colors);
    draw = { round: data.round, level, name: pick.name, hex: pick.hex };
    storeDraw(draw);
  }
  showColor(draw, levels.length, colors, isNew);
}

async function poll() {
  clearTimeout(timer);
  try {
    const res = await fetch("api/state", { cache: "no-store" });
    if (!res.ok) {
      const err = await C.apiError(res);
      showMessage("Not set up yet", "Your teacher still needs to finish setting up this website.");
      if (err.code === "no-api") return; // no server to ask; stop polling
    } else {
      handle(await res.json());
    }
  } catch (e) {
    // Offline for a moment: keep showing the color if there is one.
    if (showingColor) $("student-note").textContent = "Reconnecting…";
    else showMessage("Can't connect", "Check your internet connection. This page will keep trying.");
  }
  if (!document.hidden) timer = setTimeout(poll, POLL_MS);
}

// Stop asking while the page is in the background, and check right away when it comes back.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearTimeout(timer); else poll();
});
showMessage("Connecting…");
poll();
