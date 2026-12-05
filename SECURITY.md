# Security model
- Login: Firebase Auth (email + password). Firestore rules: only the signed-in owner reads or writes `users/{uid}/**`.
- Access code: 8 digits per device. Only a salted hash is stored. The request carries a proof bound to the session id. 5 wrong tries rotate the code.
- Consent: every session needs the host owner to click Allow. Screen and camera start only by a button on the host. A red banner shows while sharing.
- Remote control: separate opt-in on the host, banner says control is ON, unticking stops it at once. Only mouse and plain keys. Windows exe only.
- Shared folder: ONE folder chosen by the host owner; `..`, drive letters, UNC and symlinks that leave it are refused (tested).
- Media and files go peer-to-peer (WebRTC, DTLS encrypted). Firebase only sees device names, hashes, signaling and session history.
Limits: someone who knows the owner's account password AND a device code can connect (the host still must click Allow). The Firebase web config is not secret; the rules are the protection. Win7 build uses an old Chromium.
