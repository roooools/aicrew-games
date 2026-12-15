// AI Crew Games • four worlds
import { paint, names, specs } from './roster.js?v=2.0.0';
import { emblem } from './rewards.js';
import { machine, spectator, tube, oldBot } from './actors.js';
import { loadRig, drawRig } from './rig.js';
import { gaitPose, idlePose, airPose, SKID, CROUCH, clamp, STRIDE_WALK, STRIDE_RUN } from './anim.js';
import { LEVELS, THEMES, TILE, ROWS, heartRate } from './levels.js?v=2.0.0';
import { meters, hudWidth, bossMeter, telegraph, speedTrail, impulse, drawImpulse, checkpoint } from './feedback.js?v=2.1.0';
import * as SND from './audio.js';

const VW = 1920, VH = 1080, STEP = 1 / 60;
const PH = {
  walkMax: 540, runMax: 900, walkAcc: 1900, runAcc: 2300, release: 2600,
  stop: 5200, turn: 6000,   // tighter than SMB: stops in ~0.1-0.2s instead of ~0.5s
  runHold: 10 / 60, maxFall: 1530, hurtTime: 2.8, coyote: 0.1, buffer: 0.1,
  grav: 2700, itemSpeed: 360, enemySpeed: 180, shellSpeed: 1000,
  waveSpeed: 1500, waveMax: 2, starTime: 10,
};
function jumpParams(speed) {
  if (speed < 360) return { v0: 1440, hold: 2700, fall: 9450 };
  if (speed < 562.5) return { v0: 1440, hold: 2532, fall: 8100 };
  return { v0: 1800, hold: 3375, fall: 12150 };
}
const SIZE = { small: { w: 64, h: 132, draw: 148 }, big: { w: 64, h: 184, draw: 200 } };
const COMBO = [100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000];

const cv = document.getElementById('c'), ctx = cv.getContext('2d');
cv.focus();
const rig = await loadRig('rig.json');

// optional one-picture poses (front-facing miss / goal); placeholders are used until they exist
const POSE_IMG = {};
await Promise.all(['miss_big', 'miss_small', 'goal_big', 'goal_small'].map(n => new Promise(res => {
  const im = new Image(); im.onload = () => { POSE_IMG[n] = im; res(); }; im.onerror = res; im.src = `assets/poses/${n}.png`;
})));

// generated art (falls back to the placeholder drawing when a file is missing)
const IMG = {};
{
  const list = [];
  for (const n of ['forge','orbit','scouts','lagoon','crew', 'walker', 'walker_flat', 'shell_walk', 'shell', 'winged', 'boss', 'block', 'used', 'hard', 'coin', 'grow', 'core', 'star', 'flag', 'lift']) list.push([n, `assets/sprites/${n}.png`]);
  for (const t of ['over', 'under', 'sky', 'fort']) {
    list.push([`bg_${t}`, `assets/bg/${t}.webp`], [`bgmid_${t}`, `assets/bg/${t}_mid.webp`]);
    for (const k of ['top', 'fill', 'brick', 'plat']) list.push([`${t}_${k}`, `assets/tiles/${t}_${k}.png`]);
  }
  await Promise.all(list.map(([n, src]) => new Promise(res => { const im = new Image(); im.onload = () => { IMG[n] = im; res(); }; im.onerror = res; im.src = src; })));
}
// draw a sprite with its bottom centre at (x, by), height h; flip mirrors it (art faces left)
function spr(name, x, by, h, flip = false) {
  const im = IMG[name]; if (!im) return false;
  const w = im.width * h / im.height;
  ctx.save(); ctx.translate(x, by); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(im, -w / 2, -h, w, h); ctx.restore(); return true;
}

// ---------- input ----------
const keys = new Set(), pressed = new Set();
addEventListener('keydown', e => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
  if (document.hidden || e.repeat) return;
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
const down = (...c) => c.some(k => keys.has(k));
const hit = (...c) => c.some(k => pressed.has(k));
const TOUCH = !!window.TOUCH;
// mute: M key or the speaker button (touch screens)
const muteBtn = document.getElementById('mute');
function setMute(m) { SND.setMuted(m); if (muteBtn) muteBtn.classList.toggle('off', m); }
setMute(SND.isMuted());
muteBtn?.addEventListener('touchend', e => { e.preventDefault(); e.stopPropagation(); setMute(!SND.isMuted()); });
muteBtn?.addEventListener('click', () => setMute(!SND.isMuted()));
const JUMP = ['KeyZ', 'Space', 'ArrowUp', 'KeyW'], DASH = ['KeyX', 'ShiftLeft', 'ShiftRight'];

// ---------- game state ----------
const G = { scene: 'title', t: 0, sceneT: 0, lvl: 0, score: 0, coins: 0, lives: 3, time: 400, timeAcc: 0, mid: false,
            help: !TOUCH, assist: true, step12: false, paused: false, msg: '', msgT: 0 };
let L = null;                 // current level runtime
const P = { form: 'small', wing:false };
const claimedLives = new Set(); // Replay a checkpoint without farming the same extra life.

// Leave the course exactly where the player lost focus. Never resume on focus alone.
let away=false;
function pauseOnLeave(){
  keys.clear(); pressed.clear();
  if(G.scene==='play' && !G.paused){
    G.paused=true; SND.duck(true);
  }
}
function leave(){ away=true; pauseOnLeave(); }
function focusAgain(){ away=false; }
addEventListener('blur',leave);
addEventListener('focus',focusAgain);
addEventListener('pagehide',leave);
addEventListener('pageshow',focusAgain);
document.addEventListener('visibilitychange',()=>document.hidden?leave():focusAgain());
const portrait=matchMedia('(orientation: portrait)');
if(TOUCH)portrait.addEventListener('change',pauseOnLeave);

function loadLevel(i, fromMid) {
  const d = LEVELS[i], th = THEMES[d.theme];
  L = {
    bridges:d.bridges.map(v=>({...v,age:-1})), d, th, cols: d.cols, map: d.map.map(r => r.slice()), ents: [], items: [], waves: [], shots: [], fx: [], bumps: [],
    lifts: d.lifts.map(l => ({ x: l.c * TILE, y: l.r * TILE, w: l.len * TILE, h: 28, axis: l.axis, x0: l.c * TILE, y0: l.r * TILE,
      range: l.range * TILE, speed: l.speed, p: 0, dir: 1, dx: 0, dy: 0 })),
    bars: d.bars.map(b => ({ cx: (b.c + 0.5) * TILE, cy: (b.r + 0.5) * TILE, len: b.len, speed: b.speed, a: 0 })),
    camX: 0, camMax: d.cols * TILE - VW, bossLock: false, bossDone: false, goalX: d.goal ? (d.goal + 0.5) * TILE : null,
  };
  for(const prize of Object.values(d.rewards)){
    if(claimedLives.has(prize.id)) L.map[prize.r][prize.c]='U';
  }
  if (d.goal) L.map[9][d.goal] = 'S';
  for (const e of d.ents) spawnEnemy(e.type, (e.c + 0.5) * TILE, (e.r + 1) * TILE);
  if (d.boss) spawnEnemy('boss', (d.boss.c + 0.5) * TILE, 10 * TILE);
  const sc = practice===i && d.arena ? d.arena.start+4 : safeColumn(fromMid && d.mid ? d.mid : d.start);
  // Do not reactivate pursuers from the cleared section behind a checkpoint.
  if(fromMid) L.ents=L.ents.filter(e=>e.x>(sc+.5)*TILE || e.type==='press');
  Object.assign(P, {
    swim:0, warp:null, airJumps:P.wing?1:0, x: (sc + 0.5) * TILE, y: floorRow(sc) > 0 ? floorRow(sc) * TILE : groundBelow(sc), vx: 0, vy: 0, facing: 1, onGround: true,
    jump: jumpParams(0), jumpHeld: false, airMax: PH.walkMax, runHold: 0, coyote: 0, buffer: 0, phase: 0, crouch: false, skid: false,
    hurt: 0, star: 0, starCombo: 0, freeze: 0, freezeKind: '', dead: false, deadT: 0, deadPit: false, combo: 0, shootT: 0, onLift: null, prevY: 0, goal: null,
  });
  L.camX = clamp(P.x - VW * 0.4, 0, L.camMax);
  G.msgT=0;
  L.checkAge=Infinity;
  const jumpLabel=document.querySelector('#ba small');
  if(jumpLabel)jumpLabel.textContent=d.sea?'泳ぐ':'ジャンプ';
  if(d.sea) say(TOUCH?'A で泳ぐ　離すと沈む':'ジャンプで泳ぐ　離すと沈む',3);
  if(d.wind) say(d.wind>0?'突風注意　→':'向かい風注意　←',2);
  if(practice===i&&d.arena){ L.camX=d.arena.start*TILE; L.ents=L.ents.filter(e=>e.type==='boss'); }
  G.time = d.time; G.timeAcc = 0;
}
// restart points must stand on real ground: if the column has none (a gap between sky islands) or an enemy
// starts right there, use the nearest column with floor under open air, looking backwards first
function floorRow(c) {
  for (let r = 1; r < ROWS; r++) if (solid(L.map[r][c]) && !solid(L.map[r - 1][c])) return r;
  return -1;
}
function safeColumn(c0) {
  const near = c => L.d.ents.some(e => Math.abs(e.c - c) <= 3);
  const ok = c => {
    if(c < 1 || c >= L.cols-1 || near(c))return false;
    const r=floorRow(c);
    return r>1 && !solid(L.map[r-2][c]) && !'=B?C*'.includes(L.map[r][c]);
  };
  for (let k = 0; k < 30; k++) for (const c of [c0 - k, c0 + k]) {
    if (!ok(c)) continue;
    if (k === 0) return c;
    let s = c;                                                     // step in from the edge of the floor
    for (let i = 0; i < 2 && ok(s - 1) && floorRow(s - 1) === floorRow(c); i++) s--;
    return s;
  }
  return c0;
}
function groundBelow(c) {
  for (let r = 0; r < ROWS; r++) if (solid(L.map[r][c])) return r * TILE;
  return 10 * TILE;
}

const solid = ch => ch !== '.' && '#B?CUSXK*W='.includes(ch);
const tileAt = (c, r) => (r < 0 || r >= ROWS) ? '.' : (c < 0 || c >= L.cols) ? (r >= 10 ? '#' : '.') : L.map[r][c];
const isSolid = (c, r) => c < 0 || solid(tileAt(c, r));
function overlapTiles(b, fn) {
  for (let r = Math.floor(b.t / TILE); r <= Math.floor((b.b - 0.01) / TILE); r++)
    for (let c = Math.floor(b.l / TILE); c <= Math.floor((b.r - 0.01) / TILE); c++)
      if (isSolid(c, r)) fn(c, r);
}
function anyTile(b, test) {
  for (let r = Math.floor(b.t / TILE); r <= Math.floor((b.b - 0.01) / TILE); r++)
    for (let c = Math.floor(b.l / TILE); c <= Math.floor((b.r - 0.01) / TILE); c++)
      if (test(tileAt(c, r), c, r)) return true;
  return false;
}
const rectHit = (a, b) => a.r > b.l && a.l < b.r && a.b > b.t && a.t < b.b;
const boxOfE = e => ({ l: e.x - e.w / 2, r: e.x + e.w / 2, t: e.y - e.h, b: e.y });
function boxOfP() {
  const s = SIZE[P.form === 'small' ? 'small' : 'big'], h = P.crouch ? 88 : s.h;
  return { l: P.x - s.w / 2, r: P.x + s.w / 2, t: P.y - h, b: P.y };
}

// ---------- score / effects ----------
function addScore(n, x, y) { G.score += n; if (x !== undefined) L.fx.push({ k: 'text', x, y, t: 0, s: String(n) }); }
function oneUp(x, y) { SND.sfx('oneup'); G.lives++; L.fx.push({ k: 'text', x, y, t: 0, s: '1UP' }); }
function addCoin(x, y, amount=1) { SND.sfx('coin'); G.coins+=amount; G.score += 200*amount; if (G.coins >= 100) { G.coins -= 100; oneUp(x ?? P.x, y ?? P.y - 200); } }
function say(t, d = 1.6) { G.msg = t; G.msgT = d; }
function burst(x, y, color, n = 14, sp = 500) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random() * 0.8);
    L.fx.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.35 + Math.random() * 0.3, color });
  }
  L.fx.push({ k: 'ring', x, y, t: 0, life: 0.3, color });
}

