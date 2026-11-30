// GET /api/state — the current level and levels, read by every student's phone every few seconds.
// Vercel's CDN keeps the answer for 1 second, so a whole class costs about one database read per second.
import { loadClassroom, publicState, json, errorResponse } from "./_classroom.mjs";

export async function GET() {
  try {
    return json(publicState(await loadClassroom()), 200, {
      "Cache-Control": "no-store",                 // browsers always ask again
      "Vercel-CDN-Cache-Control": "max-age=1"      // Vercel's CDN may reuse the answer for 1 second
    });
  } catch (err) {
    return errorResponse(err);
  }
}
