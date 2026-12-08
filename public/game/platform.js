// Device/platform layer: cloud mode, Android touch controls, fullscreen/orientation,
// Xbox-style controller menu navigation and haptics.
const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);

export const isTouch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
export const cloudFromUrl = params.has("cloud");
export const launchedAsApp = params.has("app") || matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches;

export const touch = { throttle: 0, steer: 0, fire: false, boost: false, handbrake: false, missile: false, pause: false, camera: false, active: false };

export function firstPad() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  return pads.find(p => p.mapping === "standard") || pads[0] || null;
}
export const isXbox = id => /xbox|xinput|045e/i.test(id || "");

export function rumble(strong, weak = strong, ms = 120) {
  const p = firstPad();
  const act = p?.vibrationActuator;
  if (!act?.playEffect) return;
  act.playEffect("dual-rumble", { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {});
}

export async function enterFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
    await screen.orientation?.lock?.("landscape");
  } catch { /* fullscreen/orientation lock not allowed here */ }
}
export function toggleFullscreen() { return document.fullscreenElement ? document.exitFullscreen() : enterFullscreen(); }

export function initTouch() {
  const root = $("#touch");
  if (!root) return;
  const stick = $("#stick"), knob = stick.querySelector("i");
  let id = null, cx = 0, cy = 0;
  const R = () => stick.clientWidth / 2;
  const move = e => {
    const dx = e.clientX - cx, dy = e.clientY - cy, r = R(), d = Math.min(Math.hypot(dx, dy), r), a = Math.atan2(dy, dx);
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    knob.style.transform = `translate(${x}px, ${y}px)`;
    const nx = x / r, ny = y / r;
    touch.steer = Math.abs(nx) > 0.12 ? nx : 0;
    touch.throttle = Math.abs(ny) > 0.18 ? -ny : 0;
  };
  stick.addEventListener("pointerdown", e => {
    id = e.pointerId; try { stick.setPointerCapture(id); } catch { /* synthetic pointer */ }
    const b = stick.getBoundingClientRect(); cx = b.left + b.width / 2; cy = b.top + b.height / 2;
    touch.active = true; move(e);
  });
  stick.addEventListener("pointermove", e => { if (e.pointerId === id) move(e); });
  const end = e => { if (e.pointerId !== id) return; id = null; touch.steer = touch.throttle = 0; knob.style.transform = ""; };
  stick.addEventListener("pointerup", end); stick.addEventListener("pointercancel", end);
  for (const btn of root.querySelectorAll("[data-k]")) {
    const k = btn.dataset.k, edge = k === "missile" || k === "pause" || k === "camera";
    btn.addEventListener("pointerdown", e => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } btn.classList.add("on"); touch.active = true; touch[k] = true; if (navigator.vibrate) navigator.vibrate(8); });
    const up = () => { btn.classList.remove("on"); if (!edge) touch[k] = false; };
    btn.addEventListener("pointerup", up); btn.addEventListener("pointercancel", up);
  }
  root.addEventListener("contextmenu", e => e.preventDefault());
}
export function consumeTouchEdges() {
  const out = { missile: touch.missile, pause: touch.pause, camera: touch.camera };
  touch.missile = touch.pause = touch.camera = false;
  return out;
}

// Controller-driven menu navigation over whichever overlay is visible.
let navCd = 0;
export function menuNav(nav, dt) {
  const overlay = [...document.querySelectorAll(".overlay")].find(o => !o.hidden);
  if (!overlay) return;
  const items = [...overlay.querySelectorAll("button:not(:disabled), select, input, a[href]")].filter(el => el.offsetParent !== null);
  if (!items.length) return;
  navCd = Math.max(0, navCd - dt);
  const dir = (edge, held) => edge || (held && navCd === 0);
  const vert = dir(nav.down, nav.downHeld) ? 1 : dir(nav.up, nav.upHeld) ? -1 : 0;
  const horiz = dir(nav.right, nav.rightHeld) ? 1 : dir(nav.left, nav.leftHeld) ? -1 : 0;
  if (vert || horiz) navCd = nav.up || nav.down || nav.left || nav.right ? 0.35 : 0.14;
  const el = document.activeElement, i = items.indexOf(el);
  const focus = j => items[(j + items.length) % items.length].focus();
  if (vert) return focus(i < 0 ? 0 : i + vert);
  if (horiz) {
    if (i < 0) return focus(0);
    if (el.tagName === "SELECT") { el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + horiz)); el.dispatchEvent(new Event("change")); }
    else if (el.type === "range") { el.value = Number(el.value) + horiz * Number(el.step || 0.05); el.dispatchEvent(new Event("input")); }
    else focus(i + horiz);
    return;
  }
  if (nav.a) { if (i < 0) focus(0); else el.click(); }
}
