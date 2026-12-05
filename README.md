# Rezzig Link

[العربية](README.ar.md) | English

File sharing, screen sharing, camera, chat and opt-in remote control between your own computers and phone. Arabic (RTL) interface. Free: Firebase Spark plan, no card. MIT licence, Rezzig Informatique.

![Dashboard](docs/rezzig-link-dashboard.png)
![Live session](docs/rezzig-link-session.png)
![Light theme](docs/rezzig-link-light-theme.png)
![Phone layout](docs/rezzig-link-mobile-session.png)

## How it works
- Firebase Auth (email + password) signs in the owner. Firestore holds only the device list, signaling and session history.
- Files, screen, camera and microphone go directly between the two devices (WebRTC, encrypted). Nothing is stored on Firebase. Firebase Storage now needs the paid Blaze plan, so it is not used.
- Each device has an 8-digit access code. The caller enters it, the device owner must click Allow, and a red banner stays on while screen, camera or control is active.

## Features
Device dashboard with online status, rename and delete; access codes (auto-rotated after 5 wrong tries); chat; clipboard text; file transfer with progress, drag-and-drop and paste; browse and download from one shared folder on the other PC (exe); screen/window sharing with a picker (exe); camera and microphone; opt-in remote mouse and keyboard (Windows exe); session history; auto-start with Windows (exe); light and dark theme; touch UI for phones and tablets; optional own TURN server.

## Setup
1. Create a free Firebase project. Enable Authentication (Email/Password) and Firestore. Paste `firestore.rules` into Firestore Rules.
2. Add a Web app in Project settings and copy the `firebaseConfig`.
3. Open the app (Windows exe, `rezzig-link.html` in Chrome, or the Android app), paste the config, create the owner account, then press "Activate this device" on each computer. Use the same account everywhere.
4. On another device, press Connect on the device card and type its access code. The device owner approves.

Details in Arabic: `SETUP-AR.md`. Build: `node build.js` makes `dist/rezzig-link.html` and `dist-web/` (PWA / Firebase Hosting). Tests: `npm test`; end-to-end: `npm run e2e` (needs Java 11+, Chrome, `puppeteer-core`, `firebase-tools@13`).

## Downloads
GitHub Actions builds two Windows exes per release: win7 (Electron 22.3.27, needs Windows 7 SP1) and win10-11 (latest Electron), plus an Android APK (debug-signed, install with "unknown sources"; see `android/README.md`).

## Security
See `SECURITY.md`: owner-only Firestore rules, salted-hash codes, host consent, separate opt-in for control, one shared folder with path-escape protection, encrypted peer-to-peer media.

## Honest limits
- Remote control works only when the host is the Windows exe (PowerShell + SendKeys). No Ctrl/Alt shortcuts, no elevated windows, no lock screen.
- A phone cannot share its screen (Android WebView limit) and cannot be a remote-control or shared-folder host.
- No Drive-link button, no wake of a powered-off PC (not possible over the internet; use auto-start), no native APK beyond the WebView wrapper.
- STUN is free by default. Strict networks may need your own TURN server (usually not free).
- Received files are held in memory (over about 1 GB may fail). No resume of interrupted transfers; incomplete files are detected.
- Tested: unit tests and an end-to-end test (two browsers, Firebase emulators, real WebRTC) covering wrong code, consent, chat, file integrity, camera, banner, opt-in control, shared folder, clipboard, drag-and-drop, touch and history. Not tested: a real online Firebase project, real PCs and networks, the Windows-only parts (input injection, folder picker, auto-start, screen picker), the exes, the APK build, Windows 7.
- The win7 build uses an old Chromium (108) with no security updates.
