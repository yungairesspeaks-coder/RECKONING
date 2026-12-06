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
const configured = Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
const fbStatus = document.querySelector("#firebaseStatus");
if (configured) {
  fbStatus.textContent = "Firebase project configuration detected. Authentication and database rules still need to be deployed and verified.";
} else {
  fbStatus.textContent = "Firebase project not connected. Add the Firebase web app environment values to enable player services.";
}
