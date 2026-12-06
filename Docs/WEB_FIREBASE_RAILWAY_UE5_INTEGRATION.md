# RECKONING platform integration status

## Web portal
- Node.js + Express static portal is served from the repository root.
- `GET /health` returns JSON for hosting health checks.
- Browser Gamepad API detects Xbox-compatible controllers; this is portal-side detection only, not yet mapped to Unreal gameplay actions.
- Firebase Hosting configuration is present in `firebase.json`.
- The web server exposes `/firebase-config.js` from environment variables. No Firebase credentials are committed.

## Firebase required setup
Create a Firebase project and Web App, then provide:
- `FIREBASE_API_KEY`
- `FIREBASE_AUTH_DOMAIN`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_APP_ID`

Before enabling player accounts or cloud saves, implement Firebase Authentication, Firestore/Realtime Database schema, restrictive Security Rules, App Check, and server-side authorization. Do not store privileged service-account credentials in browser code.

## Railway deployment
- Root Node service command: `npm start`.
- Health check path: `/health`.
- Required runtime: Node 20+.
- Railway deployment has not been created: the connected Railway workspace currently reports that its trial has expired and requires a plan selection.

## Unreal Engine 5 client
- This repository now contains a minimal UE 5.4 C++ project/module scaffold and renderer/user-settings defaults.
- The game world, assets, vehicle combat, on-foot systems, missions, AI, menus, controller action mappings, save system and gameplay are not yet implemented.
- Open `RECKONING.uproject` in Unreal Engine 5.4 or upgrade the project in the editor before building.
- Add Enhanced Input Mapping Contexts and Input Actions for Xbox controller layouts, then test on actual hardware.
- 3840x2160 is a starting target. 7680x4320 output is an optional hardware-dependent target, not a performance guarantee.
- AMD GPU support should be validated against actual GPUs and drivers. GDDR6 is a physical VRAM technology, not a project setting. Optional AMD FSR integration requires a compatible, licensed UE plugin and per-platform validation.

## Current truth
This is a portal and engine scaffold, not a finished or playable full game. No UE build has been compiled, no Firebase project has been connected, and no Railway deployment has succeeded.
