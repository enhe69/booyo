# Class Color Randomizer

A mobile-friendly QR color assignment site. Each student scan independently draws one color using the teacher's percentages. No wheel, no fixed quota, no accounts and no server.

## What it does
- Add, rename, recolor, and remove as many color choices as needed.
- Set probabilities, then click **Update QR code**. The percentages always add up to 100%: changing one color scales the others to fill the rest (keeping their proportions), new colors start at 0%, and a removed color's share goes to the others.
- **Quick pick:** the **Pick a random color** button on the teacher page draws one color instantly using the current percentages — no QR code needed.
- The colors and percentages are built into the student link and QR code, so no database is needed.
- Each student page load makes a fresh independent random draw using `Math.random()` in the browser.
- The teacher's last settings are remembered in that browser (local storage).

## Files
- `index.html` – the page (teacher settings and the student view)
- `app.js` – all the logic
- `styles.css` – styling

## Put it online with GitHub Pages
1. Push these files to a GitHub repository.
2. On GitHub, open the repository → **Settings** → **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and click **Save**.
4. After a minute the site is live at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

Any static host works the same way (Netlify, Cloudflare Pages, a school web server). The files must be served from a real web address: if you just double-click `index.html`, the QR code will point to a file on your computer, which phones can't open.

## Use it in class
- Open the site's main address to reach the teacher settings.
- Set the color names, colors, and percentages, and click **Update QR code**.
- Students scan the QR code. Each time the student page loads, it independently selects one color. Refreshing or reopening the link creates a new draw.
- **When you change the percentages, the QR code changes.** Show students the new code; old codes keep the old percentages.

## Important notes
- There is no login. Anyone who opens the main address can make their own QR code, but that can't change yours; your QR code always carries the percentages you set.
- The percentages are visible in the student link. A student who edits the link can change their own odds, and anyone can reload for a new draw anyway. This is fine for classroom activities but it is not a tamper-proof lottery.
- This is independent probability, not an exact quota: with 65% green and 35% red, every scan has those odds, but a class of 100 is not guaranteed to receive exactly 65 green and 35 red.
- There is no one-scan-per-device restriction.
