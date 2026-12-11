// Sound: original chiptune BGM and effects, synthesized with the Web Audio API (no audio files).
// Browsers only start audio after a tap or key press, so the context is resumed on the first one.

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = n => { const m = /^([A-G])(#|b)?(-?\d)$/.exec(n); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
const hz = m => 440 * 2 ** ((m - 69) / 12);
// "E5 . G5 - ..." -> one token per 16th step: midi number, '-' (hold) or '.' (rest)
const seq = s => s.trim().split(/\s+/).map(t => (t === '-' || t === '.') ? t : midi(t));
// bass/accompaniment bar from a root and a pattern: R root, O octave up, F fifth, M minor third, J major third
function bar(root, pat) {
  const r = midi(root), add = { R: 0, O: 12, F: 7, M: 3, J: 4 };
  return [...pat].map(ch => ch in add ? r + add[ch] : ch);
}
const bars = (roots, pat) => roots.flatMap(r => bar(r, pat));
const rep = (a, n) => Array.from({ length: n }, () => a).flat();

// ---------- songs (all original) ----------
const SONGS = {
  over: { bpm: 150, ch: [
    { v: 'lead', notes: seq(`
      E5 . G5 . C6 - B5 . G5 . E5 . D5 - E5 .   C5 . E5 . A5 - G5 . E5 . C5 . D5 - - .
      F5 . A5 . C6 - A5 . G5 . F5 . E5 - D5 .   D5 . E5 . G5 - - . B4 . D5 . G5 - - .
      E5 . G5 . C6 - B5 . G5 . E5 . D5 - E5 .   C5 . E5 . A5 - G5 . E5 . C5 . D5 - - .
      F5 . A5 . C6 - A5 . G5 . F5 . E5 - D5 .   D5 . E5 . G5 - - . B4 . D5 . G5 - - .
      A5 - G5 - F5 . E5 . F5 - A5 . C6 - - .   B5 - A5 - G5 . F5 . G5 - B5 . D6 - - .
      G5 . E5 . G5 . B5 . A5 . G5 . E5 . C5 .   D5 . . D5 E5 . G5 . C6 - - - . . . .`) },
    { v: 'bass', notes: [...bars(['C3', 'A2', 'F2', 'G2', 'C3', 'A2', 'F2', 'G2', 'F2', 'G2', 'A2'], 'R.O.R.O.R.O.R.O.'), ...bar('G2', 'R.O.R.O.')  , ...bar('C3', 'R.O.R...')] },
    { v: 'drum', notes: [...'k.h.s.h.k.h.s.hh'.repeat(11), ...'k.h.s.h.k.s.s.ss'] },
  ] },
  under: { bpm: 118, ch: [
    { v: 'soft', notes: seq(`
      A4 . . . E5 . . . D5 . C5 . B4 . . .   G4 . . . D5 . . . C5 . B4 . A4 . . .
      F4 . A4 . C5 . F5 . E5 . . . C5 . . .   E5 . . . D5 . C5 . B4 . G#4 . B4 . . .
      A4 . C5 . E5 . A5 . G5 . E5 . D5 . . .   G4 . B4 . D5 . G5 . F5 . D5 . C5 . . .
      F4 . . . A4 . C5 . D5 . C5 . A4 . . .   E4 . G#4 . B4 . E5 . - - - - . . . .`) },
    { v: 'bass', notes: bars(['A2', 'G2', 'F2', 'E2', 'A2', 'G2', 'F2', 'E2'], 'R..RM.F.R..RO.F.') },
    { v: 'drum', notes: [...'k...h...k.k.h...'.repeat(8)] },
  ] },
  sky: { bpm: 138, ch: [
    { v: 'lead', notes: seq(`
      A5 - - . C6 . A5 . G5 - F5 . G5 - - .   F5 - - . A5 . F5 . E5 - D5 . E5 - - .
      D5 - F5 . Bb5 - A5 . G5 - F5 . D5 - - .   E5 - G5 . C6 - - . Bb5 . A5 . G5 - - .
      A5 - - . C6 . A5 . G5 - F5 . G5 - - .   F5 - - . A5 . F5 . E5 - D5 . E5 - - .
      D5 - F5 . Bb5 - A5 . G5 - E5 . C5 - - .   F5 - - - - - - - . . . . . . . .`) },
    { v: 'arp', notes: rep([...bar('F4', 'RJFORJFORJFORJFO'), ...bar('D4', 'RMFORMFORMFORMFO'), ...bar('Bb3', 'RJFORJFORJFORJFO'), ...bar('C4', 'RJFORJFORJFORJFO')], 2) },
    { v: 'bass', notes: rep(bars(['F2', 'D2', 'Bb1', 'C2'], 'R---F---O---F---'), 2) },
    { v: 'drum', notes: [...'k...h.h.s...h.h.'.repeat(8)] },
  ] },
  fort: { bpm: 160, ch: [
    { v: 'lead', notes: seq(`
      D5 . . D5 F5 . E5 . D5 . . . A4 . . .   D5 . . D5 F5 . G5 . A5 . . . G5 . F5 .
      Bb5 . A5 . G5 . F5 . G5 . F5 . E5 . D5 .   C#5 . . . E5 . . . A5 - - - G5 - E5 -`) },
    { v: 'bass', notes: bars(['D2', 'D2', 'Bb1', 'A1'], 'RRORRRORRRORRFOF') },
    { v: 'drum', notes: [...'k.hkskh.k.hksk.s'.repeat(3), ...'k.hksks.ksksssss'] },
  ] },
  boss: { bpm: 176, ch: [
    { v: 'lead', notes: seq(`
      D5 . F5 . D5 . G#5 . A5 - - . G5 . F5 .   E5 . G5 . E5 . Bb5 . A5 - - . - . . .
      D5 . F5 . D5 . G#5 . A5 - - . C6 . Bb5 .   A5 . G5 . F5 . E5 . D5 - - - C#5 - - -`) },
    { v: 'bass', notes: bars(['D2', 'A1', 'D2', 'A1'], 'RRRRORRRRRRRFFOO') },
    { v: 'drum', notes: [...'kkhskkhskkhsksss'.repeat(4)] },
  ] },
  star: { bpm: 184, ch: [
    { v: 'lead', notes: seq('C5 E5 G5 C6 G5 E5 C5 E5 D5 F5 A5 D6 A5 F5 D5 F5  E5 G5 B5 E6 B5 G5 E5 G5 F5 A5 C6 F6 G5 B5 D6 G6') },
    { v: 'bass', notes: bars(['C3', 'D3', 'E3', 'F3'], 'R.O.R.O.') },
    { v: 'drum', notes: [...'k.hsk.hsk.hsk.hs'.repeat(2)] },
  ] },
  title: { bpm: 112, ch: [
    { v: 'soft', notes: seq(`
      G5 - E5 - C5 - E5 - G5 - A5 - G5 - - -   F5 - D5 - B4 - D5 - F5 - G5 - E5 - - -
      E5 - C5 - A4 - C5 - E5 - F5 - E5 - D5 -   D5 - E5 - F5 - A5 - G5 - - - - - - -`) },
    { v: 'arp', notes: [...bar('C4', 'RJFORJFORJFORJFO'), ...bar('G3', 'RJFORJFORJFORJFO'), ...bar('A3', 'RMFORMFORMFORMFO'), ...bar('G3', 'RJFORJFORJFORJFO')] },
    { v: 'bass', notes: bars(['C2', 'G1', 'A1', 'G1'], 'R-------F-------') },
  ] },
  // one-shot jingles
  clear: { bpm: 200, once: true, ch: [
    { v: 'lead', notes: seq('C5 E5 G5 C6 - - G5 - A5 - B5 - C6 - - - - - - - . . . .') },
    { v: 'bass', notes: seq('C3 . G3 . C4 - - - F3 - G3 - C3 - - - - - - - . . . .') },
  ] },
  death: { bpm: 150, once: true, ch: [
    { v: 'lead', notes: seq('E5 - D#5 - D5 - C#5 - C5 - - - . . . . A4 - - - - - - -') },
    { v: 'bass', notes: seq('A2 - - - G#2 - - - G2 - - - . . . . A1 - - - - - - -') },
  ] },
  gameover: { bpm: 96, once: true, ch: [
    { v: 'soft', notes: seq('A4 - - E4 - - C4 - - - B3 - A3 - - - - - - -') },
    { v: 'bass', notes: seq('A2 - - - - - F2 - - - E2 - A1 - - - - - - -') },
  ] },
  ending: { bpm: 132, once: true, ch: [
    { v: 'lead', notes: seq('C5 E5 G5 . E5 G5 C6 - - - D6 - E6 - - -  F6 - E6 - D6 - C6 - D6 - - - C6 - - - - - - -') },
    { v: 'arp', notes: [...bar('C4', 'RJFORJFORJFORJFO'), ...bar('F3', 'RJFORJFORJFORJFO'), ...bar('C4', 'RJFO----')] },
    { v: 'bass', notes: [...bars(['C2', 'F2'], 'R---O---R---O---'), ...bar('C2', 'R-------')] },
    { v: 'drum', notes: [...'k.h.s.h.k.h.s.hhk.h.s.h.k.s.ssssk.......'] },
  ] },
};

// ---------- engine ----------
let ac = null, master, musicBus, sfxBus, noise, pulse25, pulse12;
let muted = false; try { muted = localStorage.getItem('aicrew-mute') === '1'; } catch {}
const VOICE = {           // waveform and level per part
  lead: { w: 'p25', v: 0.085 }, soft: { w: 'tri', v: 0.16 }, arp: { w: 'p12', v: 0.035 }, bass: { w: 'tri', v: 0.2 },
};

function init() {
  if (ac) return;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC();
  if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch {}   // iPhone: play even with the silent switch on
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.9;
  musicBus = ac.createGain(); musicBus.gain.value = 0.55;
  sfxBus = ac.createGain(); sfxBus.gain.value = 0.8;
  musicBus.connect(master); sfxBus.connect(master); master.connect(comp); comp.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const pw = duty => { const n = 32, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty); return ac.createPeriodicWave(re, im); };
  pulse25 = pw(0.25); pulse12 = pw(0.125);
  setInterval(tick, 25);
  for (const [name, url] of Object.entries(RECORDED)) {
    fetch(url).then(r => r.arrayBuffer()).then(b => new Promise((ok, ng) => ac.decodeAudioData(b, ok, ng)))
      .then(buf => { BUF[name] = buf; if (curName === name) startRecorded(name); }).catch(() => {});
  }
}
const SILENT = new URLSearchParams(location.search).has('silent');   // test mode: audio is never started
const unlock = () => { if (SILENT) return; init(); if (ac && ac.state !== 'running') ac.resume(); };
for (const ev of ['keydown', 'touchstart', 'touchend', 'pointerdown']) addEventListener(ev, unlock, { capture: true });

function osc(w, f, t) {
  const o = ac.createOscillator();
  if (w === 'p25') o.setPeriodicWave(pulse25); else if (w === 'p12') o.setPeriodicWave(pulse12);
  else o.type = w === 'tri' ? 'triangle' : w;
  o.frequency.setValueAtTime(f, t); return o;
}
function env(g, t, dur, vol, atk = 0.004, rel = 0.04) {
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + atk);
  g.gain.setTargetAtTime(vol * 0.7, t + atk, dur * 0.4);
  g.gain.setTargetAtTime(0, t + dur, rel / 3);
}
function tone(bus, w, f, t, dur, vol, slideTo) {
  const o = osc(w, f, t), g = ac.createGain();
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  env(g, t, dur, vol); o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.2);
}
function hiss(bus, t, dur, vol, type = 'highpass', freq = 6000, freqTo) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = type; f.frequency.setValueAtTime(freq, t);
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
function drum(ch, t) {
  if (ch === 'k') { tone(musicBus, 'sine', 160, t, 0.12, 0.5, 40); }
  else if (ch === 's') { hiss(musicBus, t, 0.13, 0.22, 'bandpass', 1800); tone(musicBus, 'tri', 190, t, 0.06, 0.12, 120); }
  else if (ch === 'h') hiss(musicBus, t, 0.035, 0.07, 'highpass', 7500);
}

