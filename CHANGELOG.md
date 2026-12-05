# Changelog
## 1.3.0
- Drag-and-drop and paste (Ctrl+V) of files into a session; tested.
## 1.2.1
- Transfer progress with % and speed, incomplete-file detection, 10 s grace for brief disconnects, host session ends after 30 min of inactivity.
## 1.2.0
- Optional own TURN/STUN servers in settings (for strict networks), screen/window picker in the exe (multi-monitor). Unit + e2e tests added.
## 1.1.0
- Touch/phone UI (responsive, 44px targets), touch remote control (tap, two-finger tap, two-finger scroll), on-screen keyboard, Android APK workflow (Capacitor). Tested in e2e with touch emulation and a 390px phone layout.
## 1.0.0
- Fixed a build bug present in all earlier single-file builds (the template's own script tags were escaped, so the page did nothing). Found by the new end-to-end test.
- Fixed double negotiation when adding camera/screen (m-line order error).
- End-to-end test: two browsers, Firebase Auth+Firestore emulators, real WebRTC: wrong code rejected, code accepted, data channel, chat, 300 KB file sha256 identical, camera video, red banner, opt-in control (events mapped to host screen, stops when unticked), shared folder listing and download, clipboard, history.
- Auto-rotate access code after 5 wrong attempts; host deletes finished session data; device rename/delete and last-seen.
## 0.3 chat, clipboard, remote control, shared folder, history, PWA. 0.2 new UI. 0.1 first version.