// ---------- enemies ----------
function spawnEnemy(type, x, y) {
  const e = { type, x, y, vx: -PH.enemySpeed, vy: 0, w: 80, h: 80, onGround: false, state: 'walk', active: false, t: 0 };
  if (type === 'shell' || type === 'hopper') e.h = 104;
  if (type === 'boss') {
    const a = L.d.arena;
    Object.assign(e, { w: [216,244,166,226][L.d.world-1], h: [235,221,235,310][L.d.world-1], hp: 6+2*(L.d.world-1), maxHp: 6+2*(L.d.world-1), inv: 0, vx: -150, dir: -1, shootT: 1.6, hopT: 2.4, x0: (a.start + 3) * TILE, x1: (a.end - 2) * TILE });
  }
  if(specs[type]){
    [e.w,e.h]=specs[type];e.home=x;e.alt=y;e.cool=.65;
    if(type==='press'){e.vx=0;e.warn=0;e.mode='ready';e.stop=10*TILE;
      const c=Math.floor(x/TILE);for(let r=4;r<10;r++)if(isSolid(c,r)){e.stop=r*TILE;break}}
  }
  e.phase=0;
  e.speed=PH.enemySpeed+G.lvl*5;
  if(type!=='boss' && type!=='press') e.vx=-e.speed*(type==='wheel'?1.66:1);
  if(type==='fox') Object.assign(e,{w:94,h:77,rush:0,cool:0});
  if(type==='wasp') Object.assign(e,{w:81,h:65,home:x,alt:y-75});
  if(type==='titan') Object.assign(e,{w:85,h:127,wind:0,cool:1});
  L.ents.push(e);
  return e;
}
function moveBody(b, dt, grav = PH.grav) {
  b.vy = Math.min(b.vy + grav * dt, PH.maxFall);
  let wall = false;
  b.x += b.vx * dt;
  let bx = boxOfE(b);
  overlapTiles(bx, (c) => {
    if (b.vx > 0) b.x = c * TILE - b.w / 2 - 0.01; else if (b.vx < 0) b.x = (c + 1) * TILE + b.w / 2 + 0.01;
    wall = true; bx = boxOfE(b);
  });
  b.y += b.vy * dt; bx = boxOfE(b); b.onGround = false;
  overlapTiles(bx, (c, r) => {
    if (b.vy > 0) { b.y = r * TILE; b.vy = 0; b.onGround = true; }
    else if (b.vy < 0) { b.y = (r + 1) * TILE + b.h; b.vy = 0; }
    bx = boxOfE(b);
  });
  return wall;
}
function flipEnemy(e, dir, pts = 200) {
  if (e.type === 'boss' || e.type==='press' || e.state === 'flip') return;
  e.state = 'flip'; e.vy = -900; e.vx = dir * 200; SND.sfx('zap');
  addScore(pts, e.x, e.y - e.h);
}
function toShell(e) { e.type = 'shell'; e.state = 'shell'; e.vx = 0; e.h = 72; e.t = 0; }
function kick(e, fromX) { SND.sfx('kick'); e.state = 'kicked'; e.vx = (fromX < e.x ? 1 : -1) * PH.shellSpeed; e.kickGrace = 0.25; e.combo = 0; }

function updateEnemies(dt) {
  for (const e of L.ents) {
    if (!e.active) { if (e.x < L.camX + VW + TILE) e.active = true; else continue; }
    e.t += dt;
    if (e.state === 'flip') { e.vy += PH.grav * dt; e.x += e.vx * dt; e.y += e.vy * dt; continue; }
    if (e.state === 'dead') continue;
    e.phase+=Math.abs(e.vx)*dt*(e.type==='boss'?.024:.059);
    if(e.type==='press'){
      if(e.mode==='ready' && Math.abs(P.x-e.x)<310 && P.y>e.alt){e.warn=.42;e.mode='warn'}
      if(e.mode==='warn'){e.warn-=dt;if(e.warn<=0){e.mode='drop';e.vy=420}}
      else if(e.mode==='drop'){
        e.vy+=5400*dt;e.y=Math.min(e.stop,e.y+e.vy*dt);
        if(e.y>=e.stop){e.mode='wait';e.cool=.56;burst(e.x,e.y-10,'#ffc95e',10,320)}
      }else if(e.mode==='wait'){e.cool-=dt;if(e.cool<=0)e.mode='return'}
      else if(e.mode==='return'){e.y=Math.max(e.alt,e.y-355*dt);if(e.y<=e.alt)e.mode='ready'}
      continue;
    }
    if(['fin','owl','jelly','whale','calf'].includes(e.type)){
      const t=e.t,old=e.x;
      if(e.type==='owl'){
        const dive=Math.max(0,Math.sin(2.25*t))**3;
        e.x=e.home-180*Math.sin(2.25*t-.9);e.y=Math.min(930,e.alt-145+315*dive);
      }else if(e.type==='jelly'){
        e.x=e.home+40*Math.sin(t);e.y=e.alt+151*Math.sin(t*2.5);
      }else if(e.type==='fin'){
        e.x=e.home-220*Math.sin(2*t);e.y=e.alt+44*Math.sin(t*4);
      }else{
        const lag=e.type==='calf'?.45:0;
        e.x=e.home-155*Math.sin(1.5*G.t-lag);e.y=e.alt+56*Math.sin(G.t*3-lag);
      }
      e.vx=(e.x-old)/dt;continue;
    }
    if(e.type==='spring'&&e.onGround){
      e.cool-=dt;if(e.cool<=0){e.vy=-1390;e.cool=.62}
    }
    if(e.type==='wasp'){
      const prev=e.x;
      e.x=e.home-124*Math.sin(e.t*1.65);
      e.vx=(e.x-prev)/dt;
      e.y=e.alt+68*Math.sin(3*e.t);
      continue;
    }
    if(e.type==='fox'){
      e.cool-=dt; e.rush-=dt;
      if(e.cool<=0 && e.onGround && Math.abs(P.x-e.x)<485){
        e.cool=2.4; e.rush=.58; e.vx=P.x<e.x?-1:1;
      }
      e.vx=Math.sign(e.vx)*e.speed*(e.rush>0?2.1:1);
    }
    if(e.type==='titan' && e.onGround){
      e.cool-=dt;
      if(e.cool<=0 && e.wind<=0)e.wind=.38;
      if(e.wind>0){
        e.wind-=dt; e.vx=0;
        if(e.wind<=0){e.vy=-1150;e.vx=(P.x<e.x?-1:1)*e.speed;e.cool=1.1;}
      }
    }
    if (e.type === 'boss') { updateBoss(e, dt); continue; }
    if (e.type === 'hopper' && e.onGround && e.state === 'walk') e.vy = -1250;
    if (e.state === 'shell' && e.t > 7) { e.state = 'walk'; e.h = 104; e.vx = (P.x < e.x ? -1 : 1) * PH.enemySpeed; }
    const falling=e.vy;
    e.impact=Math.max(0,(e.impact||0)-dt);
    const wall = moveBody(e, dt, e.type === 'hopper' ? 1800 : PH.grav);
    if(e.onGround && falling>480) e.impact=.16;
    if (wall) e.vx = -e.vx;
    if(e.onGround && (['fox','titan','bug','wheel'].includes(e.type))){
      const ahead=Math.floor((e.x+Math.sign(e.vx)*(e.w*.5+8))/TILE);
      if(!isSolid(ahead,Math.round(e.y/TILE))) e.vx*=-1;
    }
    if (e.kickGrace > 0) e.kickGrace -= dt;
    if (anyTile(boxOfE(e), ch => ch === 'P')) { e.state = 'dead'; e.t = 1; }
  }
  // walkers turn at each other; kicked shells knock others out
  const live = L.ents.filter(e => e.active && ['walk', 'kicked', 'shell'].includes(e.state) && e.type !== 'boss');
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j];
    if (a.state === 'flip' || b.state === 'flip' || !rectHit(boxOfE(a), boxOfE(b))) continue;
    if (a.state === 'kicked' && b.state === 'kicked') { flipEnemy(a, 1); flipEnemy(b, -1); continue; }
    if (a.state === 'kicked') { flipEnemy(b, Math.sign(a.vx), shellCombo(a)); continue; }
    if (b.state === 'kicked') { flipEnemy(a, Math.sign(b.vx), shellCombo(b)); continue; }
    if (a.state === 'walk' && b.state === 'walk') {
      if ((a.x < b.x && a.vx > 0) || (a.x > b.x && a.vx < 0)) a.vx = -a.vx;
      if ((b.x < a.x && b.vx > 0) || (b.x > a.x && b.vx < 0)) b.vx = -b.vx;
    }
  }
  L.ents = L.ents.filter(e => !(e.state === 'dead' && e.t > 0.5) && e.y < ROWS * TILE + 400
    && !(e.active && e.type !== 'boss' && e.x < L.camX - 4 * TILE));
}
function shellCombo(s) { s.combo = (s.combo || 0) + 1; return COMBO[Math.min(s.combo + 1, COMBO.length - 1)]; }

function updateBoss(e, dt) {
  if (e.state === 'defeat') {
    e.dT += dt;
    if (e.dT > 1.4) { e.state = 'flip'; e.vy = -800; e.vx = 0; }
    return;
  }
  if (!L.bossLock) return;
  if (e.inv > 0) e.inv -= dt;
  if (e.x < e.x0) e.dir = 1; else if (e.x > e.x1) e.dir = -1;
  e.combatTime=(e.combatTime||0)+dt;
  const w=L.d.world,t=e.combatTime;
  if(!e.face || Math.abs(P.x-e.x)>48)e.face=P.x>e.x?-1:1;
  e.hopT-=dt;e.shootT-=dt;e.impact=Math.max(0,(e.impact||0)-dt);
  const direction=-e.face;
  function pulse(speed,y){
    L.shots.push({x:e.x+Math.sign(speed)*124,y,vx:speed,t:0});
    SND.sfx('shot');burst(e.x+Math.sign(speed)*124,y,'#ffc154',7,220);
  }
  if(w===1){
    e.windup=clamp(1-e.hopT/.62,0,1);
    if(e.hopT<=0){e.dir=direction;e.hopT=3.5}
    e.vx=e.dir*(e.hopT>2.5?710:145*(1-e.windup));
  }else if(w===2){
    e.windup=clamp(1-e.shootT/.6,0,1);
    e.vx=e.dir*(255+125*Math.sin(t*3.5));
    if(e.shootT<=0){pulse(direction*550,e.y-70);pulse(direction*380,e.y-163);e.shootT=2.2}
  }else if(w===3){
    const old=e.x;
    e.x=clamp(e.x+e.dir*405*dt,e.x0-1,e.x1+1);e.vx=(e.x-old)/dt;
    e.y=960-123*(1-Math.cos(t*2.8));e.vy=-344.4*Math.sin(t*2.8);
    e.windup=clamp(1-e.shootT/.5,0,1);
    if(e.shootT<=0){pulse(direction*660,e.y-70);e.shootT=1.76}
    return;
  }else{
    e.windup=clamp(1-e.hopT/.62,0,1);
    if(e.hopT<=0&&e.onGround){e.dir=direction;e.vy=-1450;e.hopT=e.hp<=6?1.8:2.4}
    e.vx=e.dir*(e.onGround?195*(1-e.windup):510);
  }
  const falling=e.vy;
  moveBody(e,dt);
  if(e.onGround && falling>480){
    e.impact=.21;burst(e.x,e.y-5,'#ffbd74',14,330);
    if(w===4){pulse(-610,e.y-43);pulse(610,e.y-43)}
  }
}
function hurtBoss(e, dmg) {
  if (e.inv > 0 || e.state !== 'walk') return false;
  e.hp -= dmg; e.inv = 0.9; SND.sfx('bossHit');
  burst(e.x, e.y - e.h / 2, '#ffd34d', 18, 600);
  if (e.hp <= 0) {
    e.state = 'defeat'; e.dT = 0; addScore(5000, e.x, e.y - e.h); SND.sfx('boom'); setTimeout(() => SND.sfx('gate'), 900);
    L.shots = []; L.bossDone = true;
    say('ボス撃破！', 2.2);
    const gt = L.d.gate;
    for (let r = gt.r0; r <= gt.r1; r++) L.map[r][gt.c] = '.';
    burst((gt.c + 0.5) * TILE, 6 * TILE, '#0abab5', 30, 800);
  }
  return true;
}

