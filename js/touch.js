// On-screen controls for phones and tablets. They send the same key codes the keyboard does,
// so game.js needs no separate touch path. Shown only on touch screens.
const TOUCH = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
window.TOUCH = TOUCH;

if (TOUCH) {
  const root = document.documentElement;
  root.classList.add('touch');
  const pad = document.getElementById('pad');
  const send = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: '', bubbles: true }));

  // every key can be held by several sources (d-pad, buttons); send keydown/keyup only on the edges
  const count = new Map();
  const hold = c => { const n = (count.get(c) || 0) + 1; count.set(c, n); if (n === 1) send('keydown', c); };
  const drop = c => { const n = (count.get(c) || 1) - 1; count.set(c, Math.max(0, n)); if (n <= 0) send('keyup', c); };
  const buzz = () => navigator.vibrate && navigator.vibrate(6);

  // ---- d-pad: one disc; the thumb's offset from its centre picks the direction ----
  // A finger that starts on the disc keeps steering it even after sliding off the edge.
  const dpad = document.getElementById('dpad');
  let dFinger = null, dKeys = new Set();
  const dpadSet = (x, y) => {
    const r = dpad.getBoundingClientRect(), rad = r.width / 2;
    const dx = (x - (r.left + rad)) / rad, dy = (y - (r.top + rad)) / rad;
    const want = new Set();
    if (dx < -0.2) want.add('ArrowLeft'); else if (dx > 0.2) want.add('ArrowRight');
    if (dy > 0.42 && dy > Math.abs(dx) * 0.55) want.add('ArrowDown');
    for (const c of dKeys) if (!want.has(c)) drop(c);
    for (const c of want) if (!dKeys.has(c)) { hold(c); buzz(); }
    dKeys = want;
    for (const arm of dpad.querySelectorAll('[data-arm]')) arm.classList.toggle('on', want.has(arm.dataset.arm));
    const k = Math.min(1, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
    dpad.style.setProperty('--kx', `${Math.cos(a) * k * 28}%`);
    dpad.style.setProperty('--ky', `${Math.sin(a) * k * 28}%`);
  };
  const dpadEnd = () => {
    for (const c of dKeys) drop(c);
    dKeys = new Set(); dFinger = null;
    for (const arm of dpad.querySelectorAll('[data-arm]')) arm.classList.remove('on');
    dpad.style.setProperty('--kx', '0%'); dpad.style.setProperty('--ky', '0%');
  };

  // ---- buttons: each finger holds at most one; sliding moves it to the button underneath ----
  const held = new Map();                       // touch id -> button
  const press = btn => { hold(btn.dataset.code); btn.classList.add('on'); buzz(); };
  const release = btn => { drop(btn.dataset.code); if (!count.get(btn.dataset.code)) btn.classList.remove('on'); };
  const btnAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest('.b[data-code]'); };

  const onTouch = e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (e.type === 'touchstart' && dFinger === null && dpad.contains(t.target)) dFinger = t.identifier;
      if (t.identifier === dFinger) { dpadSet(t.clientX, t.clientY); continue; }
      const now = btnAt(t.clientX, t.clientY), was = held.get(t.identifier);
      if (now === was) continue;
      if (was) release(was);
      if (now) { press(now); held.set(t.identifier, now); } else held.delete(t.identifier);
    }
  };
  const onEnd = e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === dFinger) { dpadEnd(); continue; }
      const was = held.get(t.identifier); if (was) release(was); held.delete(t.identifier);
    }
  };
  pad.addEventListener('touchstart', onTouch, { passive: false });
  pad.addEventListener('touchmove', onTouch, { passive: false });
  pad.addEventListener('touchend', onEnd, { passive: false });
  pad.addEventListener('touchcancel', onEnd, { passive: false });

  // stop pinch / double-tap zoom and the long-press menu anywhere on the page
  for (const ev of ['gesturestart', 'dblclick', 'contextmenu']) addEventListener(ev, e => e.preventDefault());
  addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  // ---- full screen ----
  // Android Chrome / iPad: the Fullscreen API, entered on the first tap and with the corner button.
  // iPhone Safari has no such API: launched from the home screen it opens without browser bars,
  // so there the corner button explains how to add it.
  const standalone = navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  const fsBtn = document.getElementById('fs'), tip = document.getElementById('tip');
  const canFs = !!(root.requestFullscreen || root.webkitRequestFullscreen);
  const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const goFs = () => {
    if (isFs()) return;
    const p = (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
    Promise.resolve(p).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  };
  if (!standalone) {
    fsBtn.hidden = false;
    if (canFs) {
      fsBtn.addEventListener('touchend', e => { e.preventDefault(); e.stopPropagation(); isFs() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : goFs(); });
      // first tap anywhere also enters full screen (browsers only allow it inside a tap)
      addEventListener('touchend', goFs, { once: true, capture: true });
    } else {
      fsBtn.addEventListener('touchend', e => { e.preventDefault(); e.stopPropagation(); tip.hidden = !tip.hidden; });
      tip.addEventListener('touchend', e => { e.preventDefault(); tip.hidden = true; });
    }
  }
}
