# Class Color Randomizer

A mobile-friendly classroom color picker with levels. Each press of the button picks one random color using the current level's chances, then moves on to the next level. No accounts and no server.

## How it works
- **Levels.** Each level has its own colors and percentages. By default:

  | Level | Green | Red |
  |---|---|---|
  | 1 | 99% | 1% |
  | 2 | 90% | 10% |
  | 3 | 65% | 35% |

- **Main page (`index.html`).** A big **Pick a random color** button. Each press picks a color using the current level, then moves to the next level. After the last level it starts again at Level 1. **Start over at Level 1** resets it. The page remembers which level is next.
- **Admin page (`admin.html`).** Add, remove, and edit levels and their colors, then click **Save levels**. Each level's percentages always add up to 100%: changing one color scales the others to fill the rest, keeping their proportions. New colors start at 0%, and a removed color's share goes to the others. New levels start as a copy of the last level. Up to 10 levels with up to 10 colors each.
- **Student QR code.** The admin page makes a QR code with the levels built into the link, so students' phones get the same levels without a server. **The QR code changes whenever you save new levels.** Show students the new code; old codes keep the old levels.
- Saved levels are stored in the admin's browser (local storage). The main page on the same computer uses them; other devices get them through the QR code or student link.

## Files
- `index.html`, `player.js` – the main page
- `admin.html`, `admin.js` – the admin page
- `common.js` – shared code (defaults, random draw, link encoding, saving)
- `styles.css` – styling

## Put it online with GitHub Pages
1. Push these files to a GitHub repository.
2. On GitHub, open the repository → **Settings** → **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and click **Save**.
4. After a minute the site is live at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`. The admin page is at `.../REPOSITORY-NAME/admin.html`.

Any static host works the same way. The files must be served from a real web address: if you just double-click `index.html`, the QR code will point to a file on your computer, which phones can't open.

## Important notes
- There is no login. Anyone who opens `admin.html` can change the levels **in their own browser** and make their own QR code, but that can't change yours.
- The levels are visible in the student link. A student who edits the link can change their own odds, and anyone can press again for a new pick. This is fine for classroom activities but it is not a tamper-proof lottery.
- This is independent probability, not an exact quota: with 65% green and 35% red, every press has those odds, but 100 presses are not guaranteed to give exactly 65 green and 35 red.
