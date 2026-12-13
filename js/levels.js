// Stage data for 1-1 .. 4-4. Layouts are original; only the kinds of elements follow the genre.
// Tiles: # ground  B brick  ? power block  C coin block  U used block  S stone  X fortress wall
//        K platform top (solid)  k platform trunk (decor)  o coin  P plasma (deadly)  = collapsing deck  W warp pipe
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
  b.bar(66, 6, 6, -1.7).e('walker', 63);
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
  b.mid = 73;
  return b;
}

// Each letter is a 24-column encounter. Flat landings separate the patterns.
const routes = [
  ['黄昏の運河','over','DRLBCAR'], ['鉱石回廊','under','CDBFALSR'],
  ['風車の尾根','sky','ALRSBFAL'], ['鋳造炉','fort','FDBSLFCR'],
  ['雷雲航路','sky','ASLRBSAFL'], ['氷晶坑道','under','BCFSRLDAS'],
  ['極光の丘','over','RDSBLSFAR'], ['極夜の塔','fort','FLBSFCRLS'],
  ['灰の都','over','RFBSDALSRF'], ['断層リフト','sky','LASBLSAFSL'],
  ['深層動力路','under','CFSRBFLDSF'], ['最終中枢','fort','FSBLFRSALF']
];
function course([title,theme,route],i) {
  const w=2+Math.floor(i/4), s=i%4+1, tier=i+1, last=24+route.length*24;
  const b=new Builder(`${w}-${s}`,last+(s===4?48:32),theme,400-tier*7);
  b.title=title;
  b.ground(0,b.cols-1,theme==='fort'?'X':'#');
  if(theme==='fort') b.fill(0,b.cols-1,0,0,'X');
  b.row(6,7,'B?C').coins(11,13,7);
  if(i>0){
    if(s===1)b.up(12,3).coins(13,15,5);
    if(s===2)b.pillar(14,2,'S',2).row(4,14,'CC');
    if(s===3)b.gap(14,16).coins(14,16,6);
    if(s===4)b.bar(14,7,4,1+.1*tier);
  }
  const mob=w===2?'fox':w===3?'wasp':'titan';
  b.e(mob,20);
  const gap=(a,z)=>theme==='fort'?b.plasma(a,z):b.gap(a,z);
  [...route].forEach((k,j)=>{
    const x=24+j*24, wide=w-2, speed=134+8*tier;
    const foe=[mob,'shell',w>2?'wasp':'fox','hopper',mob,'fox'][(i+j)%6];
    switch(k) {
      case 'D': // twin sluices
        gap(x+4,x+5+wide); gap(x+14,x+16+wide);
        b.coins(x+4,x+7,7).pillar(x+10,2,'S',2).coins(x+14,x+17,6);
        break;
      case 'R': // ridges
        b.up(x+3,4).pillar(x+7,4,'S',2).down(x+14,3);
        gap(x+9,x+12); b.e(foe,x+7,5).coins(x+9,x+12,4);
        break;
      case 'L': // shuttle
        gap(x+4,x+17); b.lift(x+5,8,5-wide,'x',7,speed).coins(x+9,x+10,6);
        b.plat(x+9,x+10,9);
        if(w>2)b.e('wasp',x+13,5);
        break;
      case 'B': // mine galleries
        b.row(6,x+3,'BBCBBBB').row(5,x+12,'BB?BBBB').coins(x+5,x+8,8)
          .e(foe,x+10).e('fox',x+17);
        break;
      case 'C': // upper and lower lanes
        b.up(x+2,3).row(6,x+5,'BBBBBB').row(5,x+14,'BBBBB')
          .coins(x+6,x+9,5).coins(x+14,x+17,8).e(foe,x+11).e('shell',x+16,4);
        break;
      case 'A': // sky islands
        gap(x+3,x+17);
        b.plat(x+5,x+10-wide,8).plat(x+12,x+17-wide,6).coins(x+12,x+14,5);
        if(w>2)b.e('wasp',x+10,4);
        break;
      case 'S': // vertical elevators
        gap(x+3,x+17); b.lift(x+5,9,3,'y',-3,speed).lift(x+14,6,3,'y',3,speed+15)
          .plat(x+9,x+12,7).coins(x+10,x+11,5);
        break;
      case 'F': // rotating sentries
        b.bar(x+6,7,4+wide,1.35+tier*.08).bar(x+16,8,4+wide,-1.6-tier*.07);
        gap(x+10,x+11+wide); b.coins(x+10,x+13,5);
        break;
    }
    if(j===2 || j===route.length-2)b.row(6,x+20,'B?B');
    else if(j===4)b.row(6,x+20,'B*B');
    else if(j%3===1 && j!==3)b.e(mob,x+20);
  });
  b.mid=96;
  // Place the shortcut in a different encounter on each route.
  b.shortcut=[14,24,48,24,48,24,72,48,72,48,72,48][i];
  if(s!==4){b.up(last+2,4).pillar(last+6,4,'S',2); b.goal=last+12;}
  else {
    b.row(6,last+2,'B?B');
    b.arena={start:last+7,end:last+26}; b.boss={c:last+21};
    b.gate={c:last+26,r0:1,r1:9}; b.fill(last+26,last+26,1,9,'X');
    b.end=last+35;
  }
  return b;
}
export const LEVELS=[l11(),l12(),l13(),l14(),...routes.map(course)];
LEVELS.forEach((b,i)=>{
  b.world=1+Math.floor(i/4);
  // [left column, rim row, base row]; the cyan tube is one-way.
  const pair=[
    [[25,8,10],[71,8,10]], [[22,8,10],[78,8,10]],
    [[17,6,8],[100,6,8]], [[10,8,10],[71,8,10]]
  ][i] || [[b.shortcut,8,10],[120+24*((i-4)%3),8,10]];
  b.pipes=pair.map(([c,r,base],id)=>{
    b.fill(c,c+1,r,base-1,'W');
    return {c,r,base,entry:id===0,x:(c+1)*TILE,y:r*TILE};
  });
});

