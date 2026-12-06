# Firebase setup and activation

The portal now contains Firebase Web SDK integration for email/password account creation, sign-in/sign-out, and Firestore campaign/settings save slots. This is implemented in the client, but it remains inactive until a real Firebase project is configured.

## 1. Create the Firebase project
1. Create a Firebase project in the Firebase Console.
2. Register a Web App and copy its web configuration.
3. Enable **Authentication → Sign-in method → Email/Password**.
4. Create a **Cloud Firestore** database.
5. In Firestore Rules, deploy the repository's `firestore.rules` file.

## 2. Configure environment variables
Set these values in the hosting environment (Railway service variables when deployed):
- `FIREBASE_API_KEY`
- `FIREBASE_AUTH_DOMAIN`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_APP_ID`

These are Firebase Web App configuration values, not service-account private keys. Never place a service-account JSON or Admin SDK private key in the browser or public repository.

## 3. Deploy Firestore rules and Firebase Hosting
Install Firebase CLI and authenticate with an account that has access to the Firebase project:

```bash
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only hosting,firestore:rules
```

The Firebase Hosting target is the `public/` directory. The Node/Express service is separately deployable on Railway.

## 4. Verify
- Open the hosted portal and create a test player account.
- Confirm sign-in and sign-out.
- Save a JSON payload to the Campaign slot and load it again.
- In Firestore, confirm the document is under `users/{authenticatedUid}/saves/campaign`.
- Test that a signed-out user cannot read/write saves and one user cannot read another user's save.
- Do not claim cloud saves are live until these checks pass.

## Save data contract
Document path: `users/{uid}/saves/{slot}`, where slot is `campaign` or `settings`.

Fields:
- `payload`: JSON map owned by the game client
- `updatedAt`: Firestore server timestamp
- `schemaVersion`: integer, currently 1

The client-side save editor is a smoke-test utility. The Unreal Engine client still needs an authenticated Firebase integration (or a trusted backend API) and a versioned serialization adapter before its actual campaign state is synchronized.
