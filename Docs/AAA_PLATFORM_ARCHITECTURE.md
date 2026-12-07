# RECKONING AAA Platform Architecture

## Product decisions
- First-party RECKONING game platform only; no third-party marketplace.
- Desktop launcher targets Windows 10/11 x64, macOS and Linux.
- Preserve the existing GitHub repository, Railway portal/API and Firebase integration.
- The launcher is a separate desktop app. The Unreal Engine game is a separately built and distributed payload.
- Current repository baseline: Node/Express portal, Firebase client/save scaffolding, Railway configuration and a minimal Unreal Engine 5.4 C++ scaffold. It is not yet a complete playable game or cross-platform launcher.

## Logical architecture
Players use the web portal or desktop launcher. Both use the existing portal/API and Firebase identity. The portal API provides a first-party release catalog, signed manifests and short-lived download authorization. The launcher downloads packages over HTTPS, verifies signatures and hashes, installs/updates/repairs/uninstalls the game and launches the native executable.

Build pipeline: GitHub Actions with OS-native runners -> compile/package per OS -> tests -> signed artifacts and manifests -> configured artifact storage -> publish release metadata through the portal API.

## Service boundaries

### Website and API
Keep the existing Express service and current /health endpoint. Add versioned routes:
- GET /api/v1/catalog
- GET /api/v1/games/:gameId/releases/latest?platform=...
- GET /api/v1/games/:gameId/releases/:version/manifest
- POST /api/v1/releases (admin only)
- POST /api/v1/download-tickets (authenticated)
- GET /api/v1/launcher/config

Verify Firebase ID tokens server-side. Enforce admin roles/claims server-side and deny by default. Never trust client-supplied user IDs or roles.

### Firebase
- Firebase Authentication remains the identity provider.
- Firestore stores user-owned profile/save metadata keyed by authenticated UID.
- Preserve and review existing Firestore rules; add least-privilege rules only.
- Firebase Web API key is a public project identifier, not an authorization secret.
- Keep service-account credentials in Railway secrets only.
- Native launcher authentication must use an approved OAuth/OIDC flow with PKCE or another officially supported Firebase-compatible flow. Never embed service-account credentials or client secrets in the launcher.
- Do not store game binaries in Firestore.

### Railway
- Keep the existing Railway project/service and Node 20 runtime.
- Use Railway environment variables for Firebase Admin credentials, storage configuration and release-signing integration.
- Add PostgreSQL/Redis only if an audit proves they are required and no suitable existing data service exists. Do not create duplicate services.
- Verify deployment terminal status before claiming success.

### Game artifact storage
Use a storage-provider interface so storage can be configured without rewriting the API or launcher. Local files are development/test only. Production requires private object storage or equivalent artifact hosting with TLS, range requests, resumable downloads and controlled access. Prefer an already configured provider. If none exists, document the exact missing bucket/credentials and ask before provisioning or changing billing. Do not serve large production builds from the Express container filesystem.

## Release manifest and integrity
Manifest fields: schemaVersion, gameId, version, channel, platform, architecture, minimumLauncherVersion, engineBuildId, releaseNotes, package size, chunk size, ordered chunk list, SHA-256 per chunk, total package SHA-256, executable relative path, publishedAt and signature metadata/key ID.

Sign canonical manifest bytes with a protected private key. Keep private signing keys out of the repository, website, launcher config and client. Embed/pin only the public verification key in launcher builds. Reject invalid signatures, hash mismatches, path traversal, unsafe archive paths and unauthorized downgrades.

## Desktop launcher
Use Tauri 2 with Rust core and TypeScript UI. Privileged file/process operations belong in Rust commands, not browser JavaScript.

Features:
- account sign-in/out and session refresh
- RECKONING game library
- platform compatibility and system requirements
- install location and disk-space checks
- resumable bounded-concurrency HTTPS downloads with Range support
- pause/resume/cancel/progress/retry
- per-chunk and whole-package SHA-256 verification
- safe staging directory and atomic install/rollback
- update comparison and full-package fallback if patching fails
- verify/repair, uninstall and launch
- redacted diagnostic logs
- signed launcher self-updates
- accessible UI, keyboard navigation and safe external-link handling
- strict Tauri capability allowlist

Packaging:
- Windows: x64 MSI or NSIS; Authenticode signing and timestamping for public releases.
- macOS: arm64 and x64 builds; Developer ID signing, hardened runtime and notarization.
- Linux: AppImage and/or deb with tested runtime compatibility.
Use OS-native CI runners. Do not claim all platforms are released until each has built, installed, updated and launched successfully.

## Unreal Engine
- Preserve UE 5.4 project association until an engine upgrade is deliberately planned and validated.
- Build game payloads independently for each supported OS.
- Verify UE version, plugins, target support, SDKs, licensing and available build hardware.
- Implement gamepad support in UE Enhanced Input; launcher navigation is separate.
- Configure scalability tiers and dynamic resolution. 4K/8K are hardware-dependent output targets, not performance guarantees.
- GDDR6 is a physical VRAM technology, not a software graphics mode.
- Do not mark an OS supported until an actual packaged build passes smoke tests.

## Security and operations
TLS, strict CORS, CSP, request limits, rate limiting, input validation, admin-only publishing, audit logs, immutable releases, secret redaction, dependency scanning, SBOM/build metadata, backups and restore tests, health checks, structured logs, alerts and rollback. Do not collect unnecessary hardware data.

## Delivery phases and acceptance gates
1. Audit code, Firebase rules/config, Railway environment/deployments and UE project. Record tests; make no destructive changes.
2. Add versioned catalog/manifest APIs, Firebase token verification and admin authorization. Test valid/invalid tokens and role denial.
3. Add development filesystem and production object-storage adapters. Test range requests, private access and download tickets.
4. Build launcher MVP for the currently available OS: auth, catalog, install, verify, launch and uninstall using a test package.
5. Build and test Windows release, signing when credentials exist.
6. Build and test macOS release, signing/notarization when credentials exist.
7. Build and test Linux release.
8. Build/package actual UE targets using licensed build runners and smoke-test each platform.
9. Security review, load/recovery tests, signed production release and verified public download.

## Definition of done
A phase is complete only with committed code, passing CI, deployment/build evidence, reproducible test steps and documented blockers. A mockup, launcher shell, unconfigured Firebase project, queued Railway deployment or unbuilt UE project is not completion.
