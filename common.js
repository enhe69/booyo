// Shared code for the student page (index.html) and the admin page (admin.html).
// The classroom lives in one Firestore document, classroom/current:
//   { ownerUid, levels: [{ colors: [{ name, hex, percent }] }], currentLevel, round, updatedAt }
// `round` is a random id that changes every time the admin moves everyone (new level, restart,
// or "new color for everyone"); each phone picks a new color when it sees a new round.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { doc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const MAX_LEVELS = 10;
export const MAX_COLORS = 10;
const GREEN = "#16a34a", RED = "#dc2626";
// Green gets less likely at every level.
const DEFAULT_GREEN = [90, 80, 70, 60, 50, 40, 30, 20, 10, 5];
export function defaultLevels() {
  return DEFAULT_GREEN.map(g => [{ name: "Green", hex: GREEN, percent: g }, { name: "Red", hex: RED, percent: 100 - g }]);
}

export function validHex(value) { return /^#[0-9a-fA-F]{6}$/.test(value); }
export function readableText(hex) {
  const c = hex.replace("#", "");
  const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? "#172033" : "#ffffff";
}
function total(colors) { return colors.reduce((s, c) => s + (Number.isFinite(c.percent) ? c.percent : 0), 0); }
export function problemWithLevel(colors) {
  if (!Array.isArray(colors) || !colors.length) return "needs at least one color.";
  if (colors.length > MAX_COLORS) return `can have at most ${MAX_COLORS} colors.`;
  if (colors.some(c => !c.name)) return "has a color with no name.";
  if (colors.some(c => !validHex(c.hex) || !Number.isFinite(c.percent) || c.percent < 0 || c.percent > 100))
    return "has a percentage that is not between 0 and 100.";
  if (Math.abs(total(colors) - 100) > 0.005) return `adds up to ${total(colors).toFixed(2)}% instead of 100%.`;
  return "";
}
export function problemWithLevels(levels) {
  if (!levels.length) return "Add at least one level.";
  if (levels.length > MAX_LEVELS) return `You can have at most ${MAX_LEVELS} levels.`;
  for (let i = 0; i < levels.length; i++) {
    const p = problemWithLevel(levels[i]);
    if (p) return `Level ${i + 1} ${p}`;
  }
  return "";
}
export function chooseColor(colors) {
  const draw = Math.random() * 100;
  let cumulative = 0;
  for (const color of colors) {
    cumulative += color.percent;
    if (draw < cumulative) return color;
  }
  return colors[colors.length - 1]; // protects against tiny floating-point rounding differences
}
export function oddsText(colors) { return colors.map(c => `${c.name} ${c.percent}%`).join(" · "); }
export function newRound() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

// Firestore can't store an array directly inside an array, so each level is stored as { colors: [...] }.
export function toStored(levels) { return levels.map(colors => ({ colors })); }
export function fromStored(stored) {
  return Array.isArray(stored) ? stored.map(l => (l && Array.isArray(l.colors) ? l.colors : [])) : [];
}

export function configIsReady() {
  const { apiKey, projectId } = firebaseConfig;
  return Boolean(apiKey && !apiKey.includes("PASTE_") && projectId && !projectId.includes("PASTE_"));
}
let app;
export function firebaseApp() { return app || (app = initializeApp(firebaseConfig)); }
export function classroomDoc(db) { return doc(db, "classroom", "current"); }
