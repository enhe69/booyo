// Shared helpers for the main page (index.html) and the admin page (admin.html).
// No server: levels are saved in this browser and also travel inside the student link,
// e.g. ?p=1,16a34a,99,Green&p=1,dc2626,1,Red&p=2,16a34a,90,Green ...  (level, hex without #, percent, name)
window.CCR = (function () {
  const STORAGE_KEY = "class-color-randomizer:levels";
  const MAX_LEVELS = 10;
  const MAX_COLORS = 10;
  const GREEN = "#16a34a", RED = "#dc2626";
  const DEFAULT_LEVELS = [
    [{ name: "Green", hex: GREEN, percent: 99 }, { name: "Red", hex: RED, percent: 1 }],
    [{ name: "Green", hex: GREEN, percent: 90 }, { name: "Red", hex: RED, percent: 10 }],
    [{ name: "Green", hex: GREEN, percent: 65 }, { name: "Red", hex: RED, percent: 35 }]
  ];

  function copy(levels) { return levels.map(colors => colors.map(c => ({ ...c }))); }
  function validHex(value) { return /^#[0-9a-fA-F]{6}$/.test(value); }
  function readableText(hex) {
    const c = hex.replace("#", "");
    const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? "#172033" : "#ffffff";
  }
  function total(colors) { return colors.reduce((s, c) => s + (Number.isFinite(c.percent) ? c.percent : 0), 0); }
  function problemWithLevel(colors) {
    if (!colors.length) return "needs at least one color.";
    if (colors.length > MAX_COLORS) return `can have at most ${MAX_COLORS} colors.`;
    if (colors.some(c => !c.name)) return "has a color with no name.";
    if (colors.some(c => !validHex(c.hex) || !Number.isFinite(c.percent) || c.percent < 0 || c.percent > 100))
      return "has a percentage that is not between 0 and 100.";
    if (Math.abs(total(colors) - 100) > 0.005) return `adds up to ${total(colors).toFixed(2)}% instead of 100%.`;
    return "";
  }
  function problemWithLevels(levels) {
    if (!levels.length) return "Add at least one level.";
    if (levels.length > MAX_LEVELS) return `You can have at most ${MAX_LEVELS} levels.`;
    for (let i = 0; i < levels.length; i++) {
      const p = problemWithLevel(levels[i]);
      if (p) return `Level ${i + 1} ${p}`;
    }
    return "";
  }
  function chooseColor(colors) {
    const draw = Math.random() * 100;
    let cumulative = 0;
    for (const color of colors) {
      cumulative += color.percent;
      if (draw < cumulative) return color;
    }
    return colors[colors.length - 1]; // protects against tiny floating-point rounding differences
  }
  function oddsText(colors) { return colors.map(c => `${c.name} ${c.percent}%`).join(" · "); }

  // ----- Link encoding -----
  function encodeLevels(levels) {
    const search = new URLSearchParams();
    levels.forEach((colors, i) => colors.forEach(c =>
      search.append("p", `${i + 1},${c.hex.slice(1).toLowerCase()},${c.percent},${c.name}`)));
    return search.toString();
  }
  function splitFields(entry, count) { // split on the first (count - 1) commas; the last field may contain commas
    const out = [];
    let rest = entry;
    for (let i = 0; i < count - 1; i++) {
      const at = rest.indexOf(",");
      if (at < 0) return null;
      out.push(rest.slice(0, at)); rest = rest.slice(at + 1);
    }
    out.push(rest);
    return out;
  }
  // Returns null when the link carries no levels, otherwise the levels. Throws if the link is broken.
  function decodeLevels(search) {
    const entries = search.getAll("p"), legacy = search.getAll("c");
    if (!entries.length && !legacy.length) return null;
    const broken = new Error("This link is incomplete. Please ask your teacher for the QR code again.");
    const byLevel = new Map();
    entries.forEach(entry => {
      const f = splitFields(entry, 4);
      if (!f || !/^\d+$/.test(f[0])) throw broken;
      const n = Number(f[0]);
      if (!byLevel.has(n)) byLevel.set(n, []);
      byLevel.get(n).push({ hex: "#" + f[1], percent: Number(f[2]), name: f[3].trim() });
    });
    legacy.forEach(entry => { // links made before levels existed (?c=hex,percent,name) become Level 1
      const f = splitFields(entry, 3);
      if (!f) throw broken;
      if (!byLevel.has(1)) byLevel.set(1, []);
      byLevel.get(1).push({ hex: "#" + f[0], percent: Number(f[1]), name: f[2].trim() });
    });
    const levels = [];
    for (let n = 1; n <= byLevel.size; n++) {
      if (!byLevel.has(n)) throw broken;
      levels.push(byLevel.get(n));
    }
    if (problemWithLevels(levels)) throw broken;
    return levels;
  }

  // ----- Saved levels (this browser only) -----
  function loadSavedLevels() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(saved) && saved.every(Array.isArray) && !problemWithLevels(saved)) return saved;
    } catch (e) { /* storage unavailable or corrupt */ }
    return null;
  }
  function saveLevels(levels) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(levels)); return true; } catch (e) { return false; }
  }

  return {
    MAX_LEVELS, MAX_COLORS, DEFAULT_LEVELS: copy(DEFAULT_LEVELS), copy,
    validHex, readableText, problemWithLevels, chooseColor, oddsText,
    encodeLevels, decodeLevels, loadSavedLevels, saveLevels
  };
})();