// ---------- blocks / items ----------
function headHit(c, r) {
  const ch = tileAt(c, r), cx = (c + 0.5) * TILE;
  const prize = L.d.rewards[r+':'+c];
  if (prize || !(ch === 'B' && P.form !== 'small')) SND.sfx('bump');
  // knock out enemies and nudge items standing on the block
  for (const e of L.ents) if (e.active && e.type !== 'boss' && e.state !== 'flip' && Math.abs(e.x - cx) < TILE * 0.8 && Math.abs(e.y - r * TILE) < 6) flipEnemy(e, e.x < cx ? -1 : 1);
  for (const it of L.items) if (it.rise >= 1 && Math.abs(it.x - cx) < TILE * 0.8 && Math.abs(it.y - r * TILE) < 6) { it.vy = -700; if (it.kind === 'grow') it.vx = (it.x < cx ? -1 : 1) * PH.itemSpeed; }
  if (prize && (ch==='?' || ch==='B')) {
    L.map[r][c]='U'; L.bumps.push({c,r,t:0});
    if(prize.kind==='life' && Math.random()>=heartRate(G.lives)){
      addCoin(cx,r*TILE);L.fx.push({k:'coin',x:cx,y:r*TILE,t:0});
    }else if(prize.kind==='coins'){
      addCoin(cx,r*TILE,10);
      for(let j=-2;j<=2;j++) L.fx.push({k:'coin',x:cx+j*29,y:r*TILE+Math.abs(j)*18,t:0});
      say('隠しコイン ＋10',1.2);
    }else{
      SND.sfx('appear');
      L.items.push({kind:prize.kind,id:prize.id,x:cx,y:(r+1)*TILE,rise:0,vx:0,vy:0,w:78,h:76});
    }
  } else if (ch === '?' || ch === 'C') {
    L.map[r][c] = 'U'; L.bumps.push({ c, r, t: 0 });
    if (ch === 'C') { addCoin(cx, r * TILE); L.fx.push({ k: 'coin', x: cx, y: r * TILE, t: 0 }); }
    else if (SND.sfx('appear'), P.form === 'small') L.items.push({ kind: 'grow', x: cx, y: (r + 1) * TILE, rise: 0, vx: PH.itemSpeed, vy: 0, w: 72, h: 72 });
    else L.items.push({ kind: 'wave', x: cx, y: (r + 1) * TILE, rise: 0, vx: 0, vy: 0, w: 72, h: 72 });
  } else if (ch === '*') {
    L.map[r][c] = 'U'; L.bumps.push({ c, r, t: 0 }); SND.sfx('appear');
    L.items.push({ kind: 'star', x: cx, y: (r + 1) * TILE, rise: 0, vx: PH.itemSpeed, vy: 0, w: 72, h: 72 });
  } else if (ch === 'B') {
    if (P.form !== 'small') {
      L.map[r][c] = '.'; addScore(50); SND.sfx('brick');
      for (const [dx, dy] of [[-1, -1.2], [1, -1.2], [-1, -0.6], [1, -0.6]]) L.fx.push({ k: 'brick', x: cx, y: (r + 0.5) * TILE, vx: dx * 260, vy: dy * 900, t: 0, life: 1.2 });
    } else L.bumps.push({ c, r, t: 0 });
  }
}
function updateItems(dt) {
  for (const it of L.items) {
    if (it.rise < 1) { it.rise += dt * 1.6; it.y -= TILE * dt * 1.6; if (it.rise >= 1) it.y = Math.round(it.y / TILE) * TILE; continue; }
    if (it.kind==='life'||it.kind==='wing') {
      // Float over the box, then glide toward the hero while they are nearby.
      it.age=(it.age||0)+dt;
      const dx=P.x-it.x, dy=P.y-22-it.y;
      const dist=Math.hypot(dx,dy);
      if(it.age>.22 && (dist<880 || it.follow)){
        it.follow=true;
        const f=Math.min(1,dt*1350/Math.max(1,dist));
        it.x+=dx*f; it.y+=dy*f;
      }
    } else if (it.kind === 'grow') { if (moveBody(it, dt)) it.vx = -it.vx; }
    else if (it.kind === 'star') { if (moveBody(it, dt)) it.vx = -it.vx; if (it.onGround) it.vy = -1150; }
    else if (it.vy !== 0) moveBody(it, dt);
    if (it.y > ROWS * TILE + 200) it.dead = true;
    if (!P.dead && rectHit(boxOfP(), boxOfE(it))) {
      it.dead = true;
      if(it.kind==='life'){
        if(!claimedLives.has(it.id)){
          claimedLives.add(it.id); oneUp(P.x,P.y-165); say('1UP　残り '+G.lives,1.3);
          burst(it.x,it.y-40,'#ff6892');
        }
        continue;
      }
      if(it.kind==='wing'){
        SND.sfx('power');addScore(1000,it.x,it.y-90);
        if(!P.wing){ P.wing=true; P.airJumps=1; say(TOUCH?'羽ゲット！ 空中でもう一度 A':'羽ゲット！ 空中でもう一度跳べる',2); }
        else say('羽ボーナス ＋1000',1.1);
        burst(it.x,it.y-40,'#98faff');
        continue;
      }
      if (it.kind === 'star') { SND.sfx('star'); if (P.star > 0) SND.music(null); P.star = PH.starTime; P.starCombo = 0; addScore(1000, P.x, P.y - 200); say('無敵！', 1.0); continue; }
      if (P.form === 'small') powerUp('grow');
      else if (it.kind === 'wave' && P.form === 'big') powerUp('wave');
      else { SND.sfx('power'); addScore(1000, it.x, it.y - 80); }
    }
  }
  L.items = L.items.filter(i => !i.dead);
}
function powerUp(kind) { SND.sfx('power'); P.freeze = 1.0; P.freezeKind = kind; addScore(1000, P.x, P.y - 200); }

// ---------- player ----------
function takeHit() {
  if (P.star > 0 || P.hurt > 0 || P.freeze > 0 || P.dead || P.goal) return;
  if (P.form !== 'small') { P.freeze = 1.0; P.freezeKind = 'shrink'; SND.sfx('shrink'); }
  else die(false);
}
function die(pit) {
  if (P.dead) return;
  SND.jingle('death'); P.dead = true; P.deadT = 0; P.deadPit = pit; P.vy = pit ? 0 : -1440; P.vx = 0; P.freeze = 0;
}
function shoot() {
  if (L.waves.length >= PH.waveMax || P.crouch) return;
  const hx = P.x + P.facing * 62, hy = P.y - 118;
  L.waves.push({ x: hx, y: hy, vx: P.facing * PH.waveSpeed, t: 0, trail: [] }); SND.sfx('wave');
  P.shootT = 0.22;
  L.fx.push({ k: 'muzzle', x: hx, y: hy, t: 0, life: 0.22 });
  for (let i = 0; i < 8; i++) L.fx.push({ k: 'spark', x: hx, y: hy, vx: P.facing * (300 + Math.random() * 500), vy: (Math.random() - 0.5) * 500, t: 0, life: 0.25, color: '#9ffcff' });
}

function updatePlayer(dt) {
  if (P.goal) return updateGoal(dt);
  if (P.dead) {
    P.deadT += dt;
    if (!P.deadPit && P.deadT > 0.6) { P.vy = Math.min(P.vy + 2700 * dt, PH.maxFall); P.y += P.vy * dt; }
    if (P.deadT > 3.2) afterDeath();
    return;
  }
  if (P.hurt > 0) P.hurt -= dt;
  if (P.star > 0) P.star -= dt;
  if (P.shootT > 0) P.shootT -= dt;

  const left = down('ArrowLeft', 'KeyA'), right = down('ArrowRight', 'KeyD');
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  const dash = down(...DASH), jumpKey = down(...JUMP), jumpPress = hit(...JUMP);
  if (hit(...DASH) && P.form === 'wave') shoot();

  P.runHold = dash ? PH.runHold : Math.max(0, P.runHold - dt);
  const running = P.runHold > 0, acc = dash ? PH.runAcc : PH.walkAcc;
  if (P.onGround) P.crouch = down('ArrowDown', 'KeyS') && P.form !== 'small';

  P.skid = false;
  const maxSpd = P.onGround ? (running ? PH.runMax : PH.walkMax) : P.airMax;
  if (dir !== 0 && !(P.crouch && P.onGround)) {
    if (P.vx !== 0 && Math.sign(P.vx) === -dir) {
      P.vx += dir * (P.onGround ? PH.turn : acc * 2) * dt;
      if (P.onGround && Math.abs(P.vx) > 60) P.skid = true;
    } else if (Math.abs(P.vx) < maxSpd) P.vx = clamp(P.vx + dir * acc * dt, -maxSpd, maxSpd);
    else if (P.onGround) { P.vx -= Math.sign(P.vx) * PH.release * dt; if (Math.abs(P.vx) < maxSpd) P.vx = Math.sign(P.vx) * maxSpd; }
    if (P.onGround && !P.skid) P.facing = dir;
  } else if (P.onGround) {
    const d = PH.stop * dt; P.vx = Math.abs(P.vx) <= d ? 0 : P.vx - Math.sign(P.vx) * d;
  }

  if (P.onGround || P.onLift) P.airJumps = P.wing ? 1 : 0;
  P.coyote = P.onGround ? PH.coyote : Math.max(0, P.coyote - dt);
  // Without wings, an airborne tap must not launch a new jump on landing.
  // Preserve the short grace period for stepping off the edge of a platform.
  const groundWindow = P.onGround || (G.assist && P.coyote > 0);
  P.buffer = !P.wing && !groundWindow ? 0 :
    jumpPress ? PH.buffer : Math.max(0, P.buffer - dt);
  const wantJump = G.assist ? P.buffer > 0 : jumpPress;
  if(L.d.sea){
    P.onLift=null;P.crouch=false;P.jumpHeld=false;P.buffer=0;
    P.airMax=dash?658:455;
    P.vx=clamp(P.vx,-P.airMax,P.airMax);
    if(!dir)P.vx*=.92;
    if(jumpPress){
      P.vy=-625;P.onGround=false;P.swim=.42;SND.sfx('jump');
      burst(P.x,P.y-65,'#94f6ff',5,140);
    }
    P.swim=Math.max(0,(P.swim||0)-dt);
  }else if (wantJump && groundWindow) {
    impulse(L,'takeoff',P.x,P.y,.22);
    P.jump = jumpParams(Math.abs(P.vx)); P.vy = -P.jump.v0; P.onGround = false; P.onLift = null; SND.sfx(P.form === 'small' ? 'jump' : 'jumpBig');
    P.coyote = 0; P.buffer = 0; P.jumpHeld = true;
    P.airMax = Math.abs(P.vx) > PH.walkMax ? PH.runMax : PH.walkMax;
  } else if (jumpPress && !P.onGround && !P.onLift && P.coyote <= 0 && P.wing && P.airJumps > 0) {
    // double jump: one extra jump in the air, refilled on landing or after stomping an enemy
    P.airJumps--; P.jump = jumpParams(0); P.vy = -P.jump.v0; P.jumpHeld = true; P.buffer = 0;
    if (dash) P.airMax = PH.runMax;
    SND.sfx('jump2');
    L.fx.push({ k: 'ring', x: P.x, y: P.y, t: 0, life: 0.35, color: '#9ffcff' });
    for (let i = 0; i < 10; i++) L.fx.push({ k: 'spark', x: P.x + (Math.random() - 0.5) * 50, y: P.y, vx: (Math.random() - 0.5) * 520, vy: 120 + Math.random() * 260, t: 0, life: 0.3, color: '#9ffcff' });
  }
  if (!jumpKey || P.vy >= 0) P.jumpHeld = false;
  if(L.d.sea && !P.onGround)P.vy=Math.min(297,P.vy+895*dt);
  else if (P.onLift) { P.x += P.onLift.dx; P.y = P.onLift.y; P.vy = 0; }
  else if (!P.onGround) P.vy = Math.min(P.vy + (P.jumpHeld ? P.jump.hold : P.jump.fall) * dt, PH.maxFall);

  P.prevY = P.y;
  const hw = SIZE.small.w / 2;
  const gust=L.d.wind && !P.onGround ? L.d.wind*(.5+.5*Math.sin(G.t*2.4)) : 0;
  P.x += (P.vx+gust) * dt;
  if (P.x < L.camX + hw) { P.x = L.camX + hw; if (P.vx < 0) P.vx = 0; }   // left edge of the screen is a wall
  let b = boxOfP();
  overlapTiles(b, (c) => {
    if (P.x < (c + 0.5) * TILE) P.x = c * TILE - hw - 0.01; else P.x = (c + 1) * TILE + hw + 0.01;
    P.vx = 0; b = boxOfP();
  });
  const wasGround = P.onGround;
  if (!P.onLift) P.y += P.vy * dt;
  b = boxOfP();
  let landed = false; const heads = [];
  overlapTiles(b, (c, r) => { if (P.vy > 0 || P.onLift) { P.y = r * TILE; landed = true; } else if (P.vy < 0) heads.push([c, r]); });
  if (heads.length) {
    heads.sort((a, z) => Math.abs((a[0] + 0.5) * TILE - P.x) - Math.abs((z[0] + 0.5) * TILE - P.x));
    const [c, r] = heads[0], hb = boxOfP();
    P.y = (r + 1) * TILE + (hb.b - hb.t) + 0.01; P.vy = 0; P.jumpHeld = false;
    headHit(c, r);
  }
  // lifts
  if (P.onLift && !(P.x + hw > P.onLift.x && P.x - hw < P.onLift.x + P.onLift.w)) P.onLift = null;
  if (!landed && !P.onLift && P.vy >= 0) {
    for (const l of L.lifts) {
      if (P.x + hw > l.x && P.x - hw < l.x + l.w && P.prevY <= l.y + 6 && P.y >= l.y) { P.y = l.y; P.onLift = l; break; }
    }
  }
  if (!wasGround && (landed || P.onLift) && P.vy>500 && !L.d.sea) impulse(L,'land',P.x,P.y);
  if (landed || P.onLift) { P.vy = 0; P.onGround = true; P.combo = 0; }
  else {
    const f = boxOfP(); let under = false;
    overlapTiles({ l: f.l, r: f.r, t: f.b + 0.5, b: f.b + 2 }, () => { under = true; });
    if (wasGround && under && P.vy >= 0) { P.onGround = true; P.vy = 0; }
    else P.onGround = false;
    if (wasGround && !P.onGround && P.vy >= 0) P.jump = jumpParams(0);
  }

  if(P.onGround && !P.onLift){
    for(const piece of L.bridges)if(piece.age<0 && Math.abs(P.x-(piece.c+.5)*TILE)<76 && Math.abs(P.y-piece.r*TILE)<1){
      piece.age=0; SND.sfx('bump');
    }
  }

  // hazards
  if (P.y > ROWS * TILE + 100) return die(true);
  if (anyTile(boxOfP(), ch => ch === 'P')) return die(true);
  for (const bar of L.bars) for (let i = 1; i < bar.len; i++) {
    const ox = bar.cx + Math.cos(bar.a) * i * 40, oy = bar.cy + Math.sin(bar.a) * i * 40;
    const pb = boxOfP(), nx = clamp(ox, pb.l, pb.r), ny = clamp(oy, pb.t, pb.b);
    if ((nx - ox) ** 2 + (ny - oy) ** 2 < 21 * 21) takeHit();
  }
  for (const s of L.shots) if (rectHit(boxOfP(), { l: s.x - 40, r: s.x + 40, t: s.y - 22, b: s.y + 22 })) takeHit();

  // coins in the air
  const pb = boxOfP();
  for (let r = Math.floor(pb.t / TILE); r <= Math.floor((pb.b - 0.01) / TILE); r++)
    for (let c = Math.floor(pb.l / TILE); c <= Math.floor((pb.r - 0.01) / TILE); c++)
      if (tileAt(c, r) === 'o') {
        L.map[r][c] = '.'; addCoin();
        impulse(L,'coin',(c+.5)*TILE,(r+.5)*TILE);
      }

  // enemies
  for (const e of L.ents) {
    if (!e.active || e.state === 'flip' || e.state === 'dead' || P.dead || P.freeze > 0) continue;
    if (e.type === 'boss' && e.state !== 'walk') continue;
    const eb = boxOfE(e);
    if (!rectHit(boxOfP(), eb)) continue;
    if(e.type==='boss' && P.y<=eb.t+60 && P.prevY<=eb.t+68){
      // Crown contact wins even if the boss rises or still has damage cooldown.
      if(hurtBoss(e,2)){
        addScore(200,e.x,eb.t);
        impulse(L,'stomp',e.x,eb.t);
      }
      P.y=eb.t-3;P.jump=jumpParams(0);P.vy=-1500;P.jumpHeld=jumpKey;
      P.onGround=false;P.onLift=null;P.airJumps=P.wing?1:0;P.coyote=0;P.buffer=0;
      P.hurt=Math.max(P.hurt,.22);continue;
    }
    if(e.type==='press'){takeHit();continue}
    if (P.star > 0) {   // invincible: touching knocks enemies out
      if (e.type === 'boss') hurtBoss(e, 1);
      else { const n = P.starCombo++; if (n >= COMBO.length) { flipEnemy(e, P.facing, 0); oneUp(e.x, eb.t); } else flipEnemy(e, P.x < e.x ? 1 : -1, COMBO[n]); burst(e.x, e.y - e.h / 2, '#ffe066', 14, 520); }
      continue;
    }
    const stomp = P.vy > 0 && P.prevY <= eb.t + 20;
    if (stomp) {
      if (e.type === 'boss') hurtBoss(e,2);
      else if (specs[e.type] || ['walker','fox','wasp','titan'].includes(e.type)) { e.state = 'dead'; e.t = 0; SND.sfx('stomp'); }
      else if (e.type === 'hopper') { e.type = 'shell'; e.vy = 0; SND.sfx('stomp'); }
      else if (e.state === 'shell') kick(e, P.x);
      else { toShell(e); SND.sfx('stomp'); }
      if (P.combo >= COMBO.length) oneUp(e.x, eb.t); else addScore(COMBO[P.combo], e.x, eb.t);
      P.combo++;
      impulse(L,'stomp',e.x,eb.t);
      if(P.combo>1)L.fx.push({k:'text',x:e.x,y:eb.t-53,t:0,s:P.combo+' COMBO',combo:true});
      P.airJumps = P.wing ? 1 : 0; P.y = eb.t; P.jump = jumpParams(0); P.vy = -1440; P.jumpHeld = jumpKey; P.onGround = false; P.onLift = null;
    } else if (e.state === 'shell') { kick(e, P.x); addScore(400, e.x, eb.t); }
    else if (!(e.state === 'kicked' && e.kickGrace > 0)) takeHit();
  }

  // gait phase follows the distance moved
  const sp = Math.abs(P.vx);
  if (P.onGround) {
    const run = clamp((sp - 420) / 480, 0, 1);
    const stride = (STRIDE_WALK + (STRIDE_RUN - STRIDE_WALK) * run) * TILE * (P.form === 'small' ? 0.74 : 1);
    P.phase += 2 * Math.PI * sp * dt / stride;
  }

  if (L.d.mid && P.x > L.d.mid * TILE) crossMidpoint();
  if (L.goalX && P.x + hw >= L.goalX - TILE / 2 - 2) startGoal();   // the pole stands on a block, so touching the block counts
  if (L.d.arena) {
    if (!L.bossLock && !L.bossDone && L.camX >= L.d.arena.start * TILE - 4) {
      L.bossLock = true;
      L.ents = L.ents.filter(e=>e.type==='boss');
      say('水色の部分を踏もう', 1.5);
    }
    if (L.bossDone && P.x > L.d.end * TILE) {
      if(G.lvl===LEVELS.length-1) G.scene='ending';
      else { G.lvl++; G.mid=false; G.scene='intro'; SND.jingle('clear'); }
      G.sceneT=0; G.msgT=0;
    }
  }
}

