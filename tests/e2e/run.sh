#!/bin/sh
# needs: npm i puppeteer-core firebase-tools@13 (Java 11+), Chrome at /usr/bin/google-chrome
cd "$(dirname "$0")" && npx firebase emulators:exec --only auth,firestore --project demo-rl "node e2e.js"
