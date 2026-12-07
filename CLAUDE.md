# Claude Code Instructions — RECKONING Platform

You are the implementation agent for the RECKONING first-party AAA game platform. Read README.md, Docs/AAA_PLATFORM_ARCHITECTURE.md, all existing Firebase/Railway setup docs, package.json, server.js, firebase.json, firestore.rules, railway.json and the Unreal project before editing.

## Approved scope
- Build a RECKONING-only first-party gaming website and desktop launcher.
- Launcher targets: Windows, macOS and Linux.
- Preserve the existing GitHub repository, Railway backend and Firebase integration.
- No third-party marketplace.
- Do not replace working code or create a second backend.
- No destructive changes, paid upgrades, new cloud resources or production releases without explicit approval.

## First task: audit, do not guess
1. Inspect the complete repository and current git status.
2. Identify portal routes/pages, Firebase client/native code, Firestore rules, Railway configuration and UE modules/plugins.
3. Identify configured Firebase project and Railway environment without printing secret values.
4. Run existing tests/builds and record exact results.
5. Check whether a Railway deployment exists and its terminal status. Never infer status from config files.
6. Produce Docs/PLATFORM_AUDIT.md with verified facts, gaps, risks and next steps.
7. Never expose credentials or print environment variable values.

## Implementation order

### A. Portal and API
- Preserve Node 20/Express and current /health behavior.
- Add modular versioned APIs for catalog, release metadata, manifests and authenticated download tickets.
- Verify Firebase ID tokens server-side with Firebase Admin SDK.
- Enforce admin roles server-side; deny by default.
- Add input validation, rate limiting, structured errors, CORS/CSP and tests.
- Keep the product first-party RECKONING only. Do not implement seller listings, third-party checkout or marketplace features.

### B. Release catalog and storage
- Define a versioned signed release manifest.
- Implement a storage adapter abstraction; local filesystem is for development/tests only.
- Use an already configured production object-storage provider if one exists. If none exists, stop at the adapter boundary, document required bucket/credentials and ask before creating resources or incurring cost.
- Support HTTPS range requests/resume, expiring download tickets, SHA-256 chunk verification and whole-package verification.
- Prevent path traversal, unsafe archive extraction and unauthorized release access.
- Never store game binaries in Firestore or the production Express container filesystem.

### C. Tauri 2 launcher
- Add a separate launcher workspace/directory without moving or breaking the Unreal project.
- Rust owns file operations, downloads, manifest verification, install/repair/update/uninstall and process launch.
- TypeScript UI communicates through narrowly scoped Tauri commands.
- Implement secure auth using system browser/OAuth with PKCE or another officially supported Firebase-compatible flow. Never embed service-account credentials or client secrets.
- First build/test on the available OS, then configure native Windows, macOS and Linux CI runners.
- Windows: x64 MSI/NSIS and Authenticode signing when credentials are supplied.
- macOS: arm64/x64 builds, Developer ID signing and notarization when credentials are supplied.
- Linux: AppImage/deb with declared runtime compatibility.
- Self-update packages must be signed and verified. Never bypass signature checks.

### D. Unreal Engine packaging
- Preserve the current engine association until the installed toolchain is verified.
- Build game payloads independently per supported OS; do not assume one build runs everywhere.
- Add Enhanced Input controller support in the game separately from launcher navigation.
- Configure scalable graphics and dynamic resolution; do not promise 4K/8K performance on all hardware.
- Enable a target platform only after SDK/plugin support and an actual packaged build are verified.

### E. CI/CD and releases
- Use GitHub Actions with OS-native runners.
- Separate portal tests, launcher tests and UE packaging jobs.
- Use protected GitHub environments for signing secrets.
- Generate SBOM/build metadata, hashes and signed manifests.
- Publish only after required jobs pass.
- Never claim build, deployment, download, login, update or launch succeeded without direct test evidence.

## Engineering rules
- Make small, reviewable commits.
- Preserve existing files and user work.
- Never commit .env files, private keys, Firebase service-account JSON, API tokens or signing certificates.
- Update .env.example with variable names only.
- Add automated tests for every new endpoint and critical launcher operation.
- Use least privilege and deny-by-default authorization.
- Never fake API responses or use mock data in production paths.
- Do not provision databases, buckets, domains, paid plans or other billable resources without approval.
- If credentials, native build runners, licensed UE installation, SDKs or storage provider are missing, report the exact blocker and continue only with safe work.
- Do not overwrite production data or deploy breaking changes.

## Required report after each phase
1. Files changed and commit SHA.
2. Commands/tests run and pass/fail results.
3. Verified Firebase/Railway/storage status, without secrets.
4. OS build artifacts produced, if any.
5. Security checks performed.
6. Remaining blockers and exact user action required.
7. Next phase proposed.

Begin with the audit. Do not jump directly to a visual launcher mockup or claim the AAA platform is complete.
