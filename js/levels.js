// Stage data for 1-1 .. 1-4. Layouts are original; only the kinds of elements follow the genre.
// Tiles: # ground  B brick  ? power block  C coin block  U used block  S stone  X fortress wall
//        K platform top (solid)  k platform trunk (decor)  o coin  P plasma (deadly)
export const TILE = 96, ROWS = 12;

export const THEMES = {
  over:  { name: '地上', sky: ['#93c1ea', '#e6f0fa'], ground: '#6f5a46', top: '#7db35f', brick: '#b5764d', stone: '#8d93a1', far: '#c2dcc7', clouds: true },
  under: { name: '地下', sky: ['#0b1220', '#18233a'], ground: '#2d4668', top: '#3e608c', brick: '#3c6aa3', stone: '#4a5b7a', far: null, clouds: false },
  sky:   { name: '空中', sky: ['#77aef0', '#f2f7ff'], ground: '#6f5a46', top: '#7db35f', brick: '#b5764d', stone: '#8d93a1', far: null, clouds: true, plat: '#d08d48', platTop: '#7db35f' },
  fort:  { name: '要塞', sky: ['#120c12', '#2a1b22'], ground: '#57525e', top: '#6c6674', brick: '#57525e', stone: '#57525e', far: null, clouds: false },
};

class Builder {
  constructor(name, cols, theme, time) {
    Object.assign(this, { name, cols, theme, time, start: 3, mid: null, goal: null, arena: null, gate: null, boss: null });
    this.map = Array.from({ length: ROWS }, () => Array(cols).fill('.'));
    this.ents = []; this.lifts = []; this.bars = [];
  }
  set(c, r, ch) { if (c >= 0 && c < this.cols && r >= 0 && r < ROWS) this.map[r][c] = ch; return this; }
  fill(c0, c1, r0, r1, ch) { for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) this.set(c, r, ch); return this; }
  ground(c0, c1, ch = '#') { return this.fill(c0, c1, 10, 11, ch); }
  gap(c0, c1) { return this.fill(c0, c1, 10, 11, '.'); }
  plasma(c0, c1) { this.fill(c0, c1, 10, 10, '.'); return this.fill(c0, c1, 11, 11, 'P'); }
  row(r, c, str) { [...str].forEach((ch, i) => { if (ch !== ' ') this.set(c + i, r, ch); }); return this; }
  pillar(c, h, ch = 'S', w = 1) { for (let i = 0; i < w; i++) this.fill(c + i, c + i, 10 - h, 9, ch); return this; }
  up(c, n, ch = 'S') { for (let i = 0; i < n; i++) this.fill(c + i, c + i, 9 - i, 9, ch); return this; }
  down(c, n, ch = 'S') { for (let i = 0; i < n; i++) this.fill(c + i, c + i, 9 - (n - 1 - i), 9, ch); return this; }
  plat(c0, c1, r) { this.fill(c0, c1, r, r, 'K'); return this.fill(c0 + 1, c1 - 1, r + 1, 11, 'k'); }
  coins(c0, c1, r) { return this.fill(c0, c1, r, r, 'o'); }
  e(type, c, r = 9) { this.ents.push({ type, c, r }); return this; }
  lift(c, r, len, axis, range, speed = 160) { this.lifts.push({ c, r, len, axis, range, speed }); return this; }
  bar(c, r, len, speed) { this.bars.push({ c, r, len, speed }); return this.set(c, r, 'U'); }
}

function l11() {
  const b = new Builder('1-1', 205, 'over', 400);
  b.ground(0, 204);
  b.row(6, 11, 'C').row(6, 15, 'B?BCB').row(2, 17, 'C').e('walker', 21);
  b.pillar(25, 2, 'S', 2).pillar(32, 3, 'S', 2).pillar(39, 4, 'S', 2).pillar(47, 3, 'S', 2);
  b.e('walker', 35).e('walker', 43).e('walker', 44.5);
  b.gap(55, 56);
  b.row(6, 60, 'BCB').row(2, 63, 'BBBBBBBB').e('walker', 66, 1).e('walker', 68, 1);
  b.gap(75, 77);
  b.row(6, 80, 'BB?B').e('shell', 87);
  b.row(6, 91, 'C').row(6, 94, 'C').row(2, 94, '?').row(6, 97, 'C').e('walker', 99).e('walker', 101);
  b.row(6, 105, 'B*B').row(2, 109, 'BBB').coins(109, 111, 1);
  b.up(116, 4).down(121, 4);
  b.up(128, 4).pillar(132, 4).gap(133, 134).down(135, 4);
  b.e('walker', 142).e('walker', 144).e('hopper', 150);
  b.row(6, 155, 'BBCB');
  b.up(167, 8).pillar(175, 8);
  b.goal = 184; b.mid = 92;
  return b;
}

