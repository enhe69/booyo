// POST /api/admin — changes made from the admin page.
// Body: { token, action, ... }. The admin browser keeps a random token; the first browser to "start"
// the classroom becomes its owner, and every later change must come with the same token.
import {
  loadClassroom, saveClassroom, createClassroom, hashToken, newRound, publicState, checkLevels,
  json, errorResponse, HttpError
} from "./_classroom.mjs";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request) {
  try {
    const body = await request.json().catch(() => { throw new HttpError(400, "Bad request."); });
    const { token, action } = body || {};
    if (typeof token !== "string" || token.length < 20 || token.length > 200) throw new HttpError(400, "Missing admin token.");
    const hash = hashToken(token);

    if (action === "start") {
      const levels = checkLevels(body.levels);
      const created = await createClassroom({ ownerHash: hash, levels, currentLevel: 0, round: newRound(), updatedAt: Date.now() });
      const classroom = await loadClassroom();
      if (!created && classroom?.ownerHash !== hash) throw new HttpError(409, "This classroom was already started from another browser.", "taken");
      return json({ isOwner: true, state: publicState(classroom) }, 200, NO_STORE);
    }

    const classroom = await loadClassroom();
    const isOwner = Boolean(classroom && classroom.ownerHash === hash);
    if (action === "status") return json({ isOwner, state: publicState(classroom) }, 200, NO_STORE);

    if (!classroom) throw new HttpError(409, "The classroom hasn't been started yet.", "not-started");
    if (!isOwner) throw new HttpError(403, "This browser isn't the classroom's admin.", "not-owner");

    if (action === "goto") {
      const level = body.level;
      if (!Number.isInteger(level) || level < 0 || level >= classroom.levels.length) throw new HttpError(400, "That level doesn't exist.");
      Object.assign(classroom, { currentLevel: level, round: newRound() });
    } else if (action === "redraw") {
      classroom.round = newRound();
    } else if (action === "saveLevels") {
      classroom.levels = checkLevels(body.levels);
      classroom.currentLevel = Math.min(classroom.currentLevel, classroom.levels.length - 1);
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