// sequencer
let cur = null, curName = null, step = 0, nextT = 0;
function compile(song) {
  const len = Math.max(...song.ch.map(c => c.notes.length));
  const evs = song.ch.map(c => {
    const out = [];
    c.notes.forEach((n, i) => {
      if (c.v === 'drum') { if (n !== '.') out.push({ i, n }); return; }
      if (typeof n === 'number') { let l = 1; while (c.notes[i + l] === '-') l++; out.push({ i, f: hz(n), l }); }
    });
    return { v: c.v, evs: out };
  });
  return { ...song, len, evs };
}
const COMPILED = Object.fromEntries(Object.entries(SONGS).map(([k, s]) => [k, compile(s)]));

function tick() {
  if (!ac || !cur || ac.state !== 'running') return;
  const sd = 60 / cur.bpm / 4;
  if (nextT < ac.currentTime - 0.1) nextT = ac.currentTime + 0.02;   // after a stall, resume instead of catching up
  while (nextT < ac.currentTime + 0.12) {
    if (step >= cur.len) { if (cur.once) { cur = null; return; } step = 0; }
    for (const c of cur.evs) for (const e of c.evs) if (e.i === step) {
      if (c.v === 'drum') drum(e.n, nextT);
      else { const vc = VOICE[c.v]; tone(musicBus, vc.w, e.f, nextT, e.l * sd * 0.92, vc.v); }
    }
    step++; nextT += sd;
  }
}

