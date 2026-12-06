import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const status = document.querySelector("#controllerStatus");
const connect = document.querySelector("#connectController");
function updateGamepad() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  if (pads.length) {
    const pad = pads[0];
    status.textContent = `Controller detected: ${pad.id}. ${pad.buttons.length} buttons and ${pad.axes.length} axes available.`;
    connect.textContent = "CONTROLLER CONNECTED";
  } else {
    status.textContent = "No controller detected. Connect an Xbox-compatible controller, then press any button.";
    connect.textContent = "CONNECT CONTROLLER";
  }
}
connect?.addEventListener("click", () => {
  if (!("getGamepads" in navigator)) {
    status.textContent = "This browser does not expose the Gamepad API.";
    return;
  }
  updateGamepad();
});
window.addEventListener("gamepadconnected", updateGamepad);
window.addEventListener("gamepaddisconnected", updateGamepad);
window.addEventListener("focus", updateGamepad);
updateGamepad();

const cfg = window.RECKONING_FIREBASE_CONFIG || {};
const fbStatus = document.querySelector("#firebaseStatus");
const authPanel = document.querySelector("#authPanel");
const savePanel = document.querySelector("#savePanel");
const saveStatus = document.querySelector("#saveStatus");
const emailInput = document.querySelector("#playerEmail");
const passwordInput = document.querySelector("#playerPassword");
let auth;
let db;
let currentUser = null;

function showError(error) {
  const messages = {
    "auth/invalid-email": "Enter a valid email address.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/email-already-in-use": "An account already exists for this email.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/too-many-requests": "Too many attempts. Wait and try again."
  };
  fbStatus.textContent = messages[error.code] || `Authentication error: ${error.message}`;
}

if (!cfg.apiKey || !cfg.projectId || !cfg.appId || !cfg.authDomain) {
  fbStatus.textContent = "Firebase not connected. Add FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID and FIREBASE_APP_ID to the hosting environment.";
  document.querySelector("#signIn").disabled = true;
  document.querySelector("#signUp").disabled = true;
} else {
  try {
    const firebaseApp = initializeApp(cfg);
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);
    fbStatus.textContent = "Firebase configured. Sign in or create a player account.";
    document.querySelector("#signIn").addEventListener("click", async () => {
      try {
        await signInWithEmailAndPassword(auth, emailInput.value.trim(), passwordInput.value);
      } catch (error) { showError(error); }
    });
    document.querySelector("#signUp").addEventListener("click", async () => {
      try {
        await createUserWithEmailAndPassword(auth, emailInput.value.trim(), passwordInput.value);
      } catch (error) { showError(error); }
    });
    document.querySelector("#signOut").addEventListener("click", () => signOut(auth));
    document.querySelector("#saveGame").addEventListener("click", async () => {
      if (!currentUser) return;
      try {
        const payload = JSON.parse(document.querySelector("#savePayload").value);
        const slot = document.querySelector("#saveSlot").value;
        await setDoc(doc(db, "users", currentUser.uid, "saves", slot), {
          payload, updatedAt: serverTimestamp(), schemaVersion: 1
        });
        saveStatus.textContent = "Cloud save stored successfully.";
      } catch (error) {
        saveStatus.textContent = error instanceof SyntaxError ? "Save data must be valid JSON." : `Save failed: ${error.message}`;
      }
    });
    document.querySelector("#loadGame").addEventListener("click", async () => {
      if (!currentUser) return;
      try {
        const slot = document.querySelector("#saveSlot").value;
        const snapshot = await getDoc(doc(db, "users", currentUser.uid, "saves", slot));
        if (!snapshot.exists()) {
          saveStatus.textContent = "No cloud save exists in this slot yet.";
          return;
        }
        document.querySelector("#savePayload").value = JSON.stringify(snapshot.data().payload, null, 2);
        saveStatus.textContent = "Cloud save loaded.";
      } catch (error) { saveStatus.textContent = `Load failed: ${error.message}`; }
    });
    onAuthStateChanged(auth, user => {
      currentUser = user;
      authPanel.hidden = Boolean(user);
      savePanel.hidden = !user;
      document.querySelector("#signOut").hidden = !user;
      document.querySelector("#playerIdentity").textContent = user ? `Signed in as ${user.email || user.uid}` : "";
      if (user) fbStatus.textContent = "Player account connected. Your cloud save is private to your account.";
      else fbStatus.textContent = "Signed out. Sign in to access private cloud saves.";
    });
  } catch (error) {
    fbStatus.textContent = `Firebase initialization failed: ${error.message}`;
    document.querySelector("#signIn").disabled = true;
    document.querySelector("#signUp").disabled = true;
  }
}