function l12() {
  const b = new Builder('1-2', 195, 'under', 400);
  b.ground(0, 194);
  b.fill(6, 168, 0, 0, 'B');
  b.row(6, 10, '?CCCC').e('walker', 19).e('walker', 20.5);
  b.pillar(27, 1).pillar(29, 2).pillar(31, 3).pillar(33, 4).pillar(35, 4).pillar(37, 3);
  b.fill(44, 49, 3, 3, 'B').fill(44, 44, 4, 6, 'B').fill(49, 49, 4, 6, 'B').coins(45, 48, 6);
  b.gap(55, 57);
  b.fill(60, 76, 5, 5, 'B').set(68, 5, '?').coins(60, 76, 8).e('shell', 66).e('shell', 71).e('walker', 74);
  b.row(6, 82, 'B*B');
  b.gap(89, 101).lift(91, 6, 2, 'y', 3, 140).lift(96, 8, 2, 'y', -3, 140);
  b.up(105, 4).fill(109, 112, 6, 9, 'S');
  b.e('walker', 116).e('walker', 118).e('walker', 120).e('shell', 122);
  b.gap(126, 130).lift(125, 7, 3, 'x', 4, 180);
  b.row(6, 136, '?');
  b.fill(141, 151, 5, 5, 'B').coins(141, 151, 8).e('hopper', 148);
  b.up(160, 4).pillar(164, 4, 'S', 2);
  b.goal = 176; b.mid = 104;
  return b;
}

function l13() {
  const b = new Builder('1-3', 200, 'sky', 300);
  b.ground(0, 13);
  b.plat(16, 20, 8).plat(23, 27, 6).coins(24, 26, 5).plat(31, 33, 9).plat(36, 41, 6).e('walker', 39, 5);
  b.plat(45, 48, 7).lift(50, 7, 3, 'x', 4, 170);
  b.plat(59, 64, 8).e('hopper', 62, 7).plat(67, 70, 5).coins(67, 70, 4);
  b.plat(73, 78, 7).row(3, 75, '?');
  b.plat(82, 84, 9).lift(87, 8, 2, 'y', -4, 150);
  b.plat(92, 97, 6).e('shell', 95, 5).plat(100, 102, 8).coins(100, 102, 7);
  b.plat(105, 110, 5).e('hopper', 108, 4).plat(114, 117, 8);
  b.lift(120, 6, 3, 'x', 6, 200);
  b.plat(131, 136, 7).row(3, 133, '*').plat(139, 141, 5).plat(144, 149, 8).e('walker', 147, 7);
  b.plat(152, 155, 6).coins(152, 155, 5).plat(158, 163, 8);
  b.ground(167, 199).up(171, 4).pillar(175, 4, 'S', 2);
  b.goal = 184; b.mid = 99;
  return b;
}

function l14() {
  const b = new Builder('1-4', 152, 'fort', 300);
  b.ground(0, 151, 'X');
  b.fill(0, 151, 0, 1, 'X');
  b.fill(0, 9, 2, 4, 'X');
  b.row(6, 14, '?');
  b.bar(20, 6, 5, 1.6);
  b.plasma(25, 27);
  b.fill(30, 33, 7, 9, 'X').bar(36, 8, 6, -1.4).e('walker', 38);
  b.plasma(42, 45).fill(43, 44, 7, 7, 'X');
  b.fill(48, 56, 2, 3, 'X').bar(52, 4, 5, 1.8).e('shell', 54);
  b.plasma(58, 61).fill(59, 60, 8, 8, 'X');
  b.bar(66, 6, 6, -1.7).e('walker', 70);
  b.plasma(75, 81).lift(75, 7, 2, 'x', 4, 200);
  b.fill(84, 88, 2, 4, 'X').bar(88, 7, 5, 2.2).e('walker', 92).e('walker', 93.5);
  b.plasma(96, 99).fill(97, 98, 8, 8, 'X');
  b.row(6, 103, '?');
  b.fill(106, 109, 2, 6, 'X');
  // boss arena
  b.arena = { start: 111, end: 130 };
  b.boss = { c: 125 };
  b.gate = { c: 130, r0: 2, r1: 9 };
  b.fill(130, 130, 2, 9, 'X');
  b.end = 140;
  b.mid = 72;
  return b;
}

export const LEVELS = [l11(), l12(), l13(), l14()];
