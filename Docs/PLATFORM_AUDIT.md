# Platform audit — playable web game, cloud mode and Android APK

Scope of this change: a playable browser build of RECKONING Chapter 1 (Neon Ruins) served by the existing portal, with an Android APK wrapper. The Unreal scaffold, Firebase integration, Railway config and existing portal routes are unchanged.

## Verified facts
| Area | Status | Evidence |
| --- | --- | --- |
| Unreal Engine | Not installed on the build VM; the UE5 project is a scaffold with no gameplay | No `UnrealEditor`/`RunUAT` on the machine; `Source/RECKONING` has subsystems only |
| Portal | Node 20+/Express, `/health`, `/firebase-config.js`, static `public/` | `server.js`; `GET /play` and `/health` return 200 locally |
| Firebase | No project configured in this environment | No Firebase env vars present (values not printed) |
| Railway | Not verified this session; no Railway credentials available | Prior status in `Docs/RAILWAY_DEPLOYMENT.md` (trial expired, no service) |
| Storage provider | None configured | No bucket/credentials in repo or environment |
| Tests | Repository has no test suite (`package.json` has no `test` script) | `npm test` not defined |

## What was added
- `public/play.html`, `public/game/*` — custom WebGL2 engine and game (no third-party engine). The engine can render at 4K internally and output 8K (7680×4320, 33.2 MP) with a sharpening pass, and it clamps to the GPU's limits.
- Cloud mode (`/play?cloud`): a 16:9 output that fits the screen, renders internally at half resolution, prefers controller input and is built to run inside a cloud-browser or streaming client. No streaming server or cloud GPU was provisioned.
- Android: touch controls, landscape fullscreen and an installable web manifest (`public/manifest.webmanifest`, `public/icons/`).
- Xbox One / standard controllers: Gamepad API mapping, connected/disconnected indicator, `dual-rumble` haptics and menu navigation.
- `android-app/`: Capacitor 6 wrapper that packages `public/` into an APK (`com.reckoning.premium`, landscape, immersive fullscreen).
- `.github/workflows/android-apk.yml`: builds the debug APK on CI and uploads it as an artifact. It also builds a signed release APK if `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` secrets exist.
- `.dockerignore`: keeps `android-app/` and `node_modules/` out of the Railway/Docker image.

## Memory wording
DDR2/DDR6/GDDR6 are physical memory types. The game shows a "32 GB DDR6" *target label*, plus the value the browser reports (`navigator.deviceMemory`, capped at 8 GB by browsers). Software cannot create or detect the memory type.

## Gaps and risks
- Not tested on a physical Android device or with a physical Xbox One controller. Tested with an emulated touch viewport and an emulated standard gamepad in Chrome.
- 8K output depends on the GPU (`MAX_TEXTURE_SIZE` ≥ 7680). Weaker devices fall back to a lower resolution automatically.
- The APK is debug-signed unless release signing secrets are provided. Distribution through Google Play needs a Play Console account and an upload key.
- Cloud mode does not provide remote rendering. True cloud streaming needs a GPU host plus a streaming stack, which costs money and needs approval.

## Next steps
1. Provide an Android release keystore as GitHub secrets so CI can produce a signed release APK.
2. Restore Railway access so the web build can be deployed.
3. Decide whether to host cloud streaming, and on which provider.
