// Admin page: edit the levels, save them in this browser, and make a QR code for students.
(function () {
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
  // Scale every row in a level so they add up to 100%, keeping their proportions.
  function normalize(card) {
    const inputs = percentInputs(card);
    distribute(10000, inputs.map(i => toHundredths(Number(i.value)))).forEach((h, k) => setPercent(inputs[k], h));
  }
  // The edited row keeps its value; the level's other rows share the rest, keeping their proportions.
  function rebalance(card, edited) {
    const others = percentInputs(card).filter(i => i !== edited);
    if (!others.length) { setPercent(edited, 10000); return; }
    const raw = Number(edited.value);
    const own = Math.min(10000, Math.max(0, toHundredths(raw)));
    if (edited.value !== "" && (raw < 0 || raw > 100)) setPercent(edited, own);
    distribute(10000 - own, others.map(i => toHundredths(Number(i.value)))).forEach((h, k) => setPercent(others[k], h));
  }

  // ----- Building the editor -----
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
    const picker = document.createElement("input"); picker.type = "color"; picker.value = CCR.validHex(color.hex) ? color.hex : "#3b82f6"; picker.setAttribute("aria-label", "Choose color");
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
      if (card.querySelectorAll(".color-row").length >= CCR.MAX_COLORS) { showStatus(`A level can have at most ${CCR.MAX_COLORS} colors.`, true); return; }
      addColorRow(card, { name: "New color", hex: "#3b82f6", percent: 0 }); onEdit();
    });
    card.querySelector(".remove-level").addEventListener("click", () => {
      if (cards().length === 1) return;
      card.remove(); onEdit();
    });
    $("levels").append(card);
    normalize(card);
  }

  function refreshCards() {
    const all = cards();
    all.forEach((card, i) => {
      card.querySelector(".level-name").textContent = `Level ${i + 1}`;
      card.querySelector(".level-summary").textContent = CCR.oddsText(readCard(card));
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

  // ----- Saving and the QR code -----
  function playerLink(levels) {
    const link = new URL("./", location.href); // the main page, next to admin.html
    link.search = CCR.encodeLevels(levels);
    return link.href;
  }
  function renderQR(levels) {
    const href = playerLink(levels);
    $("student-link").href = href; $("student-link").textContent = href;
    const qr = $("qrcode"); qr.innerHTML = "";
    if (!window.QRCode) { qr.textContent = "QR library did not load. You can still share the student link."; return; }
    try {
      new QRCode(qr, { text: href, width: 220, height: 220, colorDark: "#111827", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.L });
    } catch (e) {
      qr.innerHTML = "";
      qr.textContent = "Too many levels or colors to fit in a QR code. Use fewer, or shorter color names. You can still share the link.";
    }
  }
  function save() {
    const levels = readLevels();
    const problem = CCR.problemWithLevels(levels);
    if (problem) { showStatus(problem, true); return; }
    const stored = CCR.saveLevels(levels);
    renderQR(levels);
    showStatus(stored
      ? "Saved. The main page on this computer uses these levels, and the QR code below is updated."
      : "QR code updated, but this browser would not save the levels, so the main page on this computer won't see them.", !stored);
  }

  const levels = CCR.loadSavedLevels() || CCR.DEFAULT_LEVELS;
  levels.forEach(addLevelCard);
  refreshCards();
  renderQR(readLevels());

  $("add-level").addEventListener("click", () => {
    if (cards().length >= CCR.MAX_LEVELS) { showStatus(`You can have at most ${CCR.MAX_LEVELS} levels.`, true); return; }
    const last = cards().at(-1);
    addLevelCard(last ? readCard(last) : CCR.DEFAULT_LEVELS[0]); // start from a copy of the last level
    onEdit();
    cards().at(-1).scrollIntoView({ behavior: "smooth", block: "center" });
  });
  $("reset-defaults").addEventListener("click", () => {
    if (!confirm("Replace all levels with the defaults (99/1, 90/10, 65/35)?")) return;
    $("levels").innerHTML = "";
    CCR.DEFAULT_LEVELS.forEach(addLevelCard);
    onEdit();
  });
  $("save-levels").addEventListener("click", save);
  $("copy-link").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("student-link").href); $("copy-link").textContent = "Copied!"; setTimeout(() => $("copy-link").textContent = "Copy student link", 1600); }
    catch (e) { showStatus("Copy was blocked by your browser. Copy the link above manually.", true); }
  });
})();
