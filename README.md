# RECKONING — Game Project

Original open-world vehicular-combat/action-adventure project. The repository contains the GDD, a minimal Unreal Engine 5.4 C++ project scaffold, a responsive Node.js portal, Firebase Authentication/Firestore client integration, Firestore security rules, and Railway deployment configuration.

## Run the portal locally
Requires Node.js 20+.

```bash
npm install
npm start
```

Open `http://localhost:3000`; health check: `http://localhost:3000/health`.

## Firebase accounts and cloud saves
The website now implements Firebase email/password sign-up, sign-in/sign-out, and Firestore campaign/settings save slots. To activate it, create a Firebase project, enable Email/Password Authentication, create Firestore, set the four Firebase Web App environment variables, and deploy `firestore.rules`. See [Docs/FIREBASE_SETUP.md](Docs/FIREBASE_SETUP.md).

Firebase is not yet connected to a real project; no credentials are in this repository. Cloud saves are not live until Firebase is configured and end-to-end security tests pass.

## Railway
The repo includes `railway.json`, a Node 20 Dockerfile, and `/health`. A deployment attempt failed because the connected Railway trial has expired and requires plan selection. No production service or public domain has been created. See [Docs/RAILWAY_DEPLOYMENT.md](Docs/RAILWAY_DEPLOYMENT.md).

## Unreal Engine 5
Open `RECKONING.uproject` in Unreal Engine 5.4. This is only a minimal C++ project scaffold. A native Firebase REST subsystem is now included for email/password account creation, sign-in, sign-out, and Firestore campaign/settings JSON save/load. The actual open world, vehicles, combat, AI, missions, interiors, driver roster, UI, controller action mappings and art assets are still to be built and tested. The Firebase C++ integration has not yet been compiled in Unreal Editor or tested against a live Firebase project.

## Campaign foundation
Thirty main missions across six chapters. Complete the chapter's story missions and defeat every required rival driver before its district boss becomes available. Defeat the boss to earn the district's unique Boss Key and unlock the next district gate. The Void is the endgame district after The Core.

## Graphics and hardware
3840×2160 is a starting render target; 7680×4320 is an optional hardware-dependent aspiration, not a performance guarantee. AMD GPU/FSR support requires compatible hardware, drivers and validated plugin integration. GDDR6 is a physical VRAM technology, not a software graphics mode. Browser Gamepad API detection does not yet equal native Unreal gameplay controller support.

## Current verification
- Portal/Firebase code and deployment files committed.
- Firebase project not configured; Authentication and Firestore not verified.
- Railway service not created; account plan blocks deployment.
- UE5 project scaffold not compiled; no playable game build exists.
- All art, characters, vehicles, music and branding must be original or properly licensed.