// recorded tracks: replace a synthesized song when the file has loaded (otherwise the synth version plays)
const RECORDED = { star: 'assets/audio/star_aicrew.mp3' };   // star: the "AI Crew" chorus hook, 10.3 s
const BUF = {};
let rec = null;                                              // { src, gain } of the recorded track playing
function stopRecorded() {
  if (!rec) return;
  const t = ac.currentTime; rec.gain.gain.cancelScheduledValues(t); rec.gain.gain.setValueAtTime(rec.gain.gain.value, t);
  rec.gain.gain.linearRampToValueAtTime(0, t + 0.25); rec.src.stop(t + 0.3); rec = null;
}
function startRecorded(name) {
  stopRecorded(); cur = null;
  const src = ac.createBufferSource(), gain = ac.createGain();
  src.buffer = BUF[name]; gain.gain.value = 0.85;   // musicBus already scales music to 0.55
  src.connect(gain); gain.connect(musicBus); src.start(ac.currentTime + 0.01);
  rec = { src, gain };
}

export function music(name) {
  if (!ac || name === curName) return;   // before the first tap nothing plays; the game asks again every frame
  curName = name;
  musicBus.gain.cancelScheduledValues(ac.currentTime); musicBus.gain.setValueAtTime(0.55, ac.currentTime);
  if (name && BUF[name]) { startRecorded(name); return; }
  stopRecorded();
  cur = name ? COMPILED[name] : null; step = 0; nextT = ac.currentTime + 0.05;
}
export function jingle(name) { curName = name; if (!ac) return; stopRecorded(); cur = COMPILED[name]; step = 0; nextT = ac.currentTime + 0.03; }
export function duck(on) { if (ac) musicBus.gain.setTargetAtTime(on ? 0.12 : 0.55, ac.currentTime, 0.05); }
export function isMuted() { return muted; }
export function setMuted(m) {
  muted = m; try { localStorage.setItem('aicrew-mute', m ? '1' : '0'); } catch {}
  if (ac) master.gain.setTargetAtTime(m ? 0 : 0.9, ac.currentTime, 0.02);
}

