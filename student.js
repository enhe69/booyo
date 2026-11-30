// Student page: shows this phone's color for the current level, live.
// When the admin moves everyone to a new level (a new "round"), the phone picks a new color.
// The pick is remembered, so reloading the page doesn't give a new color.
import { getFirestore, onSnapshot } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import * as C from "./common.js";

const $ = (id) => document.getElementById(id);
const DRAW_KEY = "class-color-randomizer:draw";

function loadDraw() {
  try { return JSON.parse(localStorage.getItem(DRAW_KEY)); } catch (e) { return null; }
}
function storeDraw(draw) {
  try { localStorage.setItem(DRAW_KEY, JSON.stringify(draw)); } catch (e) { /* the color still shows */ }
}

function showMessage(title, note) {
  const screen = $("student-color");
  screen.classList.add("waiting"); screen.style.backgroundColor = ""; screen.style.color = "";
  $("student-eyebrow").textContent = "COLOR RANDOMIZER";
  $("student-color-name").textContent = title;
  $("student-note").textContent = note || "";
  $("student-odds").textContent = "";
}

function showColor(draw, levelCount, colors, isNew) {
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

if (!C.configIsReady()) {
  showMessage("Not set up yet", "Your teacher still needs to finish setting up this website.");
} else {
  showMessage("Connecting…");
  const db = getFirestore(C.firebaseApp());
  onSnapshot(C.classroomDoc(db), (snap) => {
    if (!snap.exists()) { showMessage("Waiting for your teacher…", "Keep this page open. Your color will appear here."); return; }
    const data = snap.data();
    const levels = C.fromStored(data.levels);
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
  }, () => {
    showMessage("Can't connect", "Check your internet connection, then reload this page.");
  });
}