function startGoal() {
  const h = clamp((9 * TILE - P.y) / (7 * TILE), 0, 1);
  const pts = h > 0.9 ? 5000 : h > 0.65 ? 2000 : h > 0.4 ? 800 : h > 0.15 ? 400 : 100;
  addScore(pts, L.goalX + 60, P.y - 100); SND.jingle('clear');
  P.goal = { phase: 'slide', t: 0 }; P.vx = 0; P.vy = 0; P.x = L.goalX - 30; P.facing = 1; P.crouch = false; P.onLift = null;
}
function updateGoal(dt) {
  const g = P.goal; g.t += dt;
  if (g.phase === 'slide') {
    P.y = Math.min(9 * TILE, P.y + 900 * dt);
    if (P.y >= 9 * TILE && g.t > 0.6) { g.phase = 'walk'; P.x = L.goalX + 70; P.y = 10 * TILE; g.t = 0; }
  } else if (g.phase === 'walk') {
    P.vx = 300; P.x += P.vx * dt;
    P.phase += 2 * Math.PI * 300 * dt / (STRIDE_WALK * TILE * (P.form === 'small' ? 0.74 : 1));
    if (P.x > L.goalX + 5 * TILE) { g.phase = 'pose'; g.t = 0; P.vx = 0; }
  } else if (g.phase === 'pose') {
    if (g.t > 0.5 && G.time > 0) { const n = Math.min(G.time, 6); G.time -= n; G.score += n * 50; }
    if (G.time <= 0 && g.t > 2.2) {
      G.lvl++; G.mid = false; G.sceneT = 0;
      G.scene = G.lvl >= LEVELS.length ? 'ending' : 'intro';
    }
  }
}
function afterDeath() {
  G.lives--; P.wing=false; P.airJumps=0; P.form = 'small'; G.sceneT = 0;
  G.scene = G.lives <= 0 ? 'gameover' : 'intro';
}

// ---------- waves (energy shots) ----------
function updateWaves(dt) {
  for (const w of L.waves) {
    w.t += dt; w.trail.unshift([w.x, w.y]); if (w.trail.length > 14) w.trail.pop();
    w.x += w.vx * dt;
    const wb = { l: w.x - 30, r: w.x + 30, t: w.y - 56, b: w.y + 56 };   // tall enough to catch short enemies
    const core = { l: w.x - 20, r: w.x + 20, t: w.y - 20, b: w.y + 20 };
    let gone = w.t > 1.3 || w.x < L.camX - 100 || w.x > L.camX + VW + 100 || anyTile(core, ch => solid(ch));
    if (!gone) for (const e of L.ents) {
      if (!e.active || e.state === 'flip' || e.state === 'dead' || e.state === 'defeat') continue;
      if (rectHit(wb, boxOfE(e))) {
        if (e.type === 'boss') hurtBoss(e, 1); else flipEnemy(e, Math.sign(w.vx));
        gone = true; break;
      }
    }
    if (gone) { w.dead = true; burst(w.x, w.y, '#7ffcff', 16, 520); }
  }
  L.waves = L.waves.filter(w => !w.dead);
  for (const s of L.shots) { s.t += dt; s.x += s.vx * dt; if (s.x < L.camX - 200 || s.x > L.camX + VW + 200 || s.t > 6) s.dead = true; }
  L.shots = L.shots.filter(s => !s.dead);
}

// ---------- world ----------
function updateWorld(dt) {
  for (const l of L.lifts) {
    const px = l.x, py = l.y, R = Math.abs(l.range), s = Math.sign(l.range);
    l.p += l.dir * l.speed * dt;
    if (l.p > R) { l.p = R; l.dir = -1; } if (l.p < 0) { l.p = 0; l.dir = 1; }
    if (l.axis === 'x') l.x = l.x0 + s * l.p; else l.y = l.y0 + s * l.p;
    l.dx = l.x - px; l.dy = l.y - py;
  }
  for(const piece of L.bridges)if(piece.age>=0){
    piece.age+=dt;
    if(piece.age>.42 && L.map[piece.r][piece.c]==='='){
      L.map[piece.r][piece.c]='.';SND.sfx('brick');
      burst((piece.c+.5)*TILE,piece.r*TILE,'#ffd678',6,195);
    }
  }
  for (const b of L.bars) b.a += b.speed * dt;
  for (const b of L.bumps) b.t += dt;
  L.bumps = L.bumps.filter(b => b.t < 0.2);
  for (const f of L.fx) {
    f.t += dt;
    if (f.k === 'spark' || f.k === 'brick') { f.x += f.vx * dt; f.y += f.vy * dt; if (f.k === 'brick') f.vy += 2700 * dt; }
  }
  L.fx = L.fx.filter(f => f.t < (f.life || (f.k === 'text' ? 0.9 : 0.6)));
}

function crossMidpoint(){
  if(G.mid)return;
  G.mid=true;
  L.checkAge=0;
}
function warpStep(dt){
  const [a,b]=L.d.pipes;
  if(!P.warp){
    if(P.dead||P.goal||P.freeze>0||!P.onGround||P.onLift||Math.abs(P.y-a.y)>1||
       Math.abs(P.x-a.x)>68||(!down('ArrowDown','KeyS')&&!hit('ArrowDown','KeyS')))return false;
    P.warp={t:0,from:P.x,out:false};
    Object.assign(P,{vx:0,vy:0,crouch:false,buffer:0,shootT:0});
    SND.sfx('select');
  }
  const w=P.warp;
  w.t+=dt;
  if(!w.out && w.t>=.48){
    w.out=true;
    L.camX=clamp(b.x-VW*.36,0,L.camMax);
    L.ents=L.ents.filter(e=>e.x>L.camX-2*TILE);
    L.waves=[]; L.items=[]; L.fx=[];
    if(L.d.mid && b.x>=L.d.mid*TILE)crossMidpoint();
  }
  const pipe=w.out?b:a;
  P.x=w.out?b.x:w.from+(a.x-w.from)*Math.min(1,w.t*7);
  P.y=pipe.y+210*Math.sin(Math.PI*Math.min(1,w.t/.96));
  if(w.t>=.96){
    P.y=b.y; P.prevY=P.y; P.warp=null; P.hurt=Math.max(P.hurt,.85);
    burst(b.x,b.y-25,'#94fff1'); SND.sfx('appear');
  }
  return true;
}
function updatePlay(dt) {
  if(warpStep(dt))return;
  if (L.checkAge<1.65) L.checkAge+=dt;
  if (G.msgT > 0) G.msgT -= dt;
  if (P.freeze > 0) {   // growing / shrinking / powering up: the game stops
    P.freeze -= dt;
    if (P.freeze <= 0) {
      if (P.freezeKind === 'grow') P.form = 'big';
      else if (P.freezeKind === 'wave') P.form = 'wave';
      else { P.form = 'small'; P.hurt = PH.hurtTime; P.crouch = false; }
    }
    return;
  }
  if (P.dead) { updatePlayer(dt); return; }
  if (!P.goal) {
    G.timeAcc += dt;
    while (G.timeAcc >= 0.4) { G.timeAcc -= 0.4; G.time--; if (G.time === 100) { say('残り時間わずか'); SND.sfx('warn'); } }
    if (G.time <= 0) { G.time = 0; die(false); return; }
  }
  updateWorld(dt);
  updatePlayer(dt);
  if (!P.dead && !P.goal && P.freeze <= 0) { updateEnemies(dt); updateItems(dt); updateWaves(dt); }
  // camera: only moves forward
  let max = L.camMax, target = P.x - VW * 0.4;
  if (L.d.arena && !L.bossDone) max = Math.min(max, L.d.arena.start * TILE);
  L.camX = clamp(Math.max(L.camX, target), 0, max);
}

// background music follows the scene; jingles (death, clear, game over, ending) are started by events
let lastScene = null;
function directMusic() {
  if (G.scene !== lastScene) {
    if (G.scene === 'intro') SND.music(null);
    else if (G.scene === 'gameover') SND.jingle('gameover');
    else if (G.scene === 'ending') SND.jingle('ending');
    lastScene = G.scene;
  }
  if (G.scene === 'title') SND.music('title');
  else if (G.scene === 'play' && !P.dead && !P.goal) SND.music(P.star > 0 ? 'star' : (L.bossLock && !L.bossDone) ? 'boss' : L.d.theme);
}
function update(dt) {
  if (document.hidden || ((away || (TOUCH && portrait.matches)) && G.scene==='intro')) return;
  if (!G.paused) { G.t += dt; G.sceneT += dt; }
  if (hit('KeyM')) setMute(!SND.isMuted());
  directMusic(); syncScreens();
  if (hit('KeyI')) G.help = !G.help;
  if (hit('KeyF')) G.step12 = !G.step12;
  if (hit('KeyC')) G.assist = !G.assist;
  const start = hit('Enter', ...JUMP);
  if (G.scene === 'title') {
    if (start) { P.wing=false; claimedLives.clear(); SND.sfx('select'); Object.assign(G, { lvl: Math.max(0,preview), score: 0, coins: 0, lives: 3, mid: false, sceneT: 0, scene: 'intro' }); P.form = 'small'; }
  } else if (G.scene === 'intro') {
    if (G.sceneT > 2.2) { loadLevel(G.lvl, G.mid); G.scene = 'play'; G.sceneT = 0; }
  } else if (G.scene === 'play') {
    if (hit('KeyP', 'Escape')) { G.paused = !G.paused; SND.sfx('pause'); SND.duck(G.paused); }
    if (G.paused) return;
    updatePlay(dt);
    // test shortcuts
    for (let i = 0; i < 4; i++) if (hit(`Digit${i + 1}`)) { G.lvl = i; G.mid = false; G.scene = 'intro'; G.sceneT = 0; }
    if (hit('KeyG')) { if (P.form === 'small') powerUp('grow'); else if (P.form === 'big') powerUp('wave'); }
    if (hit('KeyH')) takeHit();
    if (hit('KeyT')) { P.star = PH.starTime; P.starCombo = 0; }
  } else if (G.scene === 'gameover') {
    if (G.sceneT > 3.5) { G.scene = 'title'; G.sceneT = 0; }
  } else if (G.scene === 'ending') {
    if (G.sceneT > 2 && start) { G.scene = 'title'; G.sceneT = 0; }
  }
}

