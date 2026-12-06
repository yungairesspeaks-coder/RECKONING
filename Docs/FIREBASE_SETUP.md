# Firebase setup and activation

RECKONING includes Firebase Authentication and Firestore integrations for both the web portal and native Unreal Engine client. The native client uses Firebase HTTPS REST endpoints through Unreal's HTTP module.

## 1. Create and configure Firebase
1. Create a Firebase project and register a Web App.
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Create a Cloud Firestore database.
4. Deploy the repository's `firestore.rules` rules.
5. Copy the Web App API key and Project ID.

## 2. Web portal configuration
Set these hosting environment variables:
- `FIREBASE_API_KEY`
- `FIREBASE_AUTH_DOMAIN`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_APP_ID`

## 3. Native Unreal Engine configuration
Set these values in `Config/DefaultGame.ini` for local development, or inject equivalent config values in your packaged build pipeline:

```ini
[Reckoning.Firebase]
ApiKey=YOUR_FIREBASE_WEB_API_KEY
ProjectId=YOUR_FIREBASE_PROJECT_ID
```

The Unreal module depends on `HTTP`, `Json`, and `JsonUtilities`. Access the subsystem from the Game Instance:

```cpp
UReckoningFirebaseSubsystem* Firebase = GetGameInstance()->GetSubsystem<UReckoningFirebaseSubsystem>();
Firebase->SignIn(Email, Password, Callback);
Firebase->SaveJsonSlot(TEXT("campaign"), CampaignJson, Callback);
Firebase->LoadJsonSlot(TEXT("campaign"), Callback);
```

It provides email/password account creation, sign-in/sign-out, and authenticated Firestore save/load for the `campaign` and `settings` slots. The save payload is a JSON object. Callbacks return a success flag and a message (or loaded JSON string). The Firebase Web API key is public client configuration, not a service-account secret. Never package a service-account JSON or Admin SDK private key in the game.

## 4. Shared save format
Documents are stored at `users/{uid}/saves/{slot}`. The web portal writes both `payload` (structured Firestore map) and `payloadJson` (serialized JSON string), plus `updatedAt` and `schemaVersion`. The native client writes `payloadJson`, `updatedAt`, and `schemaVersion`. Firestore rules restrict access to the authenticated owner.

## 5. Deploy and verify
Install Firebase CLI, authenticate, select the project, and deploy rules/hosting:

```bash
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only hosting,firestore:rules
```

Test account creation, sign-in, sign-out, native sign-in, and save/load from both clients. Confirm users cannot read or write another user's saves. Firebase is not live until a real project is configured and end-to-end tests pass.

## Security note
The Web API key and Project ID are public Firebase client configuration. Do not commit service-account credentials, Admin SDK private keys, or other privileged secrets.
