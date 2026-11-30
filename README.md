# Class Color Randomizer

A live classroom color game. Students scan one QR code and keep the page open; their phone shows a random color. The admin moves everyone through levels, and at each level green gets less likely. When the level changes, every phone picks a new color within about a second.

## How it works
- **Student page (`index.html`).** Shows the student's color full screen, with the level number and the chances. When the admin changes the level, the phone picks a new color automatically. Reloading the page keeps the same color, so students can't re-roll.
- **Admin page (`admin.html`).**
  - **Live now:** *Next level* / *Previous level*, number buttons to jump to any level, *New color for everyone* (same level, everyone picks again), and *Restart at Level 1*.
  - **Student QR code:** one code that never changes.
  - **Levels:** edit each level's colors and percentages, add or remove levels (up to 10, with up to 10 colors each), then *Save levels*. Each level's percentages always add up to 100%: changing one color scales the others to fill the rest. Saved changes reach students the next time you change the level or press *New color for everyone*.
- **Default levels** (green / red): 90/10, 80/20, 70/30, 60/40, 50/50, 40/60, 30/70, 20/80, 10/90, 5/95.
- **No login screen.** The admin page signs in to Firebase anonymously. The first browser to press **Start the classroom on this browser** becomes the classroom's admin, and the database rules stop every other browser, including a student who opens `admin.html`, from changing anything.

## Setup (about 10 minutes, free)

### 1. Create a Firebase project
1. Open https://console.firebase.google.com/ and create a project (Google Analytics is not needed).
2. On the project home page, click the **Web** icon (`</>`) to add a web app. Any nickname works; you don't need Firebase Hosting.
3. Firebase shows a `firebaseConfig` block. Copy its values into `firebase-config.js`, replacing every `PASTE_...` placeholder.
4. **Build → Firestore Database → Create database.** Pick a location near you and start in **production mode**.
5. In Firestore, open the **Rules** tab, replace everything with the contents of `firestore.rules`, and click **Publish**.
6. **Build → Authentication → Get started → Sign-in method → Anonymous → Enable → Save.**

### 2. Put the site online with GitHub Pages
1. Push these files (including your edited `firebase-config.js`) to your GitHub repository.
2. On GitHub, open the repository → **Settings** → **Pages** → **Deploy from a branch** → `main` and `/ (root)` → **Save**.
3. After a minute the site is live at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`, and the admin page is at `.../admin.html`.

The values in `firebase-config.js` are not secret (every visitor's browser needs them), so it's fine for them to be in a public repository. The database rules are what protect your classroom.

### 3. Start the classroom
1. Open `admin.html` on the computer you'll use in class and press **Start the classroom on this browser**.
2. Show students the QR code. Use **Next level ▶** to move everyone up.

## Important notes
- **Use the same browser for the admin page.** Admin access belongs to that browser. If you clear its data, or want to switch computers, delete the `classroom/current` document in the Firebase console (Firestore Database → Data), then start the classroom again from the new browser.
- Students need an internet connection and should keep the page open. A phone that was closed catches up to the current level when the page is opened again.
- The random pick runs on each student's phone. A determined student could fake their color with browser tools, so this is fine for classroom activities but not a tamper-proof lottery.
- This is independent probability, not an exact quota: at 70/30, every phone has those odds, but a class of 30 won't always get exactly 21 green and 9 red.
- Firebase's free plan easily covers a classroom (it allows 50,000 reads a day; each phone reads once per level change).