// Rewards keep the tile's normal collision and appearance. A concealed cache
// replaces a brick's break action, even for a fully powered hero.
function stock(b,i) {
  b.rewards = {};
  function box(c,kind,r=6,hidden=false) {
    const key=r+':'+c;
    if (!'.BC'.includes(b.map[r][c]) || b.rewards[key]) throw Error(b.name+' reward overlap '+key);
    b.set(c,r,hidden?'B':'?');
    b.rewards[key]={kind,hidden,c,r,id:b.name+'@'+key};
  }
  function cache(c,kind,r=6) { box(c,kind,r,true); }
  if(i===0){
    box(7,'wing'); box(97,'wing'); box(51,'life'); cache(155,'life');
    cache(19,'coins'); b.row(6,113,'?').row(6,162,'C?');
    b.e('walker',53).e('shell',162);
    b.pillar(38,1);
  }else if(i===1){
    box(7,'wing'); box(114,'wing'); box(41,'life'); cache(149,'life',5);
    cache(63,'coins',5); b.row(6,85,'?').row(6,155,'?');
    b.e('walker',51).e('walker',156);
    b.plat(94,95,8);
  }else if(i===2){
    box(7,'wing'); box(115,'wing',4); box(46,'life',3); cache(160,'life',4);
    cache(25,'coins',2); b.row(6,11,'?').row(3,77,'B').row(6,169,'?');
    b.e('walker',168);
    b.plat(54,55,9).plat(125,126,9);
  }else if(i===3){
    box(13,'wing'); box(90,'wing'); box(40,'life'); cache(102,'life');
    cache(16,'coins'); b.row(6,56,'?').e('walker',49);
  }else{
    const last=b.goal ? b.goal-12 : b.arena.start-7;
    box(6,'wing'); box(97,'wing');
    box([46,69,45,70][i%4],'life');
    cache(7+(i%2)*3,'coins');
    // Alternate the hiding place between the last ridge and a group of bricks.
    const secret=last-(i%2?3:28);
    cache(secret,'life');
    const supply=last-50;
    box(supply,'wing');
    b.set(43,6,'?').set(last-5,6,'?');
    if(b.map[6][secret+1]==='.') b.set(secret+1,6,'B');
    const extra=[
      [44,164],[91],[44],[140,190],
      [44,213],[92,188],[45,189],[92,236],
      [44,237],[92,260],[45,236],[44,261]
    ][i-4];
    extra.forEach((c,j)=>b.e(j===0?'walker':(b.world===4?'fox':'shell'),c));
  }
}
LEVELS.forEach(stock);

