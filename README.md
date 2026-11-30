# Class Color Randomizer

A live classroom color game. Students scan one QR code and keep the page open; their phone shows a random color. The admin moves everyone through levels, and at each level green gets less likely. When the level changes, every phone picks a new color within a few seconds.

Runs on **Vercel**: static pages, two small serverless functions, and a free **Redis** database connected from Vercel's Storage tab (either **Redis** or **Upstash for Redis** works).

## How it works
- **Student page (`/`).** Shows the student's color full screen, with the level number and the chances. It checks for a new level every 3 seconds; when the admin changes the level, the phone picks a new color automatically. Reloading keeps the same color, so students can't re-roll.
- **Admin page (`/admin.html`).**
  - **Live now:** *Next level* / *Previous level*, number buttons to jump to any level, *New color for everyone* (same level, everyone picks again), and *Restart at Level 1*.
  - **Student QR code:** one code that never changes.
  - **Levels:** edit each level's colors and percentages, add or remove levels (up to 10, with up to 10 colors each), then *Save levels*. Each level's percentages always add up to 100%: changing one color scales the others to fill the rest. Saved changes reach students the next time you change the level or press *New color for everyone*.
- **Default levels** (green / red): 90/10, 80/20, 70/30, 60/40, 50/50, 40/60, 30/70, 20/80, 10/90, 5/95.
- **Sessions, no login screen.** The admin page keeps a random secret in the browser. Whoever presses **Start a session on this browser** becomes the admin for that session, and the server rejects changes from every other browser, including a student who opens `/admin.html`.
  - **End session** (admin only) ends it for everyone: students' screens go back to "Waiting for your teacher…", and any browser can start the next session.
  - A session also **ends by itself after 4 hours without any admin action**, so a forgotten session never locks anyone out.
  - The next session starts with the levels from the last one, so custom levels aren't lost.

## Files
- `index.html`, `student.js` – student page
- `admin.html`, `admin.js` – admin page
- `common.js` – shared browser code (default levels, random pick)
- `styles.css` – styling
- `api/state.mjs` – `GET /api/state`: the current level, read by phones (cached by Vercel for 1 second)
- `api/admin.mjs` – `POST /api/admin`: start the classroom, change level, save levels (admin browser only)
- `api/_classroom.mjs` – shared server code: database access (Upstash REST or a normal Redis connection) and checks
- `package.json` – the `redis` library used for normal Redis connections (Vercel installs it on deploy)

## Setup on Vercel (one time, about 3 minutes)
1. In the Vercel dashboard, open this project and go to the **Storage** tab.
2. Click **Create Database**, choose **Redis** (or **Upstash for Redis**), pick the **Free** plan and a region near you, and create it.
3. In the **Configure** dialog, keep the defaults and click **Connect Project**. Vercel adds the database settings automatically: `REDIS_URL` / `STORAGE_URL` for Redis, or `KV_REST_API_URL` and `KV_REST_API_TOKEN` for Upstash. The code finds them whatever prefix you choose.
4. Redeploy so the project picks them up: **Deployments** → the latest deployment → **⋯** → **Redeploy**. (Any new push to GitHub also redeploys.)
5. Open `https://YOUR-PROJECT.vercel.app/admin.html` on the computer you'll use in class and press **Start a session on this browser**.

Then show students the QR code and use **Next level ▶** to move everyone up.

## Lost admin access
Admin access belongs to the browser that started the session. Normally you just press **End session** there, or wait: the session ends by itself 4 hours after the last admin action. To end it right away without that browser (for example after clearing its data), delete the key `ccr:classroom` from the database, then start a session from the new browser. In Vercel open **Storage** → your database, then use its provider's data browser or console (for Upstash: **Open in Upstash** → **Data Browser**; for Redis: **Open in Redis** → the database's data browser, or run `DEL ccr:classroom` in its CLI).

## Important notes
- Students need an internet connection and should keep the page open. A phone that was locked or in the background catches up as soon as the page is visible again.
- Free-plan usage: each open student page makes one request every 3 seconds (about 1,200 an hour per phone, paused while the page is in the background). Thanks to the 1-second cache, the database sees at most about one read per second no matter how many phones there are. Vercel's free Hobby plan includes a monthly allowance of requests; a class of 30 for an hour uses about 36,000. Check **Usage** in the Vercel dashboard if you use it a lot.
- The random pick runs on each student's phone. A determined student could fake their color with browser tools, so this is fine for classroom activities but not a tamper-proof lottery.
- This is independent probability, not an exact quota: at 70/30, every phone has those odds, but a class of 30 won't always get exactly 21 green and 9 red.