// ---------- title / ending backdrops (the logo, text and video are HTML layered on top: see index.html) ----------
function drawSky(cam) {
  const bg = IMG.bg_sky, mid = IMG.bgmid_sky;
  if (bg) { drawLayer(bg, 0.2, 0, VH, cam); if (mid) drawLayer(mid, 0.5, -80, VH, cam); }
  else { const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, '#0f2a3a'); g.addColorStop(1, '#0abab5'); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); }
}
function drawTitleBG() {
  const cam = G.t * 260;
  drawSky(cam);
  let g = ctx.createLinearGradient(0, 0, 0, VH);                    // dark top for the logo, teal haze at the bottom
  g.addColorStop(0, 'rgba(6,10,18,.82)'); g.addColorStop(.55, 'rgba(6,10,18,.45)'); g.addColorStop(1, 'rgba(4,40,48,.75)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  g = ctx.createRadialGradient(VW / 2, VH * .36, 60, VW / 2, VH * .36, 900);
  g.addColorStop(0, 'rgba(10,186,181,.28)'); g.addColorStop(1, 'rgba(10,186,181,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  // speed streaks
  ctx.strokeStyle = 'rgba(233,255,253,.22)'; ctx.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    const y = 120 + ((i * 397) % 840), len = 160 + (i * 53) % 220, x = VW - ((G.t * (900 + i * 60) + i * 333) % (VW + len * 2));
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  }
  // floor line with moving ticks
  ctx.fillStyle = 'rgba(10,186,181,.85)'; ctx.fillRect(0, 962, VW, 4);
  ctx.fillStyle = 'rgba(127,227,223,.5)';
  for (let x = -((cam * 1.0) % 120); x < VW; x += 120) ctx.fillRect(x, 972, 60, 3);
  // the hero runs at the bottom left, slightly bobbing in place
  drawRig(ctx, rig.big, gaitPose(G.t * 9, 1, 1, G.t).pose, 460, 962, 300, 1, { groundLock: true });
}
function drawEndBG() {
  drawSky(G.t * 60);
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, 'rgba(6,10,18,.8)'); g.addColorStop(1, 'rgba(4,40,48,.8)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  const img = POSE_IMG.goal_big;                                     // the hero cheers beside the screen
  if (img) { const h = 380, w = img.width * h / img.height; ctx.drawImage(img, 150, 1030 - h, w, h); }
}

// keep the page's HTML screens in step with the game scene
const ENDING_VIDEO = 'https://player.vimeo.com/video/1252316789?h=9827fc3e7d';   // AI CREW reel (ROLLS)
const query = new URLSearchParams(location.search);
const SILENT_PAGE = query.has('silent');
const localTest = SILENT_PAGE && /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)$/.test(location.hostname);
const practice = localTest && /^[1-4]$/.test(query.get('practice')) ? 4*Number(query.get('practice'))-1 : -1;
const preview = practice>=0 ? practice : localTest ? LEVELS.findIndex(d=>d.name===query.get('stage')) : -1;
let shownScene = null, videoTimer = 0;
function syncScreens() {
  if (G.scene === shownScene) return;
  const was = shownScene; shownScene = G.scene; document.body.dataset.scene = G.scene;
  if(G.scene!=='play' && document.querySelector('#ba small'))document.querySelector('#ba small').textContent='ジャンプ';
  const scr = document.getElementById('endScreen');
  if (was === 'ending') { clearTimeout(videoTimer); scr.innerHTML = '<div class="wait">AI CREW</div>'; }
  if (G.scene === 'ending') {
    document.getElementById('endScore').textContent = `SCORE ${String(G.score).padStart(6, '0')}`;
    videoTimer = setTimeout(() => {                                   // start after the clear jingle
      const f = document.createElement('iframe');
      f.src = `${ENDING_VIDEO}&autoplay=1&title=0&byline=0&portrait=0&dnt=1${SILENT_PAGE || SND.isMuted() ? '&muted=1' : ''}`;
      f.allow = 'autoplay; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.title = 'AI CREW';
      scr.innerHTML = ''; scr.appendChild(f);
    }, 2200);
  }
}
const pressKey = code => { dispatchEvent(new KeyboardEvent('keydown', { code, key: '', bubbles: true }));
  setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code, key: '', bubbles: true })), 60); };
document.getElementById('pressStart').addEventListener('click', () => pressKey('Enter'));
document.getElementById('endBack').addEventListener('click', () => { G.sceneT = Math.max(G.sceneT, 2.1); pressKey('Enter'); });
document.getElementById('startHint').textContent = TOUCH ? 'A ボタン　または　ここをタップ' : 'Z ／ Enter　またはクリック';

// ---------- drawing ----------
let held = null, heldAcc = 0;
const GOAL_POSE = { armN_u: 170, armN_f: 10, armF_u: -20, armF_f: 30 };
function playerPose() {
  const f = P.form === 'small' ? 'small' : 'big';
  if (P.dead) return { pic: 'miss', form: f, pose: airPose(-1000, 1440), groundLock: false };
  if (P.goal && P.goal.phase === 'pose') return { pic: 'goal', form: f, pose: GOAL_POSE, groundLock: true };
  if (P.goal && P.goal.phase === 'slide') return { form: f, pose: { armN_u: 160, armN_f: 20, armF_u: 150, armF_f: 20, legN_t: 20, legN_s: -30, legF_t: 10, legF_s: -20 }, groundLock: false };
  if (P.freeze > 0) {
    const k = 1 - P.freeze;
    if (P.freezeKind === 'wave') return { form: 'big', pose: idlePose(G.t), groundLock: true, glow: Math.floor(k / 0.06) % 2 ? 1 : 0.2 };
    const from = P.freezeKind === 'grow' ? 'small' : 'big', to = P.freezeKind === 'grow' ? 'big' : 'small';
    return { form: Math.floor(k / 0.08) % 2 ? to : from, pose: idlePose(G.t), groundLock: true };
  }
  let o;
  if(L.d.sea && !P.onGround){
    const a=Math.sin(G.t*9),reach=(P.swim||0)*145;
    return {form:f,groundLock:false,pose:{torso:-32,head:22,armN_u:57+reach,armF_u:90-reach,armN_f:19,armF_f:21,legF_t:-12+25*a,legN_t:-12-25*a,legF_s:-31-18*a,legN_s:-31+18*a}};
  }
  if (P.crouch) o = { form: 'big', pose: CROUCH, groundLock: true };
  else if (!P.onGround) o = { form: f, pose: airPose(P.vy, P.jump.v0), groundLock: false };
  else if (P.skid) o = { form: f, pose: SKID, groundLock: true };
  else {
    const sp = Math.abs(P.vx), g = gaitPose(P.phase, clamp((sp - 420) / 480, 0, 1), clamp(sp / 150, 0, 1), G.t);
    o = { form: f, pose: g.pose, groundLock: true, lift: g.lift };
  }
  if (P.shootT > 0) o.pose = { ...o.pose, armN_u: 92, armN_f: -4, torso: (o.pose.torso || 0) - 4 };
  return o;
}

// one wide picture repeated sideways; every other copy is mirrored so the edges always meet
function drawLayer(im, factor, y, h, cam = L.camX) {
  const w = im.width * h / im.height, p = cam * factor, k0 = Math.floor(p / w);
  for (let k = k0; k * w - p < VW; k++) {
    const x = Math.floor(k * w - p);
    if (k % 2 === 0) ctx.drawImage(im, x, y, w + 1, h);
    else { ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, w + 1, h); ctx.restore(); }
  }
}
function drawBackground() {
  if(L.d.sea && IMG.lagoon){
    drawLayer(IMG.lagoon,.34,0,VH);
    ctx.fillStyle='#00295745';ctx.fillRect(0,0,VW,VH);
    ctx.strokeStyle='#c6ffff8c';ctx.lineWidth=2;
    for(let j=0;j<48;j++){
      const x=((j*301+90000-L.camX*.65)%2000)+Math.sin(G.t*2+j)*14;
      const y=1070-(j*237+G.t*(65+j%7*11))%1090;
      ctx.beginPath();ctx.arc(x,y,3+j%8,0,7);ctx.stroke();
    }
    return;
  }
  const bg = IMG[`bg_${L.d.theme}`], mid = IMG[`bgmid_${L.d.theme}`];
  if (bg) {
    drawLayer(bg, 0.2, 0, VH);
    if (mid) drawLayer(mid, 0.5, -80, VH);   // nearer layer: its bottom edge hides just under the ground line (y 960)
    const dim = { under: 0.22, fort: 0.4 }[L.d.theme];   // darker stages: push the background back so the playfield reads
    if (dim) { ctx.fillStyle = `rgba(8,10,18,${dim})`; ctx.fillRect(0, 0, VW, VH); }
    return;
  }
  const th = L.th, g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  if (th.far) {
    ctx.fillStyle = th.far;
    for (let i = -1; i < 7; i++) { const hx = i * 560 - (L.camX * 0.3) % 560; ctx.beginPath(); ctx.ellipse(hx + 280, 980, 320, 230, 0, Math.PI, 0); ctx.fill(); }
  }
  if (th.clouds) {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = -1; i < 6; i++) {
      const cx = i * 700 - (L.camX * 0.15) % 700 + 120, cy = 180 + ((i + 3) % 3) * 70;
      for (const [dx, dy, r] of [[0, 0, 50], [50, -20, 60], [110, 0, 48], [55, 15, 55]]) { ctx.beginPath(); ctx.arc(cx + dx, cy + dy, r, 0, 7); ctx.fill(); }
    }
  }
  if (L.d.theme === 'under' || L.d.theme === 'fort') {
    ctx.strokeStyle = 'rgba(255,255,255,.04)'; ctx.lineWidth = 2;
    for (let x = -(L.camX * 0.5) % 120; x < VW; x += 120) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VH); ctx.stroke(); }
  }
}
function drawTile(ch, x, y, c, r) {
  const th = L.th;
  if(ch==='=')return;
  for (const b of L.bumps) if (b.c === c && b.r === r) y -= Math.sin(b.t / 0.2 * Math.PI) * 18;
  const tm = L.d.theme, T1 = TILE + 1;
  const reward=L.d.rewards[r+':'+c];
  if(ch==='?' && reward?.kind==='wing'){
    ctx.drawImage(IMG.block,x,y,T1,T1);
    ctx.fillStyle='#122240';ctx.beginPath();ctx.roundRect(x+13,y+13,70,70,12);ctx.fill();
    emblem(ctx,reward.kind,x+48,y+49,73);return;
  }
  const timg = k => IMG[`${tm}_${k}`];
  if ((ch === '#' && timg('top')) || (ch === 'X' && IMG.fort_fill)) {
    const above = tileAt(c, r - 1);
    ctx.drawImage(ch === 'X' ? IMG.fort_fill : (above !== '#' && above !== 'X' ? timg('top') : timg('fill')), x, y, T1, T1); return;
  }
  if ((ch === 'B' || ch === '*') && timg('brick')) {
    ctx.drawImage(timg('brick'), x, y, T1, T1);
    if(reward?.hidden){
      const flash=Math.max(0,Math.cos(G.t*2.6+c))**14;
      ctx.save();ctx.translate(x+74,y+21);ctx.scale(flash,flash);
      ctx.fillStyle='#fffcc0';ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(4,-4);ctx.lineTo(15,0);ctx.lineTo(4,4);ctx.lineTo(0,17);ctx.lineTo(-4,4);ctx.lineTo(-15,0);ctx.lineTo(-4,-4);ctx.fill();ctx.restore();
    }
    return;
  }
  if (ch === 'S' && IMG.hard) { ctx.drawImage(IMG.hard, x, y, T1, T1); return; }
  if ((ch === '?' || ch === 'C') && IMG.block) {
    ctx.drawImage(IMG.block, x, y, T1, T1);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.18 + 0.14 * Math.sin(G.t * 5);
    ctx.drawImage(IMG.block, x, y, T1, T1); ctx.restore(); return;
  }
  if (ch === 'U' && IMG.used) { ctx.drawImage(IMG.used, x, y, T1, T1); return; }
  if (ch === 'K' && timg('plat')) {
    const pl = timg('plat');
    if (pl.height >= pl.width * 0.9) ctx.drawImage(pl, x, y, T1, T1);
    else { if (timg('fill')) { ctx.globalAlpha = 0.9; ctx.drawImage(timg('fill'), x, y + 20, T1, TILE - 20); ctx.globalAlpha = 1; } ctx.drawImage(pl, x - 2, y, TILE + 4, 44); }
    return;
  }
  if (ch === 'k' && timg('fill')) { ctx.save(); ctx.globalAlpha = 0.55; ctx.drawImage(timg('fill'), x + 14, y, TILE - 28, T1); ctx.restore(); return; }
  if (ch === 'o' && IMG.coin) {
    const s = Math.abs(Math.cos(G.t * 3 + c * 0.7)) * 0.85 + 0.15, h = 64;
    ctx.drawImage(IMG.coin, x + TILE / 2 - h * s / 2, y + TILE / 2 - h / 2, h * s, h); return;
  }
  if (ch === '#' || ch === 'X') {
    ctx.fillStyle = th.ground; ctx.fillRect(x, y, TILE, TILE);
    const above = tileAt(c, r - 1);
    if (ch === '#' && above !== '#') { ctx.fillStyle = th.top; ctx.fillRect(x, y, TILE, 16); }
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, TILE - 3, TILE - 3);
    if (ch === 'X') { ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.beginPath(); ctx.moveTo(x, y + TILE / 2); ctx.lineTo(x + TILE, y + TILE / 2); ctx.moveTo(x + TILE / 2, y); ctx.lineTo(x + TILE / 2, y + TILE / 2); ctx.stroke(); }
  } else if (ch === 'B' || ch === '*') {
    ctx.fillStyle = th.brick; ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y + TILE / 2); ctx.lineTo(x + TILE, y + TILE / 2);
    ctx.moveTo(x + TILE / 2, y); ctx.lineTo(x + TILE / 2, y + TILE / 2);
    ctx.moveTo(x + TILE / 4, y + TILE / 2); ctx.lineTo(x + TILE / 4, y + TILE);
    ctx.moveTo(x + TILE * 3 / 4, y + TILE / 2); ctx.lineTo(x + TILE * 3 / 4, y + TILE); ctx.stroke();
    ctx.strokeRect(x + 1.5, y + 1.5, TILE - 3, TILE - 3);
  } else if (ch === 'S') {
    ctx.fillStyle = th.stone; ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x + 6, y + 6, TILE - 12, 10);
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 4; ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
  } else if (ch === '?' || ch === 'C' || ch === 'U') {
    const used = ch === 'U';
    ctx.fillStyle = used ? '#59607a' : '#0abab5'; ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = '#18202e'; ctx.lineWidth = 4; ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
    if (!used) {
      ctx.fillStyle = `rgba(233,255,253,${0.75 + 0.25 * Math.sin(G.t * 5)})`; ctx.font = 'bold 40px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('AI', x + TILE / 2, y + TILE / 2 + 14); ctx.textAlign = 'left';
    }
  } else if (ch === 'K') {
    ctx.fillStyle = th.plat || th.ground; ctx.fillRect(x, y + 10, TILE, TILE - 10);
    ctx.fillStyle = th.platTop || th.top; ctx.beginPath(); ctx.roundRect(x - 4, y, TILE + 8, 34, 14); ctx.fill();
  } else if (ch === 'k') {
    ctx.fillStyle = 'rgba(160,110,60,.55)'; ctx.fillRect(x + 20, y, TILE - 40, TILE);
  } else if (ch === 'o') {
    const s = Math.abs(Math.sin(G.t * 3 + c));
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.ellipse(x + TILE / 2, y + TILE / 2, 8 + 16 * s, 28, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 3; ctx.stroke();
  } else if (ch === 'P') {
    const gl = ctx.createLinearGradient(0, y - 30, 0, y + TILE);
    gl.addColorStop(0, 'rgba(255,90,40,0)'); gl.addColorStop(0.3, '#ff6a2a'); gl.addColorStop(1, '#ffcf4a');
    ctx.fillStyle = gl; ctx.fillRect(x, y - 30 + Math.sin(G.t * 4 + c) * 6, TILE, TILE + 30);
  }
}