// Replace the mining route with a submerged city. Gaps alternate above and below reefs.
function lagoon(){
  const b=new Builder('2-2',181,'under',440);
  b.title='水没都市';b.sea=true;b.mid=80;b.goal=161;b.world=2;
  b.ground(0,180).fill(0,160,0,0,'X');
  for(const [x,w,h,top] of [[22,4,5,0],[31,3,4,1],[40,5,4,0],[52,4,5,1],[64,5,5,0],
    [72,3,4,1],[92,2,5,1],[102,5,4,0],[117,3,5,1],[128,3,5,0],[139,5,4,1],[151,3,5,0]]){
    if(top)b.fill(x,x+w-1,1,h,'X');else b.pillar(x,h,'S',w);
    b.coins(x,x+w-1,top?8:3);
  }
  b.row(6,7,'B?C').row(6,47,'?').row(6,83,'?').row(6,135,'?');
  b.e('fin',13,7).e('jelly',18,4).e('whale',30,6).e('calf',32,7).e('calf',34,6)
    .e('fin',44,2).e('jelly',57,6).e('fin',61,3).e('fin',73,7)
    .e('jelly',90,5).e('whale',100,3).e('calf',102,2).e('calf',104,3)
    .e('jelly',112,5).e('fin',120,7).e('fin',127,3).e('jelly',136,4)
    .e('whale',142,7).e('calf',144,6).e('calf',146,7).e('fin',154,2);
  b.pipes=[16,86].map((c,j)=>{b.fill(c,c+1,8,9,'W');return {c,r:8,base:10,entry:!j,x:(c+1)*TILE,y:8*TILE}});
  b.rewards={};
  for(const [c,kind,hidden] of [[10,'coins',true],[37,'life',false],[123,'life',true]]){
    b.set(c,6,hidden?'B':'?');b.rewards['6:'+c]={kind,hidden,c,r:6,id:b.name+'@6:'+c};
  }
  return b;
}
LEVELS[5]=lagoon();
export function heartRate(lives) {
  if (lives <= 1) return 0.78;
  if (lives === 2) return 0.30;
  if (lives === 3) return 0.09;
  return 0.012;
}

function bridge(b,c,n,r){
  b.gap(c,c+n-1);
  for(let i=0;i<n;i++){
    b.set(c+i,r,'=');
    b.bridges.push({c:c+i,r});
  }
}
LEVELS.forEach((b,i)=>{
  b.bridges=[];b.wind=0;
  if(i<4)b.title=['はじまりの街','地底回廊','空中庭園','鋼鉄の砦'][i];
  if(b.sea)return;
  const add=(type,c,r=9)=>b.e(type,c,r);
  const press=(...cols)=>cols.forEach(c=>add('press',c,2));
  const air=(...cols)=>cols.forEach((c,n)=>add('owl',c,4+n%3));
  // Shift action into the jumping lane, with a clear arc at floor level.
  for(const bar of b.bars){
    const reach=Math.ceil(((10-bar.r-.5)*TILE-72)/40)+1;
    bar.len=Math.max(bar.len,Math.min(12,reach));
  }
  if(i===0){add('bug',31);add('spring',157);bridge(b,55,3,9)}
  if(i===1){press(25,58,139);add('wheel',159);bridge(b,89,5,9)}
  if(i===2){air(30,57,87,128,166);bridge(b,49,6,7)}
  if(i===3){press(24,69,101);bridge(b,75,7,9)}
  if(i<4)return;
  // Each route gets a signature hazard in addition to its authored platforms.
  const route=routes[i-4][2];
  [...route].forEach((key,j)=>{
    const x=24+j*24;
    if(key==='L' && [6,8,11,13,15].includes(i)){
      b.lifts=b.lifts.filter(l=>l.c!==x+5);
      b.fill(x+4,x+17,7,11,'.');
      bridge(b,x+4,14,9);
    }
    if(key==='D' && i>=8)bridge(b,x+14,3+b.world-2,9);
    if(key==='B' && i>=9)press(x+10);
    if(key==='A' && i>=6)air(x+17);
  });
  const ground=b.ents.filter(e=>e.r===9&&e.type!=='wasp');
  ground.forEach((e,n)=>{
    if(n%3===0)e.type=['wheel','bug','spring','titan'][i%4];
    else if(n%3===1 && i>=8)e.type='bug';
  });
  switch(i){
    case 4: bridge(b,28,2,9);add('wheel',92);add('spring',159);break;
    case 6: air(38,77,112,151,182);b.wind=72;break;
    case 7: press(18,71,141,192);break;
    case 8: b.wind=155;air(16,61,102,165,204,233);break;
    case 9: b.dark=true;press(17,89,116,188,231);break;
    case 10: air(37,86,143,189,229);b.wind=-85;break;
    case 11: press(19,67,118,190,221);b.dark=true;break;
    case 12: air(40,76,125,181,236);press(117,164);break;
    case 13: b.wind=202;air(17,60,94,138,176,212,249);break;
    case 14:
      // Keep the ridge guard patrolling above the checkpoint.
      for(const e of b.ents)if(e.c===103 && e.type==='shell')e.type='bug';
      press(18,45,69,117,164,190,213,236);b.dark=true;break;
    case 15: press(19,69,118,164,214,235);air(60,136,197,248);break;
  }
});
