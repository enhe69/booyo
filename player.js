// Main page: each press picks a color using the current level, then moves to the next level.
// After the last level it starts again at Level 1.
(function () {
  const $ = (id) => document.getElementById(id);
  const PROGRESS_KEY = "class-color-randomizer:progress";

  let levels, fromLink = false;
  try {
    levels = CCR.decodeLevels(new URLSearchParams(location.search));
    fromLink = levels !== null;
  } catch (err) {
    $("player-error").textContent = err.message;
    $("pick").disabled = true;
    return;
  }
  if (!fromLink) levels = CCR.loadSavedLevels() || CCR.DEFAULT_LEVELS;
  $("admin-link").hidden = fromLink; // students arriving from the QR code don't need the admin link

  // Progress (next level and pick count) is remembered in this browser, and resets when the levels change.
  const signature = CCR.encodeLevels(levels);
  let next = 0, picks = 0;
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY));
    if (saved && saved.signature === signature) { next = saved.next % levels.length; picks = saved.picks || 0; }
  } catch (e) { /* start fresh */ }
  function saveProgress() {
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ signature, next, picks })); } catch (e) { /* not critical */ }
  }

  function renderLevel() {
    const track = $("level-track"); track.innerHTML = "";
    levels.forEach((_, i) => {
      const chip = document.createElement("span");
      chip.className = "level-chip" + (i === next ? " current" : "");
      chip.textContent = i + 1;
      chip.setAttribute("aria-label", `Level ${i + 1}${i === next ? " (next)" : ""}`);
      track.append(chip);
    });
    $("level-title").textContent = `Level ${next + 1} of ${levels.length}`;
    $("level-odds").textContent = CCR.oddsText(levels[next]);
  }

  function pick() {
    const level = next;
    const selected = CCR.chooseColor(levels[level]);
    picks++;
    next = (level + 1) % levels.length;
    saveProgress();

    const result = $("pick-result");
    result.hidden = false;
    result.style.backgroundColor = selected.hex;
    result.style.color = CCR.readableText(selected.hex);
    $("pick-name").textContent = selected.name;
    $("pick-caption").textContent = `Level ${level + 1} · Pick #${picks}`;
    result.classList.remove("pop"); void result.offsetWidth; result.classList.add("pop"); // replay the animation
    $("next-note").textContent = next === 0 && levels.length > 1
      ? "That was the last level. The next press starts again at Level 1."
      : `Next press: Level ${next + 1}.`;
    renderLevel();
  }

  function restart() {
    next = 0; picks = 0; saveProgress();
    $("pick-result").hidden = true; $("next-note").textContent = "";
    renderLevel();
  }

  renderLevel();
  $("pick").addEventListener("click", pick);
  $("restart").addEventListener("click", restart);
})();
