# RECKONING — Game Project

Original open-world vehicular-combat/action-adventure project. The repository contains the game design specification, an initial Unreal Engine 5.4 C++ project scaffold, and a Node.js web portal scaffold.

## Project areas
- `01_GAME_VISION/`, `02_WORLD/`, `03_SYSTEMS/`, `04_CAMPAIGN/`: core GDD and gameplay specifications.
- `Source/RECKONING/`, `Config/`, `RECKONING.uproject`: minimal Unreal Engine 5.4 project scaffold.
- `public/`, `server.js`, `package.json`: RECKONING web portal with a health endpoint and browser Gamepad API detection.
- `firebase.json`, `.env.example`: Firebase Hosting and runtime configuration scaffold.
- `Docs/WEB_FIREBASE_RAILWAY_UE5_INTEGRATION.md`: platform setup and current verification status.

## Campaign rule
Thirty main missions across six chapters. Complete the chapter's story missions and defeat every required rival driver before its district boss becomes available. Defeat the boss to earn the district's unique Boss Key and unlock the next district gate. The Void is the endgame district after The Core.

## Run the web portal locally
Requires Node.js 20+.

```bash
npm install
npm start
```

Open `http://localhost:3000`; health check: `http://localhost:3000/health`.

## Unreal Engine
Open `RECKONING.uproject` in Unreal Engine 5.4. The current C++ project is a minimal scaffold only. Gameplay classes, world assets, animations, mission implementation, controller action mappings, and platform builds remain to be developed and tested.

## Platform status and limitations
- Firebase project/authentication/database are not connected. Supply the Firebase Web App environment values and configure Auth, database rules, App Check and server-side authorization before enabling accounts/cloud saves.
- Railway deployment has not been created because the connected Railway workspace reports its trial has expired and requires a plan selection.
- Xbox-compatible controller detection on the website uses the browser Gamepad API. Native game controls still require Enhanced Input mappings and hardware testing.
- 3840x2160 is a starting render target; 7680x4320 is optional and hardware-dependent. AMD GPU/FSR support requires compatible hardware, drivers and a validated plugin path. GDDR6 is a hardware memory type, not a software graphics mode.
- This is not a finished or verified playable game. No Unreal build has been compiled, no Firebase project has been connected, and no cloud deployment has succeeded.
- All art, characters, vehicles, music and branding must be original or properly licensed.