// ---------- effects ----------
const FX = {
  jump:   t => tone(sfxBus, 'p25', 300, t, 0.16, 0.12, 820),
  jump2:  t => { tone(sfxBus, 'p25', 520, t, 0.14, 0.11, 1250); tone(sfxBus, 'p12', 1040, t + 0.03, 0.1, 0.05, 2000); },
  jumpBig:t => tone(sfxBus, 'p25', 200, t, 0.2, 0.12, 560),
  coin:   t => { tone(sfxBus, 'p25', 1047, t, 0.05, 0.1); tone(sfxBus, 'p25', 1568, t + 0.05, 0.28, 0.1); },
  stomp:  t => { tone(sfxBus, 'p25', 520, t, 0.1, 0.14, 120); hiss(sfxBus, t, 0.06, 0.15, 'lowpass', 2000); },
  kick:   t => { tone(sfxBus, 'p12', 900, t, 0.05, 0.12, 300); hiss(sfxBus, t, 0.05, 0.12, 'highpass', 3000); },
  bump:   t => tone(sfxBus, 'tri', 170, t, 0.09, 0.3, 90),
  brick:  t => { hiss(sfxBus, t, 0.32, 0.3, 'lowpass', 3500, 300); tone(sfxBus, 'tri', 120, t, 0.12, 0.25, 50); },
  appear: t => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(sfxBus, 'tri', f, t + i * 0.045, 0.08, 0.18)),
  power:  t => [392, 523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => tone(sfxBus, 'p25', f, t + i * 0.055, 0.08, 0.09)),
  shrink: t => [1047, 784, 659, 523, 392, 330].forEach((f, i) => tone(sfxBus, 'p25', f, t + i * 0.07, 0.09, 0.09)),
  wave:   t => { tone(sfxBus, 'sawtooth', 1400, t, 0.22, 0.06, 260); hiss(sfxBus, t, 0.25, 0.14, 'bandpass', 4000, 600); },
  zap:    t => { tone(sfxBus, 'square', 700, t, 0.1, 0.07, 140); hiss(sfxBus, t, 0.12, 0.14, 'lowpass', 3000); },
  star:   t => [1047, 1319, 1568, 2093, 1568, 2093, 2637].forEach((f, i) => tone(sfxBus, 'p12', f, t + i * 0.04, 0.07, 0.07)),
  oneup:  t => [659, 784, 1319, 1047, 1175, 1568].forEach((f, i) => tone(sfxBus, 'p25', f, t + i * 0.08, 0.08, 0.08)),
  bossHit:t => { tone(sfxBus, 'square', 140, t, 0.22, 0.12, 60); hiss(sfxBus, t, 0.2, 0.22, 'lowpass', 1500); },
  boom:   t => { hiss(sfxBus, t, 1.4, 0.5, 'lowpass', 2500, 80); tone(sfxBus, 'sine', 90, t, 1.0, 0.5, 30); },
  shot:   t => tone(sfxBus, 'sawtooth', 220, t, 0.18, 0.05, 110),
  pause:  t => { tone(sfxBus, 'p25', 988, t, 0.05, 0.08); tone(sfxBus, 'p25', 740, t + 0.08, 0.08, 0.08); },
  warn:   t => [880, 0, 880, 0, 880].forEach((f, i) => f && tone(sfxBus, 'p25', f, t + i * 0.08, 0.07, 0.08)),
  gate:   t => { [392, 494, 587, 784].forEach((f, i) => tone(sfxBus, 'tri', f, t + i * 0.09, 0.2, 0.2)); hiss(sfxBus, t, 0.6, 0.1, 'bandpass', 2500, 8000); },
  select: t => tone(sfxBus, 'p25', 660, t, 0.06, 0.09, 990),
};
export function sfx(name) { if (ac && ac.state === 'running' && FX[name]) FX[name](ac.currentTime + 0.005); }
window.__snd = { state: () => ac && ac.state, song: () => curName, playing: () => !!cur || !!rec, recorded: () => !!rec, loaded: () => Object.keys(BUF) };   // for testing
// stop all sound while the page is in the background (another tab, another app, screen off)
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.hidden) ac.suspend(); else if (!SILENT) ac.resume();
});
addEventListener('pagehide', () => { if (ac) ac.suspend(); });
