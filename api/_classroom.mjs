// Shared server code for the API functions. (Files starting with "_" are not turned into routes by Vercel.)
// The classroom is one JSON value in a Redis database connected to the project from Vercel's Storage tab:
//   { ownerHash, levels: [[{ name, hex, percent }]], currentLevel, round, updatedAt }
// Two kinds of Redis work:
//   - Upstash for Redis: Vercel adds a REST address + token (e.g. KV_REST_API_URL / KV_REST_API_TOKEN).
//   - Redis (Redis Cloud) and others: Vercel adds a connection address, e.g. REDIS_URL or STORAGE_URL = redis://...
import { createHash } from "node:crypto";

const KEY = "ccr:classroom";
const LAST_LEVELS_KEY = "ccr:last-levels"; // the most recent levels, kept after a session ends
// A session ends by itself after this long without any admin action, so a forgotten session
// never locks everyone else out. Every admin action restarts the clock.
const SESSION_SECONDS = 4 * 60 * 60;
const MAX_LEVELS = 10, MAX_COLORS = 10;

export class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// The setting names depend on the prefix chosen when connecting the database, so look for them by shape.
function restSettings(env) {
  const pairs = [["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"], ["KV_REST_API_URL", "KV_REST_API_TOKEN"]];
  for (const name of Object.keys(env)) {
    if (name.endsWith("_REST_API_URL")) pairs.push([name, name.replace(/_URL$/, "_TOKEN")]);
  }
  for (const [u, t] of pairs) if (env[u] && env[t]) return { url: env[u].replace(/\/$/, ""), token: env[t] };
  return null;
}
function connectionUrl(env) {
  const names = ["REDIS_URL", ...Object.keys(env).filter(n => n.endsWith("_URL")).sort()];
  const name = names.find(n => /^rediss?:\/\//.test(env[n] || ""));
  return name ? env[name] : null;
}

// Upstash's REST API: one HTTPS request per command.
function restDatabase({ url, token }) {
  async function run(command) {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(command)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new HttpError(502, "The database returned an error: " + (data.error || res.status), "storage-error");
    return data.result;
  }
  const ttl = (seconds) => (seconds ? ["EX", String(seconds)] : []);
  return {
    get: (key) => run(["GET", key]),
    set: (key, value, seconds) => run(["SET", key, value, ...ttl(seconds)]),
    setIfMissing: async (key, value, seconds) => (await run(["SET", key, value, "NX", ...ttl(seconds)])) === "OK",
    del: (key) => run(["DEL", key])
  };
}

// A normal Redis connection, kept open between requests while the function stays warm.
let connecting = null;
function connectionDatabase(url) {
  if (!connecting) {
    connecting = (async () => {
      const { createClient } = await import("redis");
      const client = createClient({ url, socket: { connectTimeout: 5000, reconnectStrategy: false } });
      client.on("error", () => { connecting = null; }); // reconnect on the next request
      await client.connect();
      return client;
    })().catch((err) => {
      connecting = null;
      throw new HttpError(502, "Couldn't connect to the database: " + err.message, "storage-error");
    });
  }
  const withClient = async (fn) => {
    const client = await connecting;
    try { return await fn(client); } catch (err) {
      connecting = null;
      throw new HttpError(502, "The database returned an error: " + err.message, "storage-error");
    }
  };
  const ttl = (seconds) => (seconds ? { EX: seconds } : {});
  return {
    get: (key) => withClient(c => c.get(key)),
    set: (key, value, seconds) => withClient(c => c.set(key, value, ttl(seconds))),
    setIfMissing: (key, value, seconds) => withClient(async c => (await c.set(key, value, { NX: true, ...ttl(seconds) })) === "OK"),
    del: (key) => withClient(c => c.del(key))
  };
}

function database() {
  const env = process.env;
  const rest = restSettings(env);
  if (rest) return restDatabase(rest);
  const url = connectionUrl(env);
  if (url) return connectionDatabase(url);
  // List only the *names* of database-looking settings (never their values) to help with setup.
  const seen = Object.keys(env).filter(n => /REDIS|KV_|UPSTASH|STORAGE/i.test(n)).sort();
  throw new HttpError(503, "The database isn't connected yet. In Vercel, open the project → Storage → connect the Redis database to this project, then redeploy. " +
    (seen.length ? `Database settings this deployment can see: ${seen.join(", ")}.` : "This deployment can't see any database settings."), "no-storage");
}

export async function loadClassroom() {
  const raw = await database().get(KEY);
  return raw ? JSON.parse(raw) : null;
}
export async function saveClassroom(classroom) {
  await database().set(KEY, JSON.stringify(classroom), SESSION_SECONDS);
}
// Creates the classroom only if none exists yet. Returns false if someone else got there first.
export async function createClassroom(classroom) {
  return database().setIfMissing(KEY, JSON.stringify(classroom), SESSION_SECONDS);
}
// Ends the session: students go back to "waiting" and any browser can start a new one.
export async function deleteClassroom() {
  await database().del(KEY);
}
export async function loadLastLevels() {
  const raw = await database().get(LAST_LEVELS_KEY);
  try { return raw ? checkLevels(JSON.parse(raw)) : null; } catch (e) { return null; }
}
export async function saveLastLevels(levels) {
  await database().set(LAST_LEVELS_KEY, JSON.stringify(levels));
}

export function hashToken(token) { return createHash("sha256").update(String(token)).digest("hex"); }
export function newRound() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

// What students and the admin page are allowed to see (never the owner hash).
export function publicState(c) {
  return c ? { exists: true, levels: c.levels, currentLevel: c.currentLevel, round: c.round, updatedAt: c.updatedAt } : { exists: false };
}

// Server-side check of levels sent by the admin page: 1-10 levels, 1-10 colors each, adding up to 100%.
export function checkLevels(levels) {
  if (!Array.isArray(levels) || levels.length < 1 || levels.length > MAX_LEVELS) throw new HttpError(400, `There must be between 1 and ${MAX_LEVELS} levels.`);
  return levels.map((colors, i) => {
    if (!Array.isArray(colors) || colors.length < 1 || colors.length > MAX_COLORS) throw new HttpError(400, `Level ${i + 1} must have between 1 and ${MAX_COLORS} colors.`);
    const clean = colors.map(c => ({
      name: typeof c?.name === "string" ? c.name.trim().slice(0, 40) : "",
      hex: typeof c?.hex === "string" ? c.hex.toLowerCase() : "",
      percent: Number(c?.percent)
    }));
    if (clean.some(c => !c.name || !/^#[0-9a-f]{6}$/.test(c.hex) || !Number.isFinite(c.percent) || c.percent < 0 || c.percent > 100))
      throw new HttpError(400, `Level ${i + 1} has a color with a missing name, a bad color, or a percentage outside 0-100.`);
    const total = clean.reduce((s, c) => s + c.percent, 0);
    if (Math.abs(total - 100) > 0.01) throw new HttpError(400, `Level ${i + 1} adds up to ${total}% instead of 100%.`);
    return clean;
  });
}

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}
export function errorResponse(err) {
  if (err instanceof HttpError) return json({ error: err.message, code: err.code }, err.status, { "Cache-Control": "no-store" });
  console.error(err);
  return json({ error: "Something went wrong on the server." }, 500, { "Cache-Control": "no-store" });
}