function drawEnemy(e) {
  const x = e.x - L.camX, y = e.y, dir = e.vx > 0 ? 1 : -1;
  ctx.save();
  if (e.state === 'flip') { ctx.translate(x, y - e.h / 2); ctx.scale(1, -1); ctx.translate(-x, -(y - e.h / 2)); }
  if (drawEnemySprite(e, x, y, dir)) { ctx.restore(); return; }
  if (e.type === 'walker') {
    const h = e.state === 'dead' ? 30 : e.h;
    ctx.fillStyle = '#c4473a'; ctx.beginPath(); ctx.roundRect(x - 40, y - h, 80, h - 8, 18); ctx.fill();
    ctx.strokeStyle = '#3a1410'; ctx.lineWidth = 4; ctx.stroke();
    if (e.state !== 'dead') {
      const step = Math.sin(e.t * 12) * 8;
      ctx.fillStyle = '#3a1410'; ctx.fillRect(x - 32 + step, y - 14, 24, 14); ctx.fillRect(x + 8 - step, y - 14, 24, 14);
      ctx.fillStyle = '#fff4d6'; ctx.beginPath(); ctx.moveTo(x + dir * 4, y - 58); ctx.lineTo(x + dir * 30, y - 50); ctx.lineTo(x + dir * 30, y - 40); ctx.lineTo(x + dir * 4, y - 44); ctx.fill();
    }
  } else if (e.type === 'shell' || e.type === 'hopper') {
    if (e.state === 'shell' || e.state === 'kicked') {
      ctx.fillStyle = '#2f8f5b'; ctx.beginPath(); ctx.ellipse(x, y - 34, 44, 34, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 44, y - 34, 88, 26);
      ctx.strokeStyle = '#123a24'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#e6d48a'; ctx.fillRect(x - 44, y - 12, 88, 10);
      if (e.state === 'kicked') { ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(x, y - 34, 26, e.t * 20, e.t * 20 + 2); ctx.stroke(); }
      if (e.state === 'shell' && e.t > 5.5 && Math.floor(e.t * 10) % 2) { ctx.fillStyle = '#f2c14e'; ctx.fillRect(x - 20, y - 12, 40, 10); }
    } else {
      const step = Math.sin(e.t * 12) * 8;
      ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.roundRect(x + dir * 22 - 18, y - 104, 36, 46, 14); ctx.fill();
      ctx.fillStyle = '#2f8f5b'; ctx.beginPath(); ctx.ellipse(x - dir * 6, y - 40, 42, 36, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 48, y - 40, 84, 22);
      ctx.strokeStyle = '#123a24'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#7a5520'; ctx.fillRect(x - 30 + step, y - 18, 22, 18); ctx.fillRect(x + 8 - step, y - 18, 22, 18);
      ctx.fillStyle = '#222'; ctx.fillRect(x + dir * 30 - 4, y - 92, 8, 12);
      if (e.type === 'hopper') {
        const f = Math.sin(e.t * 18) * 0.6;
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#7e8aa0'; ctx.lineWidth = 3;
        ctx.save(); ctx.translate(x - dir * 30, y - 70); ctx.rotate(-dir * (0.6 + f)); ctx.beginPath(); ctx.ellipse(0, -26, 16, 34, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
      }
    }
  } else if (e.type === 'boss') {
    ctx.globalAlpha = e.inv > 0 && Math.floor(e.inv * 20) % 2 ? 0.4 : 1;
    if (e.state === 'defeat') { ctx.translate((Math.random() - 0.5) * 16, 0); if (Math.random() < 0.3) burst(e.x + (Math.random() - 0.5) * 200, e.y - Math.random() * 220, '#ffb23c', 4, 300); }
    const bd = P.x < e.x ? -1 : 1;
    ctx.fillStyle = '#4b3a7a'; ctx.beginPath(); ctx.roundRect(x - 105, y - 230, 210, 200, 30); ctx.fill();
    ctx.strokeStyle = '#1b1430'; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = '#2a2140'; ctx.fillRect(x - 80, y - 36, 50, 36); ctx.fillRect(x + 30, y - 36, 50, 36);
    ctx.fillStyle = '#6a58a8';
    ctx.beginPath(); ctx.moveTo(x - 90, y - 228); ctx.lineTo(x - 60, y - 290); ctx.lineTo(x - 40, y - 228); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 90, y - 228); ctx.lineTo(x + 60, y - 290); ctx.lineTo(x + 40, y - 228); ctx.fill();
    ctx.fillStyle = '#ff3b2f'; ctx.shadowColor = '#ff3b2f'; ctx.shadowBlur = 24;
    ctx.fillRect(x + bd * 10 - 60, y - 190, 120, 22);
    ctx.beginPath(); ctx.arc(x, y - 110, 26 + Math.sin(G.t * 6) * 4, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawEnemySprite(e, x, y, dir) {
  if((e.type==='boss' && IMG.forge && IMG.orbit) || (specs[e.type] && IMG.scouts)){
    if(e.inv>0 && Math.floor(e.inv*16)%2)ctx.globalAlpha=.62;
    if(e.state==='defeat')x+=Math.sin(e.dT*62)*10;
    if(e.type==='press'&&e.warn>0){
      ctx.fillStyle='#ff531f44';ctx.fillRect(x-e.w/2,y,e.w,e.stop-y);
      ctx.fillStyle='#ff5d26';ctx.fillRect(x-e.w/2,e.stop-9,e.w,8);
    }
    paint(ctx,IMG,e,x,y,L.d.world);return true;
  }
  if(specs[e.type]){
    // Stay visible on a partial network load.
    return spr('walker',x,y,e.h,dir>0);
  }
  if(['fox','titan','wasp'].includes(e.type)){machine(ctx,IMG.crew,e,x,y);return true;}
  const sprite={walker:'walker',shell:'shell_walk',hopper:'winged'}[e.type];
  if(sprite && e.state!=='dead' && !['shell','kicked'].includes(e.state)){
    oldBot(ctx,IMG[sprite],e,x,y,dir);return true;
  }

  if (e.type === 'walker') return spr('walker_flat', x, y + 2, 46, dir > 0);
  if (e.type === 'shell' || e.type === 'hopper') {
    if (e.state === 'shell' || e.state === 'kicked') {
      const shake = e.state === 'shell' && e.t > 5.5 ? Math.sin(e.t * 60) * 3 : 0;
      return spr('shell', x + shake, y + 2, 62, e.state === 'kicked' ? Math.floor(e.t * 14) % 2 === 0 : false);
    }
    return false;
  }
  return false;
}
function drawWave(w) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const pts = w.trail.map(([x, y]) => [x - L.camX, y]);
  ctx.lineCap = 'round';
  for (let i = pts.length - 1; i > 0; i--) {
    const k = 1 - i / pts.length;
    ctx.strokeStyle = `rgba(60,220,255,${0.35 * k})`; ctx.lineWidth = 46 * k + 6;
    ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1] + Math.sin(w.t * 40 + i) * 3); ctx.lineTo(pts[i - 1][0], pts[i - 1][1]); ctx.stroke();
  }
  const x = w.x - L.camX, y = w.y, r = 34 + Math.sin(w.t * 50) * 4;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(160,250,255,.95)'); g.addColorStop(0.6, 'rgba(40,190,255,.45)'); g.addColorStop(1, 'rgba(0,120,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(200,255,255,.7)'; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) { const a = w.t * 30 + i * 2.1; ctx.beginPath(); ctx.arc(x, y, r * 1.1, a, a + 1.2); ctx.stroke(); }
  ctx.restore();
}
function drawFx() {
  for (const f of L.fx) {
    const x = f.x - L.camX, k = f.t / (f.life || 0.6);
    if (f.k === 'accent') drawImpulse(ctx,f,x,k);
    else if (f.k === 'text') {
      ctx.save(); ctx.globalAlpha=Math.min(1,(.9-f.t)*3); ctx.textAlign='center';
      ctx.font='900 '+(f.combo?42:35)+'px system-ui,sans-serif';
      ctx.fillStyle=f.combo?'#ffd76a':'white'; ctx.strokeStyle='#071a34'; ctx.lineWidth=7; ctx.lineJoin='round';
      const y=f.y-f.t*120;
      ctx.strokeText(f.s,x,y);ctx.fillText(f.s,x,y);ctx.restore();
    }
    else if (f.k === 'coin') { const cy = f.y - 40 - Math.sin(f.t / 0.6 * Math.PI) * 160; if (IMG.coin) { const s = Math.abs(Math.cos(f.t * 18)) * 0.85 + 0.15; ctx.drawImage(IMG.coin, x - 30 * s, cy - 30, 60 * s, 60); } else { ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.ellipse(x, cy, 18, 28, 0, 0, 7); ctx.fill(); } }
    else if (f.k === 'brick') { ctx.fillStyle = L.th.brick; ctx.fillRect(x - 16, f.y - 16, 32, 32); }
    else {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (f.k === 'spark') { ctx.fillStyle = f.color; ctx.globalAlpha = Math.max(0, 1 - k); ctx.beginPath(); ctx.arc(x, f.y, 7 * (1 - k) + 2, 0, 7); ctx.fill(); }
      else if (f.k === 'ring') { ctx.strokeStyle = f.color; ctx.globalAlpha = Math.max(0, 1 - k); ctx.lineWidth = 8 * (1 - k) + 2; ctx.beginPath(); ctx.arc(x, f.y, 20 + 110 * k, 0, 7); ctx.stroke(); }
      else if (f.k === 'muzzle') {
        const g = ctx.createRadialGradient(x, f.y, 0, x, f.y, 90);
        g.addColorStop(0, `rgba(255,255,255,${1 - k})`); g.addColorStop(0.4, `rgba(80,230,255,${0.7 * (1 - k)})`); g.addColorStop(1, 'rgba(0,120,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, f.y, 90, 0, 7); ctx.fill();
      }
      ctx.restore();
    }
  }
}
function drawPlayer() {
  const cur = playerPose();
  heldAcc += 1 / 60;
  if (!G.step12 || !held || heldAcc >= 1 / 12 || held.form !== cur.form || held.pic !== cur.pic) { held = cur; heldAcc = 0; }
  let alpha = 1;
  if (P.hurt > 0) alpha = Math.floor(P.hurt / 0.05) % 2 ? 0.2 : 1;
  const x = P.x - L.camX, sz = SIZE[held.form];
  if (held.pic) {   // one-picture poses
    const img = POSE_IMG[`${held.pic}_${held.form}`];
    if (img) { const h = sz.draw, w = img.width * h / img.height; ctx.drawImage(img, x - w / 2, P.y - h, w, h); return; }
  }
  if (P.form === 'wave' || cur.glow) {   // energy aura of the wave form
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const a = (cur.glow ?? 1) * (0.35 + 0.15 * Math.sin(G.t * 8)), cy = P.y - sz.draw * 0.5;
    const g = ctx.createRadialGradient(x, cy, 10, x, cy, sz.draw * 0.75);
    g.addColorStop(0, `rgba(60,230,255,${a})`); g.addColorStop(1, 'rgba(0,140,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, cy, sz.draw * 0.75, 0, 7); ctx.fill(); ctx.restore();
  }
  if (P.star > 0 && !P.dead) {
    const fade = P.star < 2 ? (Math.floor(P.star * 10) % 2 ? 0.45 : 1) : 1;
    drawAura(x, P.y, sz.draw, fade, 'back');
    drawGold(held, x, sz.draw);
    drawAura(x, P.y, sz.draw, fade, 'front');
  } else drawRig(ctx, rig[held.form], held.pose, x, P.y, sz.draw, P.dead ? 1 : P.facing, { groundLock: held.groundLock, lift: held.lift, alpha });
  if (held.pic === 'miss') {   // placeholder until the picture exists: X marks
    ctx.strokeStyle = '#ff3b6b'; ctx.lineWidth = 6;
    const hy = P.y - sz.draw * 0.8;
    for (const dx of [6, 30]) { ctx.beginPath(); ctx.moveTo(x + dx - 9, hy - 9); ctx.lineTo(x + dx + 9, hy + 9); ctx.moveTo(x + dx + 9, hy - 9); ctx.lineTo(x + dx - 9, hy + 9); ctx.stroke(); }
  }
}
// ---------- invincible look: golden body + rising golden aura ----------
const offA = document.createElement('canvas'), offB = document.createElement('canvas');
offA.width = offB.width = 600; offA.height = offB.height = 600;
const ca = offA.getContext('2d'), cb = offB.getContext('2d');
function drawGold(h, x, size) {
  ca.clearRect(0, 0, 600, 600);
  drawRig(ca, rig[h.form], h.pose, 300, 520, size, P.facing, { groundLock: h.groundLock, lift: h.lift, alpha: 1 });
  cb.globalCompositeOperation = 'copy'; cb.drawImage(offA, 0, 0);
  cb.globalCompositeOperation = 'source-in';
  const g = cb.createLinearGradient(0, 520 - size, 0, 520);
  g.addColorStop(0, '#fff3b0'); g.addColorStop(0.45, '#ffc93c'); g.addColorStop(1, '#e09a10');
  cb.fillStyle = g; cb.fillRect(0, 0, 600, 600);
  const ox = x - 300, oy = P.y - 520;
  ctx.drawImage(offA, ox, oy);
  ctx.save();
  ctx.globalCompositeOperation = 'color'; ctx.drawImage(offB, ox, oy);
  ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45 + 0.1 * Math.sin(G.t * 20); ctx.drawImage(offB, ox, oy);
  ctx.restore();
}
function drawAura(x, footY, size, fade, layer) {
  const t = G.t, cx = x, cy = footY - size * 0.48, rx = size * 0.36, ry = size * 0.52;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (layer === 'back') {
    const glow = ctx.createRadialGradient(cx, cy, size * 0.1, cx, cy, size * 0.85);
    glow.addColorStop(0, `rgba(255,230,120,${0.35 * fade})`); glow.addColorStop(1, 'rgba(255,170,0,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.ellipse(cx, cy, size * 0.7, size * 0.85, 0, 0, 7); ctx.fill();
  }
  // flame tongues all around the body, pointing outward and upward like a blazing aura
  const n = layer === 'back' ? 22 : 12, scale = layer === 'back' ? 1 : 0.6;
  for (let pass = 0; pass < 2; pass++) {
    ctx.globalCompositeOperation = pass === 0 ? 'source-over' : 'lighter';   // solid gold reads on bright skies too
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + (pass ? Math.PI / n : 0);
      const ox = Math.cos(a), oy = Math.sin(a);
      if (oy > 0.85) continue;                                   // nothing under the feet
      const bx = cx + ox * rx * 0.85, by = cy + oy * ry * 0.85;
      let dx = ox * 0.8, dy = oy * 0.5 - 1.3; const dl = Math.hypot(dx, dy); dx /= dl; dy /= dl;
      const flick = 0.55 + 0.45 * Math.sin(t * (19 + i * 2.3) + i * 1.9 + pass * 2) * Math.sin(t * 11 + i * 0.7);
      const h = size * (0.32 + 0.38 * flick) * scale * (pass ? 0.7 : 1) * (oy < -0.5 ? 1.25 : 1);
      const w = size * 0.075 * scale;
      const tx = bx + dx * h, ty = by + dy * h, nx = -dy, ny = dx;
      const g = ctx.createLinearGradient(bx, by, tx, ty);
      if (pass === 0) { g.addColorStop(0, `rgba(255,214,70,${0.7 * fade})`); g.addColorStop(0.6, `rgba(255,170,20,${0.45 * fade})`); g.addColorStop(1, 'rgba(255,120,0,0)'); }
      else { g.addColorStop(0, `rgba(255,255,235,${0.85 * fade})`); g.addColorStop(0.5, `rgba(255,236,140,${0.5 * fade})`); g.addColorStop(1, 'rgba(255,200,60,0)'); }
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(bx + nx * w, by + ny * w);
      ctx.quadraticCurveTo(bx + dx * h * 0.5 + nx * w * 0.9, by + dy * h * 0.5 + ny * w * 0.9, tx, ty);
      ctx.quadraticCurveTo(bx + dx * h * 0.5 - nx * w * 0.9, by + dy * h * 0.5 - ny * w * 0.9, bx - nx * w, by - ny * w);
      ctx.closePath(); ctx.fill();
    }
  }
  if (layer === 'front') {
    for (let i = 0; i < 8; i++) {   // rising sparks
      const k = (t * 1.6 + i / 8) % 1, sx = cx + Math.sin(i * 12.9 + Math.floor(t * 1.6 + i / 8) * 3.7) * rx * 1.1;
      ctx.fillStyle = `rgba(255,245,180,${(1 - k) * fade})`;
      ctx.beginPath(); ctx.arc(sx, footY - k * size * 1.2, 4 * (1 - k) + 1.5, 0, 7); ctx.fill();
    }
    if (Math.sin(t * 13) > 0.7) {   // little electric arcs
      ctx.strokeStyle = `rgba(200,240,255,${0.8 * fade})`; ctx.lineWidth = 2.5; ctx.beginPath();
      let px = cx + (Math.random() - 0.5) * rx * 2, py = cy - ry * (0.2 + Math.random() * 0.6);
      ctx.moveTo(px, py);
      for (let j = 0; j < 4; j++) { px += (Math.random() - 0.5) * 30; py += 14 + Math.random() * 14; ctx.lineTo(px, py); }
      ctx.stroke();
    }
  }
  ctx.restore();
}
function drawStarIcon(x, y, r, t) {
  if (IMG.star) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const gl = ctx.createRadialGradient(x, y, 0, x, y, r * 1.8); gl.addColorStop(0, 'rgba(255,230,120,.55)'); gl.addColorStop(1, 'rgba(255,170,0,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, 7); ctx.fill(); ctx.restore(); ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 4) * 0.15); ctx.drawImage(IMG.star, -r * 1.1, -r * 1.05, r * 2.2, r * 2.1); ctx.restore(); return; }
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 4) * 0.15);
  ctx.globalCompositeOperation = 'lighter';
  const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.8); gl.addColorStop(0, 'rgba(255,230,120,.6)'); gl.addColorStop(1, 'rgba(255,170,0,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, r * 1.8, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fillStyle = '#ffd23c'; ctx.fill(); ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 4; ctx.stroke();
  ctx.restore();
}
function drawGoal() {
  if (!L.goalX) return;
  const x = L.goalX - L.camX;
  ctx.fillStyle = '#e8f4f8'; ctx.fillRect(x - 6, 2 * TILE, 12, 7 * TILE);
  ctx.save(); ctx.shadowColor = '#0abab5'; ctx.shadowBlur = 30; ctx.fillStyle = '#0abab5';
  ctx.beginPath(); ctx.arc(x, 2 * TILE, 22, 0, 7); ctx.fill(); ctx.restore();
  const fy = P.goal && P.goal.phase !== 'slide' ? 8.4 * TILE : 2.4 * TILE;
  if (IMG.flag) spr('flag', x - 52, fy + 92, 96, true);
  else { ctx.fillStyle = '#0abab5'; ctx.beginPath(); ctx.moveTo(x - 6, fy); ctx.lineTo(x - 90, fy + 30); ctx.lineTo(x - 6, fy + 60); ctx.fill(); }
  const gx = L.goalX + 5 * TILE - L.camX;   // gate
  // a teleport gate (machine frame with a glowing doorway)
  const tex = IMG[`${L.d.theme}_brick`] || IMG.hard;
  ctx.save(); ctx.beginPath(); ctx.roundRect(gx - 150, 5 * TILE, 300, 5 * TILE, [60, 60, 0, 0]); ctx.clip();
  if (tex) { for (let yy = 5 * TILE; yy < 10 * TILE; yy += TILE) for (let xx = gx - 150; xx < gx + 150; xx += TILE) ctx.drawImage(tex, xx, yy, TILE + 1, TILE + 1); }
  else { ctx.fillStyle = L.th.stone; ctx.fillRect(gx - 150, 5 * TILE, 300, 5 * TILE); }
  ctx.restore();
  ctx.strokeStyle = '#18202e'; ctx.lineWidth = 6; ctx.beginPath(); ctx.roundRect(gx - 150, 5 * TILE, 300, 5 * TILE, [60, 60, 0, 0]); ctx.stroke();
  ctx.fillStyle = '#d9e2ea'; ctx.fillRect(gx - 6, 3.6 * TILE, 12, 1.4 * TILE);
  ctx.save(); ctx.shadowColor = '#0abab5'; ctx.shadowBlur = 24; ctx.fillStyle = '#0abab5'; ctx.beginPath(); ctx.arc(gx, 3.6 * TILE, 14, 0, 7); ctx.fill(); ctx.restore();
  const dg = ctx.createLinearGradient(0, 6.8 * TILE, 0, 10 * TILE);
  dg.addColorStop(0, '#9ffcff'); dg.addColorStop(0.5, '#1ec8c0'); dg.addColorStop(1, '#0a5a66');
  ctx.save(); ctx.shadowColor = '#5ff6ff'; ctx.shadowBlur = 30; ctx.fillStyle = dg;
  ctx.beginPath(); ctx.roundRect(gx - 60, 6.8 * TILE, 120, 3.2 * TILE, [60, 60, 0, 0]); ctx.fill(); ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) { const yy = 7.2 * TILE + ((G.t * 120 + i * 90) % (2.7 * TILE)); ctx.beginPath(); ctx.moveTo(gx - 44, yy); ctx.lineTo(gx + 44, yy); ctx.stroke(); }
}
let meterWidth;
function measureHUD(){ meterWidth=hudWidth(cv.getBoundingClientRect()); }
measureHUD();
addEventListener('resize',measureHUD);
new ResizeObserver(measureHUD).observe(cv);
function drawHUD() {
  const d=LEVELS[Math.min(G.lvl,LEVELS.length-1)];
  meters(ctx,G,P,L,d,meterWidth,IMG.coin,TILE);
  if (G.help && G.scene === 'play' && !L.bossLock) {
    ctx.fillStyle = 'rgba(10,14,22,.5)'; ctx.fillRect(20, 104, 1300, 44);
    ctx.fillStyle = '#e8ecf3'; ctx.font = '24px -apple-system, "Hiragino Sans", sans-serif';
    const action=L.d.sea?'Z 泳ぐ　X 加速／波動　↓ 土管':'Z ジャンプ　X ダッシュ／波動　↓ 土管／しゃがみ';
    ctx.fillText('←→ 移動　'+action+'　P 一時停止　M 音を消す　I 説明を隠す',34,134);
  }
  if (G.scene === 'play' && L.bossLock && !L.bossDone) {
    const boss = L.ents.find(e => e.type === 'boss');
    if (boss) bossMeter(ctx,boss,names[L.d.world-1]);
  }
  const a=L?.d.pipes[0];
  if(a && G.scene==="play" && G.msgT<=0 && !P.warp && P.onGround && Math.abs(P.x-a.x)<70 && Math.abs(P.y-a.y)<1){
    ctx.fillStyle='#061d32dd';ctx.fillRect(VW/2-180,216,360,62);
    center('↓ でワープ',34,'#91fff1',260);
  }
  if (G.msgT > 0 && G.scene==='play') {
    ctx.fillStyle = 'rgba(16,19,27,.78)'; ctx.fillRect(VW / 2 - 330, 240, 660, 76);
    center(G.msg, 38, '#fff', 292);
  }
  if (G.scene==='play' && L.checkAge<1.65 && !P.warp && !P.dead && G.msgT<=0) checkpoint(ctx,L.checkAge);
  if (G.paused && !G.quiet) {
    ctx.save(); ctx.fillStyle='#04122797';ctx.fillRect(0,0,VW,VH);
    ctx.fillStyle='#071a34ed';ctx.fillRect(VW/2-407,429,814,222);
    ctx.fillStyle='#63f7ec';ctx.fillRect(VW/2-407,429,814,5);
    center('一時停止中',68,'#fff',537);
    center(TOUCH ? '右上の一時停止ボタンで再開' : 'P キーまたは Esc キーで再開',37,'#9dfcf5',608);
    ctx.restore();
  }
}
function center(t, size, color, y = VH / 2) {
  ctx.fillStyle = color; ctx.font = `bold ${size}px -apple-system, "Hiragino Sans", sans-serif`;
  ctx.textAlign = 'center'; ctx.fillText(t, VW / 2, y); ctx.textAlign = 'left';
}

// Cache the pad bounds in game coordinates so drawing never forces a layout per frame.
const padEl = document.getElementById('dpad');
let padBounds;
if (TOUCH && padEl) {
  const measurePad = () => {
    const canvas = cv.getBoundingClientRect(), pad = padEl.getBoundingClientRect();
    padBounds = {
      left: (pad.left-canvas.left)*VW/canvas.width,
      right: (pad.right-canvas.left)*VW/canvas.width,
      top: (pad.top-canvas.top)*VH/canvas.height,
      bottom: (pad.bottom-canvas.top)*VH/canvas.height
    };
  };
  measurePad();
  padEl.addEventListener('padmove', measurePad);
  addEventListener('resize', measurePad);
  const observer = new ResizeObserver(measurePad);
  for (const el of [cv,padEl,document.body]) observer.observe(el);
}
function drawStageIntro() {
  const d=LEVELS[G.lvl], bg=d.sea?IMG.lagoon:IMG['bg_'+d.theme];
  ctx.save();
  if(bg)drawLayer(bg,.3,0,VH,G.sceneT*90);
  const shade=ctx.createLinearGradient(0,0,VW,0);
  shade.addColorStop(0,'#051028fa');shade.addColorStop(.55,'#051028de');shade.addColorStop(1,'#05102880');
  ctx.fillStyle=shade;ctx.fillRect(0,0,VW,VH);
  const accent=d.boss?'#ffbc66':'#76ffe6';
  ctx.fillStyle=accent;ctx.font='bold 48px sans-serif';
  ctx.fillText('STAGE  '+d.name+(d.boss?'    /    BOSS':''),395,368);
  ctx.fillStyle='#fff';ctx.font='bold 86px "Hiragino Sans",sans-serif';
  ctx.fillText(d.title,390,485,650);
  ctx.font='bold 40px sans-serif';ctx.fillStyle=accent;
  ctx.fillText(G.mid?'中間地点から再開':d.boss?names[d.world-1]:d.sea?(TOUCH?'A で泳ぐ':'Z で泳ぐ'):d.wind?(d.wind>0?'追い風 →':'← 向かい風'):d.dark?'足元に注意':'',395,565);
  const f=P.form==='small'?'small':'big';
  drawRig(ctx,rig[f],idlePose(G.t),455,765,SIZE[f].draw,1,{groundLock:true});
  ctx.fillStyle='#fff';ctx.font='bold 62px sans-serif';ctx.fillText('× '+G.lives,545,730);
  if(IMG.forge && IMG.orbit && IMG.scouts){
    const type=d.boss?'boss':d.sea?'whale':d.ents.find(e=>specs[e.type])?.type;
    if(type){
      const scale=d.boss?1.35:2.45;
      ctx.translate(1290,700+Math.sin(G.t*3)*7);ctx.scale(scale,scale);
      paint(ctx,IMG,{type,t:G.t,phase:G.t*6,face:1,h:specs[type]?.[1]||[235,221,235,310][d.world-1]},0,0,d.world);
    }
  }
  ctx.restore();
}
function draw() {
  if (padBounds) {
    const x = P.x - (L?.camX || 0);
    padEl.classList.toggle('near-player', G.scene==='play' &&
      x > padBounds.left-72 && x < padBounds.right+72 && P.y > padBounds.top-28 && P.y < padBounds.bottom+SIZE[P.form === 'small' ? 'small' : 'big'].draw);
  }
  if (G.scene === 'title') { drawTitleBG(); return; }
  if (G.scene === 'intro' || G.scene === 'gameover') {
    ctx.fillStyle = '#0b0e15'; ctx.fillRect(0, 0, VW, VH);
    if (G.scene === 'intro') drawStageIntro();
    else { drawHUD(); center('GAME OVER', 120, '#fff'); }
    return;
  }
  if (G.scene === 'ending') { drawEndBG(); return; }
  drawBackground();
  if(L.d.dark){
    const light=ctx.createRadialGradient(P.x-L.camX,P.y-73,140,P.x-L.camX,P.y-73,1110);
    light.addColorStop(0,'#468ea733');light.addColorStop(1,'#02041ce6');
    ctx.fillStyle=light;ctx.fillRect(0,0,VW,VH);
  }
  if(L.d.wind){
    ctx.fillStyle='#eefbff99';
    for(let i=0;i<26;i++)ctx.fillRect((VW*50+i*388+G.t*L.d.wind*6)%VW,(i*217)%VH,42+19*Math.sin(i+G.t*2.4),3);
  }
  if(L.d.world>1 && !L.d.sea){
    ctx.fillStyle=['','','#ff76342c','#1844c348','#75032a55'][L.d.world];
    ctx.fillRect(0,0,VW,VH);
    ctx.fillStyle=['','','#fff7a9','#b5faff','#ff9b55'][L.d.world];
    for(let i=0;i<40;i++){
      const u=(i*379+G.t*34+20000-L.camX*.25)%2000;
      const v=(i*271+G.t*(L.d.world===3?61:-48)%1000+1000)%1000;
      ctx.fillRect(u+18*Math.sin(i+G.t),v,3+i%4,3+i%4);
    }
  }
  for(const [j,a] of L.d.pipes.entries()){
    const x=a.x-L.camX-137;
    if(x>-50&&x<VW+50)spectator(ctx,IMG.crew,x,a.y-88,G.t,(L.d.world-1+j)%4,Math.abs(P.x-a.x)<290);
  }
  const c0 = Math.floor(L.camX / TILE), c1 = c0 + Math.ceil(VW / TILE) + 1;
  for (let r = 0; r < ROWS; r++) for (let c = c0; c <= c1; c++) if (tileAt(c, r) === 'k') drawTile('k', c * TILE - L.camX, r * TILE, c, r);
  drawGoal();
  for (const it of L.items) {   // drawn before the blocks so a rising item comes out of its block
    const x = it.x - L.camX, y = it.y;
    ctx.save();
    if (it.kind==='life'||it.kind==='wing'){
      ctx.shadowColor=it.kind==='life'?'#ff4879':'#68ebff';ctx.shadowBlur=14;
      emblem(ctx,it.kind,x,y-43+Math.sin(G.t*6)*5,86);
    } else if (it.kind === 'star') {
      drawStarIcon(x, y - 38, 40, G.t);
    } else if (it.kind === 'grow' && IMG.grow) {
      spr('grow', x, y - 2 + Math.sin(G.t * 6) * 3, 76, it.vx > 0);
    } else if (it.kind === 'wave' && IMG.core) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x, y - 38, 0, x, y - 38, 70); g.addColorStop(0, 'rgba(160,250,255,.7)'); g.addColorStop(1, 'rgba(0,140,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 38, 70, 0, 7); ctx.fill(); ctx.restore();
      ctx.save(); ctx.translate(x, y - 38); ctx.rotate(G.t * 1.5); ctx.drawImage(IMG.core, -38, -38, 76, 76); ctx.restore();
    } else if (it.kind === 'grow') {
      ctx.shadowColor = '#3cf2c6'; ctx.shadowBlur = 24; ctx.fillStyle = '#16e0b8';
      ctx.beginPath(); ctx.roundRect(x - 34, y - 70, 68, 68, 20); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#073a35'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('AI', x, y - 26);
    } else {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, y - 36, 0, x, y - 36, 50); g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#7ffcff'); g.addColorStop(1, 'rgba(0,140,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 36, 50, 0, 7); ctx.fill();
      ctx.strokeStyle = '#bffcff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y - 36, 22, G.t * 6, G.t * 6 + 4); ctx.stroke();
    }
    ctx.restore();
  }
  for (let r = 0; r < ROWS; r++) for (let c = c0; c <= c1; c++) {
    const ch = tileAt(c, r);
    if (ch !== 'W' && ch !== '.' && ch !== 'k' && c >= 0 && c < L.cols) drawTile(ch, c * TILE - L.camX, r * TILE, c, r);
  }
  for(const {age,c,r} of L.bridges){
    const x=c*TILE-L.camX;
    if(x< -110||x>VW+110||age>1.25)continue;
    const fall=Math.max(0,age-.42);
    ctx.save();ctx.translate(x+48,r*TILE+18+1400*fall*fall+(age>0?Math.sin(age*49)*6:0));
    ctx.rotate((c%2?1:-1)*(fall*3+(age>0?.08*Math.sin(age*45):0)));
    ctx.drawImage(IMG.lift,-51,-19,102,47);
    ctx.fillStyle=age>0?'#ff422c':'#ffc64d';ctx.fillRect(-41,-11,82,10);
    ctx.fillStyle='#271f26';for(let k=-40;k<40;k+=20)ctx.fillRect(k,-11,8,10);ctx.restore();
  }
  for (const l of L.lifts) if (IMG.lift) {
    const x = l.x - L.camX, seg = Math.max(1, Math.round(l.w / 110)), sw = l.w / seg;
    for (let i = 0; i < seg; i++) ctx.drawImage(IMG.lift, x + i * sw - 4, l.y - 6, sw + 8, 50);
  } else {
    const x = l.x - L.camX; ctx.fillStyle = '#c9d2df'; ctx.fillRect(x, l.y, l.w, l.h);
    ctx.strokeStyle = '#4a5468'; ctx.lineWidth = 4; ctx.strokeRect(x + 2, l.y + 2, l.w - 4, l.h - 4);
    ctx.fillStyle = '#0abab5'; for (let i = 0; i < l.w / 48; i++) ctx.fillRect(x + 12 + i * 48, l.y + 10, 24, 6);
  }
  for (const b of L.bars) if(Math.abs(b.cx-L.camX-VW/2)<VW/2+580) for (let i = 1; i < b.len; i++) {
    const ox = b.cx + Math.cos(b.a) * i * 40 - L.camX, oy = b.cy + Math.sin(b.a) * i * 40;
    ctx.save();ctx.fillStyle='#ec381b';ctx.beginPath();ctx.arc(ox,oy,21,0,7);ctx.fill();
    ctx.globalCompositeOperation='lighter';
    const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, 30); g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#ffb23c'); g.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ox, oy, 30, 0, 7); ctx.fill(); ctx.restore();
  }
  if (L.bossLock && !L.bossDone) telegraph(ctx,L.ents.find(e=>e.type==='boss'),L.d.world,L.camX);
  for (const e of L.ents) if (e.x < L.camX + VW + 200) drawEnemy(e);
  for (const s of L.shots) {
    const x = s.x - L.camX; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, s.y, 0, x, s.y, 56); g.addColorStop(0, '#fff'); g.addColorStop(0.3, '#ff6a3c'); g.addColorStop(1, 'rgba(255,40,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, s.y, 56, 30, 0, 0, 7); ctx.fill(); ctx.restore();
  }
  speedTrail(ctx,P,L.camX,L.d.sea,G.t);
  if(P.wing && !L.d.sea && !P.dead && !P.warp && !P.goal){
    ctx.save();ctx.translate(P.x-L.camX-P.facing*17,P.y-(P.crouch?55:P.form==='small'?68:97));
    ctx.scale(-P.facing,1);ctx.rotate(P.onGround?.08*Math.sin(G.t*5):.35*Math.sin(G.t*18));
    emblem(ctx,'wing',20,0,P.form==='small'?61:74);ctx.restore();
  }
  if(P.warp){
    const pipe=L.d.pipes[+P.warp.out];
    ctx.save(); ctx.beginPath(); ctx.rect(0,0,VW,pipe.y+6); ctx.clip(); drawPlayer(); ctx.restore();
  }else drawPlayer();
  for(const a of L.d.pipes)tube(ctx,a,L.camX,G.t);
  for (const w of L.waves) drawWave(w);
  drawFx();
  drawHUD();
}

// ---------- loop ----------
let last = performance.now(), acc = 0;
function loop(now) {
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  while (acc >= STEP) { update(STEP); pressed.clear(); acc -= STEP; }
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// test hooks (browser console)
window.__G = G; window.__P = P; window.__L = () => L;
window.__step = (n, held = [], press = []) => {
  keys.clear(); held.forEach(k => keys.add(k)); press.forEach(k => pressed.add(k));
  for (let i = 0; i < n; i++) { update(STEP); pressed.clear(); }
  keys.clear();
};
window.__draw = draw;
window.__star = () => { P.star = PH.starTime; };
