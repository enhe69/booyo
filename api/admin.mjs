// POST /api/admin — changes made from the admin page.
// Body: { token, action, ... }. The admin browser keeps a random token; the browser that starts a
// session becomes its owner, and every later change must come with the same token. The owner can
// "end" the session (or it times out after 4 hours without changes); then any browser can start one.
import {
  loadClassroom, saveClassroom, createClassroom, deleteClassroom, loadLastLevels, saveLastLevels,
  hashToken, newRound, publicState, checkLevels, json, errorResponse, HttpError
} from "./_classroom.mjs";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request) {
  try {
    const body = await request.json().catch(() => { throw new HttpError(400, "Bad request."); });
    const { token, action } = body || {};
    if (typeof token !== "string" || token.length < 20 || token.length > 200) throw new HttpError(400, "Missing admin token.");
    const hash = hashToken(token);

    if (action === "start") {
      // Reuse the levels from the last session if there are any; otherwise use the ones sent (the defaults).
      const levels = (await loadLastLevels()) || checkLevels(body.levels);
      const created = await createClassroom({ ownerHash: hash, levels, currentLevel: 0, round: newRound(), updatedAt: Date.now() });
      const classroom = await loadClassroom();
      if (!created && classroom?.ownerHash !== hash) throw new HttpError(409, "Another browser started a session first.", "taken");
      return json({ isOwner: true, state: publicState(classroom) }, 200, NO_STORE);
    }

    const classroom = await loadClassroom();
    const isOwner = Boolean(classroom && classroom.ownerHash === hash);
    if (action === "status") return json({ isOwner, state: publicState(classroom) }, 200, NO_STORE);

    if (!classroom) throw new HttpError(409, "There's no session running. It may have been ended or timed out; reload the page.", "not-started");
    if (!isOwner) throw new HttpError(403, "This browser isn't the session's admin.", "not-owner");

    if (action === "end") {
      await saveLastLevels(classroom.levels);
      await deleteClassroom();
      return json({ isOwner: false, state: publicState(null) }, 200, NO_STORE);
    }

    if (action === "goto") {
      const level = body.level;
      if (!Number.isInteger(level) || level < 0 || level >= classroom.levels.length) throw new HttpError(400, "That level doesn't exist.");
      Object.assign(classroom, { currentLevel: level, round: newRound() });
    } else if (action === "redraw") {
      classroom.round = newRound();
    } else if (action === "saveLevels") {
      classroom.levels = checkLevels(body.levels);
      classroom.currentLevel = Math.min(classroom.currentLevel, classroom.levels.length - 1);
      await saveLastLevels(classroom.levels);
    } else {
      throw new HttpError(400, "Unknown action.");
    }
    classroom.updatedAt = Date.now();
    await saveClassroom(classroom);
    return json({ isOwner: true, state: publicState(classroom) }, 200, NO_STORE);
  } catch (err) {
    return errorResponse(err);
  }
}
