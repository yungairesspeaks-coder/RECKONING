# Deployment status and operator checklist

## Railway service configuration
- Repository: `yungairesspeaks-coder/RECKONING`
- Branch: `main`
- Build: Nixpacks or the included Node 20 Dockerfile
- Start command: `npm start`
- Health check: `/health`
- Runtime: Node.js 20+

Railway deployment was attempted through the connected workspace. The Railway API rejected project creation because the workspace trial has expired and requires the account owner to select a plan. No RECKONING service was created and no live deployment exists yet.

After Railway billing/access is restored:
1. Create a Railway project named `RECKONING-Game`.
2. Deploy this GitHub repository from `main`.
3. Set the four Firebase web config variables described in `FIREBASE_SETUP.md`.
4. Confirm the generated public domain returns HTTP 200 on `/` and `/health`.
5. Confirm logs show the server listening on Railway's injected `PORT`.

Do not add Firebase Admin private keys as public variables. If privileged backend operations are later added, store credentials only as private service variables and verify authorization server-side.
