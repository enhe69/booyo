// No server: the teacher's colors and percentages travel inside the student link,
// e.g. ?c=16a34a,99,Green&c=dc2626,1,Red  (hex without #, percent, name).
(function () {
  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = "class-color-randomizer:colors";
  const DEFAULT_COLORS = [
    { name: "Green", hex: "#16a34a", percent: 99 },
    { name: "Red", hex: "#dc2626", percent: 1 }
  ];
  const params = new URLSearchParams(location.search);
  const isStudent = params.has("c");

  function validHex(value) { return /^#[0-9a-fA-F]{6}$/.test(value); }
  function readableText(hex) {
    const c = hex.replace("#", "");
    const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? "#172033" : "#ffffff";
  }
  function total(colors) { return colors.reduce((s, c) => s + (Number.isFinite(c.percent) ? c.percent : 0), 0); }
  function problemWith(colors) {
    if (!colors.length) return "Add at least one color.";
    if (colors.some(c => !c.name || !validHex(c.hex) || !Number.isFinite(c.percent) || c.percent < 0 || c.percent > 100))
      return "Check each color name and percentage. Values must be between 0 and 100.";
    if (Math.abs(total(colors) - 100) > 0.005) return `Percentages currently total ${total(colors).toFixed(2)}%. They must total 100%.`;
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

  // ----- Link encoding -----
  function encodeColors(colors) {
    const search = new URLSearchParams();
    colors.forEach(c => search.append("c", `${c.hex.slice(1).toLowerCase()},${c.percent},${c.name}`));
    return search.toString();
  }
  function decodeColors(search) {
    return search.getAll("c").map(entry => {
      const first = entry.indexOf(","), second = entry.indexOf(",", first + 1);
      if (first < 0 || second < 0) return null;
      return { hex: "#" + entry.slice(0, first), percent: Number(entry.slice(first + 1, second)), name: entry.slice(second + 1).trim() };
    });
  }
  function studentLink(colors) {
    const link = new URL(location.pathname, location.origin);
    link.search = encodeColors(colors);
    return link.href;
  }

  // ----- Student page -----
  function loadStudent() {
    $("student-view").hidden = false;
    const colors = decodeColors(params);
    if (colors.some(c => c === null) || problemWith(colors)) {
      $("student-color-name").textContent = "This link is incomplete. Please ask your teacher for the QR code again.";
      return;
    }
    const selected = chooseColor(colors);
    $("student-color").style.backgroundColor = selected.hex;
    $("student-color").style.color = readableText(selected.hex);
    $("student-color-name").textContent = selected.name;
  }

  // ----- Teacher page -----
  function loadSaved() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(saved) && saved.length) return saved;
    } catch (e) { /* storage unavailable or corrupt: fall back to defaults */ }
    return DEFAULT_COLORS;
  }
  function save(colors) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(colors)); } catch (e) { /* not critical */ }
  }
  function addColorRow(color = { name: "New color", hex: "#3b82f6", percent: 0 }) {
    const row = document.createElement("div");
    row.className = "color-row";
    const name = document.createElement("input"); name.className = "name-input"; name.value = color.name; name.maxLength = 40; name.setAttribute("aria-label", "Color name");
    const picker = document.createElement("input"); picker.type = "color"; picker.value = validHex(color.hex) ? color.hex : "#3b82f6"; picker.setAttribute("aria-label", "Choose color");
    const wrap = document.createElement("div"); wrap.className = "percent-wrap";
    const percent = document.createElement("input"); percent.className = "percent-input"; percent.type = "number"; percent.min = "0"; percent.max = "100"; percent.step = "0.01"; percent.value = Number(color.percent); percent.setAttribute("aria-label", "Probability percentage");
    const suffix = document.createElement("span"); suffix.textContent = "%"; wrap.append(percent, suffix);
    const remove = document.createElement("button"); remove.className = "remove-button"; remove.type = "button"; remove.textContent = "×"; remove.title = "Remove color"; remove.setAttribute("aria-label", "Remove color");
    remove.addEventListener("click", () => { row.remove(); onEdit(); });
    [name, picker, percent].forEach(el => el.addEventListener("input", onEdit));
    row.append(name, picker, wrap, remove); $("color-rows").append(row); updateTotal();
  }
  function readRows() {
    return [...document.querySelectorAll(".color-row")].map(row => ({
      name: row.querySelector(".name-input").value.trim(),
      hex: row.querySelector('input[type="color"]').value,
      percent: Number(row.querySelector(".percent-input").value)
    }));
  }
  function updateTotal() {
    const rows = readRows();
    const pill = $("total-pill"); pill.textContent = `Total: ${total(rows).toFixed(2).replace(/\.00$/, "")}%`;
    const ok = !problemWith(rows);
    pill.classList.toggle("valid", ok);
    pill.classList.toggle("invalid", !ok);
  }
  function onEdit() {
    updateTotal();
    const status = $("save-status"); status.className = "status";
    status.textContent = "You have changes. Click \"Update QR code\" to use them.";
  }
  function renderQR(colors) {
    const href = studentLink(colors);
    $("student-link").href = href; $("student-link").textContent = href;
    const qr = $("qrcode"); qr.innerHTML = "";
    if (window.QRCode) new QRCode(qr, { text: href, width: 220, height: 220, colorDark: "#111827", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
    else qr.textContent = "QR library did not load. You can still share the student link.";
  }
  function publish() {
    const colors = readRows();
    const status = $("save-status"); status.className = "status";
    const problem = problemWith(colors);
    if (problem) { status.textContent = problem; status.classList.add("error"); return; }
    save(colors); renderQR(colors);
    status.textContent = "QR code updated. Show the new code to students.";
  }
  function loadTeacher() {
    $("admin-view").hidden = false;
    $("dashboard").hidden = false;
    const colors = loadSaved();
    colors.forEach(c => addColorRow(c));
    if (!problemWith(readRows())) renderQR(readRows());
    $("add-color").addEventListener("click", () => { addColorRow(); onEdit(); });
    $("save-settings").addEventListener("click", publish);
    $("copy-link").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText($("student-link").href); $("copy-link").textContent = "Copied!"; setTimeout(() => $("copy-link").textContent = "Copy student link", 1600); }
      catch (e) { $("save-status").textContent = "Copy was blocked by your browser. Copy the link above manually."; }
    });
  }

  if (isStudent) loadStudent(); else loadTeacher();
})();
