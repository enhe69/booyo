# Class Color Randomizer

A mobile-friendly QR color assignment site. Each visit to `?student=1` independently draws one color using the teacher's published percentages. No wheel, no fixed quota, and no student account.

## What it does
- Teacher email/password sign-in.
- Add, rename, recolor, and remove as many color choices as needed.
- Publish probabilities that total 100%.
- A single student QR/link that remains unchanged when probabilities change.
- Each student page load makes a fresh independent random draw using `Math.random()` in the browser.

## Publish with Firebase Hosting

### 1. Create a Firebase project
1. Open https://console.firebase.google.com/ and create a project.
2. Add a **Web app** to the project.
3. Copy the Firebase web configuration into `firebase-config.js`, replacing every `PASTE_...` placeholder.
4. In **Build → Firestore Database**, create a database (production mode is fine).
5. In **Build → Authentication → Sign-in method**, enable **Email/Password**.
6. In Authentication → Users, add the teacher's email and a strong password. Create the user.
7. Copy the teacher user's **UID** from the Users list.
8. Replace `REPLACE_WITH_TEACHER_AUTH_UID` in `firestore.rules` with that exact UID.

### 2. Install Firebase CLI and deploy
Install Node.js (LTS) from https://nodejs.org/ if it is not already installed. In Terminal, change directory to this folder and run:

```bash
npm install -g firebase-tools
firebase login
firebase use --add
```

Select the Firebase project you created. Then deploy hosting and database rules:

```bash
firebase deploy --only hosting,firestore:rules
```

Firebase will print your public website URL, usually `https://YOUR-PROJECT-ID.web.app`.

### 3. Use it in class
- Open the public website URL without a query string to access the teacher sign-in.
- Sign in with the teacher account, set the color names, hex colors, and percentages, and publish.
- The QR code points to `https://YOUR-PROJECT-ID.web.app/?student=1`.
- Students scan the same QR code. Each time the student page loads, it independently selects one color. Refreshing/reopening the student link creates a new draw.

## Important security and behavior notes
- The Firestore document is readable publicly because student phones need to read the current probabilities. It contains only color names, hex codes, percentages, and an update timestamp; do not store student names or other private information there.
- Only the teacher account UID configured in `firestore.rules` can publish changes. Do not share the teacher password.
- If you add another teacher, update the Firestore rules to authorize that teacher UID too, then redeploy rules.
- This is independent probability, not an exact quota: with 65% green and 35% red, every scan has those odds, but a class of 100 is not guaranteed to receive exactly 65 green and 35 red.
- The random draw runs on the student's device. It is suitable for classroom activities and is not a tamper-proof lottery or audited random selection system.
- There is no one-scan-per-device restriction. Reloading or scanning again generates a fresh independent result.
