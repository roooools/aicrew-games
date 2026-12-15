import {BUG,orders,crossOrigin,bugsHit} from './bakery-orders.js?v=twenty14';
import { audible, toggleAudio, playMusic, finishMusic, sound } from './bakery-audio.js?v=retry14';
import { COLS, ROWS, COLORS, makeBoard, getCells, fits, rotatePiece, landing, gravity, groupsToClear } from './oyatsu-rules.js?v=orders';

import { forecast,showGuide,createAlbum,stampBook } from './bakery-guide.js?v=1.1.0';

const $=id=>document.getElementById(id);
const boardCanvas=$('board'), preview=$('preview');
const ctx=boardCanvas.getContext('2d'), previewCtx=preview.getContext('2d');
const TILE=56, LOCK=480, HEAT_MAX=15;
function audioLabel(){
  $('audio').textContent=audible?'音 ON':'音 OFF';
  $('audio').setAttribute('aria-pressed',String(audible));
}
$('audio').addEventListener('click',()=>{toggleAudio();audioLabel();});audioLabel();
const art='assets/bakery/';
async function image(file){const im=new Image();im.src=art+file;await im.decode();return im;}
const [pictures,crumbSheets]=await Promise.all([
  Promise.all([1,2,3,4,5].map(n=>image(n===4?'donut-cycles.png':'front-'+n+'.png'))),
  Promise.all([1,2,3,4].map(n=>image('crumb-motion-'+n+'.webp')))
]);
pictures.push(await image("kogemushi.png"));
const faceTiles=pictures.map(im=>{
  const tile=document.createElement('canvas');tile.width=tile.height=256;
  const brush=tile.getContext('2d');brush.shadowColor='#060909bc';brush.shadowBlur=6;brush.shadowOffsetY=5;
  brush.drawImage(im,0,0,256,250);return tile;
});
const starSheet=await image("sara-stars.png");
const [glass,flareImage]=await Promise.all([image('moon-glass.webp'),image('sugar-flare.webp')]);
const plate=document.createElement('canvas');
plate.width=COLS*TILE*2;plate.height=ROWS*TILE*2;
const pc=plate.getContext('2d');
// Soften the static backdrop once. Keep the sprites and light effects sharp.
pc.save();
if('filter' in pc){
  pc.filter='blur(7px)';
  pc.drawImage(glass,-20,-20,plate.width+40,plate.height+40);
}else{
  const small=document.createElement('canvas');
  small.width=64;small.height=104;
  small.getContext('2d').drawImage(glass,0,0,64,104);
  pc.drawImage(small,0,0,plate.width,plate.height);
}
pc.restore();
const depth=pc.createLinearGradient(0,0,plate.width,plate.height);
depth.addColorStop(0,'#09172c29');depth.addColorStop(.65,'#101d3620');depth.addColorStop(1,'#18112d33');
pc.fillStyle=depth;pc.fillRect(0,0,plate.width,plate.height);
pc.fillStyle='#fff3ce08';for(let i=0;i<COLS;i+=2)pc.fillRect(i*TILE*2,0,TILE*2,plate.height);
await document.fonts.load('18px Bakery');
const breads=['丸パン','クロワッサン','三つ編みパン'];
const bakeGoal=150;
let angle=0,targetAngle=0,plunge=0;
let turns=0, pops=[], drops=[], banner='', bannerLeft=0, viewX=0, viewY=0;
const reserve=new URLSearchParams(location.search).get('order')==='reserve';
const progressKey='sara-oyatsu-progress';
let stage=reserve?1:0,stageScore=0;
if(!reserve){
  try{
    const saved=JSON.parse(localStorage.getItem(progressKey));
    if(Number.isInteger(saved?.stage)&&saved.stage>0&&saved.stage<orders.length&&Number.isSafeInteger(saved.score)&&saved.score>=0){
      stage=saved.stage;
      stageScore=saved.score;
    }
  }catch{}
}
// Practice starts from zero and never writes the story checkpoint or overall score.
let practice=false,story={stage,score:stageScore};
const stamps=createAlbum(orders.length,stage,reserve);
const updateBook=stampBook(stamps,orders,index=>{
  practice=true; stage=index;stageScore=0;outcome='';start();
});
$('openBook').hidden=reserve;
$('openBook').disabled=false;
function returnToStory(){
  if(!practice)return;
  practice=false;stage=story.stage;stageScore=story.score;outcome='';start();
}
$('backRun').onclick=returnToStory;
$('resumeStory').onclick=returnToStory;
let moves=orders[stage].limit,peak=0,queueIndex=0,outcome='',beams=[];
const ingredientNames=["","メロン","クロワッサン","お米","ドーナツ","さら"];
let delivered=[];
let placed=0, bonusTaken=false;
let noticeLeft=0;
function goals(){
  const order=orders[stage];
  const total=order.cols.flat().filter(c=>c===BUG).length;
  const bugs=board.flat().filter(c=>c===BUG).length;
  const list=[{name:'こげむし',icon:BUG,done:bugs===0,remaining:'あと'+bugs+'匹',
    task:'こげむしを'+total+'匹すべて消す',progress:(total-bugs)+'/'+total,label:'虫があと'+bugs+'匹'}];
  if(order.chain>1){
    list.push({name:order.chain+'連鎖',done:peak>=order.chain,remaining:'最大'+peak+'連鎖',
      task:order.chain+'連鎖以上を1回つくる',progress:order.chain+'連鎖',label:order.chain+'連鎖をねらおう'});
  }
  for(const [color,target] of order.recipeGoals||[]){
    const count=delivered[color]||0;
    const name=color===5?'さらちゃん':ingredientNames[color];
    const unit=color===5?'人':'個';
    const remaining='あと'+Math.max(0,target-count)+unit;
    list.push({name,icon:color,done:count>=target,remaining,label:name+remaining,
      task:name+'を合計'+target+unit+'消す',progress:Math.min(count,target)+'/'+target});
  }
  return list;
}
function goalRow(goal,compact=false){
  const row=document.createElement('span');
  row.className='goal'+(goal.done?' done':'');
  if(goal.icon&&!(compact&&goal.done&&goal.icon===BUG)){
    const icon=document.createElement('img');
    icon.src=pictures[goal.icon-1].src;
    icon.alt='';
    row.append(icon);
  }else if(!compact){
    const chain=document.createElement('span');
    chain.className='symbol';
    chain.textContent='連鎖';
    row.append(chain);
  }
  const text=compact?(goal.done&&goal.icon===BUG?'虫':goal.progress):goal.task;
  row.append(text);
  row.setAttribute('aria-label',goal.task+'、'+(goal.done?'達成':goal.remaining));
  return row;
}
function showBrief(){
  const order=orders[stage];
  $('briefTitle').textContent=(practice?'練習　':'')+'第'+(stage+1)+'面のクリア条件';
  $('briefRule').textContent=order.limit+'手以内に、次の目標をすべて達成';
  $('briefGoals').replaceChildren(...goals().map(g=>goalRow(g)));
  $('briefTip').textContent=order.firstCatchBonus?'1手目で虫を消すと、もう1手もらえるよ。':
    order.chain>1?'消えたあとに落ちてきた顔が続けて消えると連鎖！':'同じ顔を5つつなげると、となりの虫も消えるよ。';
  $('brief').hidden=false;
}
function objective(){
  const order=orders[stage],list=goals();
  const completed=list.filter(g=>g.done).length;
  $('stageLabel').textContent='第'+(stage+1)+'面 / '+orders.length+'　クリア条件 '+completed+'/'+list.length+' 達成';
  $('hint').textContent=order.hint;
  $('orderName').textContent='第'+(stage+1)+'面　'+order.name;
  $('moves').textContent=moves+'手';
  $('chainGoal').replaceChildren(...list.map(g=>goalRow(g,true)));
  if(paused){
    $('pauseGoals').replaceChildren(...list.map(g=>{
      const row=goalRow(g);
      if(!g.done){
        const remaining=document.createElement('b');
        remaining.textContent=g.remaining;
        row.append(remaining);
      }
      return row;
    }));
  }
  return completed===list.length;
}
function finish(result){
  outcome=result;mode='over';active=null;
  const won=result==='clear',last=stage===orders.length-1;
  finishMusic(won);
  cancelInput();
  $('notice').hidden=true;
  $('brief').hidden=true;
  nextColors=[];drawPreview();
  $('cover').dataset.result=won?'clear':'miss';
  $('resultStage').hidden=false;
  $('resultStage').textContent='第'+(stage+1)+'面　'+orders[stage].name;
  $('report').hidden=false;
  $('report').replaceChildren();
  for(const goal of goals()){
    const row=document.createElement('div');
    const name=document.createElement('span');
    const state=document.createElement('b');
    name.textContent=goal.task;
    state.textContent=goal.done?'達成！':goal.remaining;
    if(!goal.done)state.className='missing';
    row.append(name,state);
    $('report').append(row);
  }
  if(won&&!reserve){
    stamps.award(stage,placed,peak);
  }
  if(won&&!reserve&&!practice){
    story=last?{stage:0,score:0}:{stage:stage+1,score};
    try{
      if(last)localStorage.removeItem(progressKey);
      else localStorage.setItem(progressKey,JSON.stringify({stage:stage+1,score}));
    }catch{}
  }
  updateBook(won?stage:-1);
  $('coverTitle').textContent=won?(practice?'練習クリア！':last?'全20面クリア！':'ステージクリア！'):'ざんねん、失敗！';
  $('coverText').textContent=won?placed+'手で達成　最大'+peak+'連鎖　合計'+score+'点':
    (result==='limit'?'手数がなくなったよ':'おやつが上まで積み上がったよ');
  $('backRun').hidden=!practice;
  $('backRun').textContent='本編の第'+(story.stage+1)+'面へ';
  $('retryOrder').hidden=practice||!(won&&orders[stage].firstCatchBonus);
  $('start').textContent=won?(last?'最初から遊ぶ':'第'+(stage+2)+'面へ'):'第'+(stage+1)+'面をもう一度';
  if(practice)$('start').textContent='もう一度練習する';
  $('cover').hidden=false;$('cover').scrollTop=0;updateControls();
}
function updateBakery(){
  const count=Math.floor(score/bakeGoal), heat=score%bakeGoal, type=count%3;
  $('loaf').src=art+'bread-'+type+'-'+Math.floor(heat/50)+'.png';
  $('loaf').alt=breads[type]+'　焼きたて'+count+'個';
}
let previousPiece=null,plan;
function settleBoard(){
  previousPiece=null;
  drops=[];
  for(let x=0;x<COLS;x++){let target=ROWS-1;for(let y=ROWS-1;y>=0;y--)if(board[y][x]){
    if(target!==y)drops.push({x,y:target,dist:target-y,age:0});
    target--;
  }}
  gravity(board);
}
function burst(cells,multiplier,event="pop"){
  const matched=cells.filter(c=>board[c.y][c.x]>0&&board[c.y][c.x]!==BUG);
  if(!matched.length)return;
  if(event==='pop'){
    const origin=crossOrigin(matched),targets=bugsHit(board,matched,origin,multiplier);
    beams.push({...origin,age:0,chain:multiplier,targets});
    cells=[...matched,...targets];peak=Math.max(peak,multiplier);
  }else cells=matched;
  const earnedMove=orders[stage].firstCatchBonus&&placed===1&&!bonusTaken&&cells.some(c=>board[c.y][c.x]===BUG);
  if(earnedMove){moves+=orders[stage].firstCatchBonus;bonusTaken=true;}
  const food=new Set();let points=0,special=false;
  for(const {x,y} of cells){const color=board[y][x];if(!color)continue;
    const tier=Math.min(4,multiplier);
    pops.push({x,y,color,tier,age:0,life:color===BUG?530:color===5?990:1050});
    if(color===BUG){board[y][x]=0;continue;}
    if(event==='pop')delivered[color]++;
    if(color!==5)food.add(color);
    special ||= color===5;points+=(color===5?100:10)*multiplier;board[y][x]=0;
  }
  const progress=goals();
  const lastBug=event==='pop'&&cells.length>matched.length&&progress[0].done;
  if(lastBug){
    noticeLeft=1800;
  }
  const finished=Math.floor((score+points)/bakeGoal)-Math.floor(score/bakeGoal);
  sound(event,multiplier,special,finished>0&&!lastBug,[...food],event==='pop'&&(moves===0||progress.every(g=>g.done)));
  updateScore(points);
  banner=(multiplier>1?multiplier+'連鎖！ ':'')+(special?'さらちゃん！ ':'')+'+'+points;
  bannerLeft=850;
  show([earnedMove?'初手ボーナス ＋1手':'',multiplier+'連鎖',special?'さらちゃんボーナス':'',finished?finished+'個 焼き上がり！':'',points+'点'].filter(Boolean).join('　'));
}
let board=makeBoard(), bag=[], active=null, nextColors=[];
let mode='ready', paused=false, fall=0, grounded=0, adjustments=0, wait=0;
let score=0,best=loadBest(), cleared=0,charge=0,chain=0, flashing=[];
$('best').textContent=best;

function loadBest(){
  try { const n=Number(localStorage.getItem('sara-oyatsu-best')); return Number.isSafeInteger(n)&&n>0?n:0; }
  catch { return 0; }
}
function updateScore(points){
  score+=points;
  if(!practice&&score>best){
    best=score;
    try{localStorage.setItem('sara-oyatsu-best',String(best));}catch{}
  }
  $('score').textContent=score;$('best').textContent=best;updateBakery();
}
function show(text){$('message').textContent=text;}
function updateControls(){
  if(mode!=='ready'){
    const complete=objective();
    document.querySelector('.next').hidden=complete||moves<=1||mode==='over';
  }
  $('heat').style.setProperty('--fill',Math.min(100,100*charge/HEAT_MAX)+'%');
  $('furnace').disabled=paused||mode!=='fall'||charge<HEAT_MAX||!board[ROWS-1].some(color=>color>0&&color!==BUG);
  $('pause').disabled=mode==='ready'||mode==='over';
  $('rackLabel').textContent=$('furnace').disabled?Math.floor(score/bakeGoal)+'個':'焼く';
  $('menu').hidden=!paused;
  $('game').inert=paused||mode==='ready'||mode==='over';
  document.body.dataset.mode=paused?'paused':mode;
}
function takeColor(){
  if(!bag.length){
    bag=Array.from({length:COLORS*4},(_,i)=>i%COLORS+1);
    for(let i=bag.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [bag[i],bag[j]]=[bag[j],bag[i]];
    }
  }
  return bag.pop();
}
function recipe(){
  const fixed=orders[stage].pairs[queueIndex++];turns++;
  return fixed||[takeColor(),turns%3===1?5:takeColor()];
}
function start(){
  delete $('cover').dataset.result;
  $('report').hidden=true;
  $('resultStage').hidden=true;
  $('notice').hidden=true;
  noticeLeft=0;
  $('fromStart').hidden=true;
  playMusic(true,true);
  $('game').toggleAttribute('data-practice',practice);
  $('resumeStory').hidden=!practice;
  if(outcome==='clear'&&!practice){
    stage=(stage+1)%orders.length;stageScore=stage?score:0;
  }
  const o=orders[stage];outcome='';delivered=Array(6).fill(0);placed=0;bonusTaken=false;$('retryOrder').hidden=true;queueIndex=0;peak=0;moves=o.limit;beams=[];
  bag=[];board=makeBoard();score=stageScore;cleared=0;chain=0;charge=0;flashing=[];paused=false;
  turns=0;pops=[];drops=[];bannerLeft=0;
  o.cols.forEach((column,x)=>column.forEach((v,i)=>board[ROWS-1-i][x]=v));
  nextColors=recipe();updateScore(0);objective();
  $('cover').hidden=true;show(o.hint);
  $('openBook').classList.remove('awarded');
  spawn();showBrief();boardCanvas.focus({preventScroll:true});
}
function spawn(){
  angle=0;targetAngle=0;
  active={x:Math.floor(COLS/2)-1,y:0,turn:0,colors:nextColors};
  viewX=active.x;viewY=active.y;nextColors=recipe();chain=0;fall=grounded=adjustments=0;mode='fall';
  if(!fits(board,active)){
    finish('full');return;
  }
  drawPreview();updateControls();
}
function shift(dx,dy){
  const candidate={...active,x:active.x+dx,y:active.y+dy};
  if(!fits(board,candidate)) return false;
  active=candidate;
  if(dy){grounded=0;adjustments=0;}
  else adjustLock();
  return true;
}
function adjustLock(){
  if(grounded>0&&adjustments<8){grounded=0;adjustments++;}
}
function lock(){
  $('notice').hidden=true;
  noticeLeft=0;
  cancelInput();
  placed++;moves--;objective();
  sound("land");
  for(const p of getCells(active))board[p.y][p.x]=p.color;
  active=null;settleBoard();
  mode='settle';wait=220;updateControls();
}
function resolve(){
  flashing=groupsToClear(board);
  if(!flashing.length){
    if(objective())finish('clear');
    else if(moves<=0)finish('limit');
    else {
      if(noticeLeft>0&&$('notice').hidden){
        const pending=goals().filter(goal=>!goal.done);
        $('notice').textContent='虫退治 完了！\n'+pending.map(g=>g.label).join('　');
        $('notice').hidden=false;
      }
      spawn();
    }
    return;
  }
  chain++;mode='flash';wait=260;updateControls();
}
function clearFlashing(){
  cleared+=flashing.length;charge=Math.min(HEAT_MAX,charge+flashing.length);
  const flashingSara=flashing.some(p=>board[p.y][p.x]===5);
  burst(flashing,chain);flashing=[];mode='burst';wait=flashingSara?840:390+Math.min(4,chain)*60;updateControls();
}
function burn(){
  if($('furnace').disabled)return;
  burst(board[ROWS-1].map((_,x)=>({x,y:ROWS-1})),1,"oven");charge=0;
  settleBoard();show('いちばん下を やいた！ '+banner);fall=grounded=0;updateControls();
}

function command(action){
  if($('album').open)return;
  if(action==='pause'){
    if(mode==='ready'||mode==='over')return;
    cancelInput();
    paused=!paused;playMusic(!paused);
    if(paused)show('ひとやすみ中。');
    else show('つづきから！');
    updateControls();
    if(!paused)boardCanvas.focus({preventScroll:true});
    return;
  }
  if(action==='start'){
    if(mode==='ready'||mode==='over')start();
    return;
  }
  if(paused||mode!=='fall')return;
  $('brief').hidden=true;
  if(action==='left'||action==='right'){if(shift(action==='left'?-1:1,0))sound('move');}
  else if(action==='soft'){shift(0,1);fall=0;}
  else if(action==='rotate'){
    const turned=rotatePiece(board,active);
    if(turned!==active){active=turned;targetAngle+=Math.PI/2;adjustLock();sound("turn");}
  } else if(action==='drop'){
    cancelInput();
    active=landing(board,active);
    mode='drop';plunge=0;updateControls();
  }
  else if(action==='burn')burn();
}
function fallInterval(){return Math.max(420,1020-Math.floor(cleared/24)*55);}
function advance(dt){
  if(!$('brief').hidden)return;
  if(paused||mode==='ready'||mode==='over')return;
  if(!$('notice').hidden){
    noticeLeft-=dt;
    if(noticeLeft<=0)$('notice').hidden=true;
  }
  for(const beam of beams)beam.age+=dt;beams=beams.filter(b=>b.age<860);
  for(const p of pops)p.age+=dt; pops=pops.filter(p=>p.age<p.life);
  for(const d of drops)d.age+=dt; drops=drops.filter(d=>d.age<200);
  bannerLeft=Math.max(0,bannerLeft-dt);
  if(active)angle+=(targetAngle-angle)*(1-Math.exp(-dt/38));
  if(mode==='drop'){
    plunge+=dt;
    const progress=Math.min(1,plunge/115);
    viewY+=(active.y-viewY)*progress*progress;
    viewX=active.x;
    if(progress===1)lock();
    return;
  }
  if(active){const blend=1-Math.exp(-dt/45);viewX+=(active.x-viewX)*blend;const interval=fallInterval();const phase=fits(board,{...active,y:active.y+1})?Math.min(1,fall/interval):0;viewY+=(active.y+phase-viewY)*blend;}
  if(mode==='burst'){wait-=dt;if(wait<=0){settleBoard();mode='settle';wait=220;updateControls();}return;}
  if(mode==='settle'||mode==='flash'){
    wait-=dt;
    if(wait<=0){if(mode==='flash')clearFlashing();else resolve();}
    return;
  }
  if(!fits(board,{...active,y:active.y+1})){
    grounded+=dt;
    if(grounded>=LOCK)lock();
    return;
  }
  grounded=0;fall+=dt;
  const interval=fallInterval();
  if(fall>=interval){shift(0,1);fall-=interval;}
}
function tile(context,x,y,color,size,{ghost=false,flash=0}={}){
  if(!color)return;
  context.save();context.globalAlpha=ghost?.32:1;
  if(!ghost&&context===ctx){
    const shadow=ctx.createRadialGradient(x+size*.5,y+size*.79,0,x+size*.5,y+size*.79,size*.51);
    shadow.addColorStop(0,'#020912b0');shadow.addColorStop(1,'#02091200');
    ctx.fillStyle=shadow;ctx.fillRect(x,y+size*.3,size,size);
  }
  const im=faceTiles[color-1],scale=Math.min(size*.97/im.width,size*.95/im.height);
  const w=im.width*scale*(1+.20*flash),h=im.height*scale*(1-.27*flash);
  context.drawImage(im,x+(size-w)/2,y+(size-h)/2,w,h);
  context.restore();
}
function drawPreview(){
  previewCtx.clearRect(0,0,112,56);
  if(!nextColors.length){
    preview.removeAttribute('aria-label');
    return;
  }
  if(moves<=1)return;
  preview.setAttribute('aria-label','次のペア　'+nextColors.map(color=>ingredientNames[color]).join('、'));
  nextColors.forEach((color,i)=>tile(previewCtx,i*56,0,color,56));
}
const candyLight=['','#ceff86','#ffd78e','#a0ebff','#ffaace','#ffdc70'];
function glint(cx,cy,r,spin){
  ctx.save();ctx.translate(cx,cy);ctx.rotate(spin);
  ctx.beginPath();ctx.moveTo(0,-r);ctx.quadraticCurveTo(r*.12,-r*.12,r,0);
  ctx.quadraticCurveTo(r*.12,r*.12,0,r);ctx.quadraticCurveTo(-r*.12,r*.12,-r,0);
  ctx.quadraticCurveTo(-r*.12,-r*.12,0,-r);ctx.fill();ctx.restore();
}
function drawPop(p){
  const t=Math.min(1,p.age/p.life),x=(p.x+.5)*TILE,y=(p.y+.5)*TILE;
  ctx.save();
  if(p.color===5){
    // One unbroken silhouette, with a soft luminous afterimage.
    const squash=Math.sin(Math.PI*Math.min(1,t/.17));
    const up=Math.max(0,(t-.15)/.85);
    const height=TILE*(.62*Math.sin(Math.PI*Math.min(1,up*1.45))+.7*up);
    const fade=1-Math.min(1,Math.max(0,(t-.53)/.47));
    const cy=y-Math.min(height,Math.max(0,y-TILE*.42));
    const size=TILE*(1+.19*Math.sin(Math.PI*up)-.63*up**3);
    const glow=ctx.createRadialGradient(x,cy,0,x,cy,TILE*(.65+.55*t));
    glow.addColorStop(0,'rgba(255,223,150,.70)');glow.addColorStop(1,'rgba(255,216,128,0)');
    ctx.globalAlpha=fade*Math.sin(Math.PI*t);ctx.fillStyle=glow;ctx.fillRect(x-70,cy-70,140,140);
    ctx.globalAlpha=fade;ctx.translate(x,cy);ctx.scale(1+.19*squash,1-.21*squash+.13*Math.sin(Math.PI*up));
    ctx.drawImage(pictures[4],-size/2,-size/2,size,size);
    ctx.restore();return;
  }
  if(p.color===BUG){
    const delay=.10;
    if(t<delay){ctx.drawImage(pictures[5],x-TILE/2,y-TILE/2,TILE,TILE);ctx.restore();return;}
    const u=(t-delay)/(1-delay);
    ctx.translate(x+(x<COLS*TILE/2?1:-1)*TILE*.9*u,y-TILE*1.6*u);ctx.rotate(Math.sin(u*24)*.22);ctx.globalAlpha=1-u;
    const span=TILE*(1-.48*u);ctx.drawImage(pictures[5],-span/2,-span/2,span,span);ctx.restore();return;
  }
  const frame=Math.min(62,Math.floor(p.age*60/1000)),size=TILE*(p.color===4?2.19:2.12);
  ctx.drawImage(crumbSheets[p.color-1],frame%8*160,Math.floor(frame/8)*160,160,160,x-size/2,y-size/2,size,size);
  if(p.tier>1 && t>.18){
    const v=(t-.18)/.82;
    ctx.fillStyle=candyLight[p.color];ctx.globalAlpha=Math.sin(Math.PI*v)*(1-v);
    for(let i=0;i<(p.tier-1)*5;i++){
      const a=i*2.399+p.x*.3+p.y*.21,dist=TILE*(.32+(p.tier*.27+i%3*.08)*(1-(1-v)**2));
      const dx=x+Math.cos(a)*dist,dy=y+Math.sin(a)*dist-TILE*(.3*v-.5*v*v);
      if(p.tier>=3)glint(dx,dy,3*(1-v)+.8,a+v*3);
      else ctx.fillRect(dx,dy,2.7*(1-v),2.2*(1-v));
    }
    if(p.tier===4 && v>.2){
      const f=Math.min(47,Math.floor((v-.2)*60));ctx.globalAlpha=.65;const span=TILE*2.5;
      ctx.drawImage(starSheet,f%8*192,Math.floor(f/8)*192,192,192,x-span/2,y-span/2,span,span);
    }
  }
  ctx.restore();
}

// Reuse the optical core and bloom texture for the four arms of every burst.
const rayColors=['','255,201,112','92,228,255','255,135,214','255,202,77'];
const rayTextures=rayColors.map((rgb,index)=>{
  if(!index)return null;
  const tex=document.createElement('canvas');tex.width=256;tex.height=88;
  const b=tex.getContext('2d'),g=b.createLinearGradient(0,0,0,88);
  for(const [pos,alpha] of [[0,0],[.21,.04],[.38,.18],[.46,.6],[.5,1],[.54,.6],[.62,.18],[.79,.04],[1,0]])
    g.addColorStop(pos,'rgba('+rgb+','+alpha+')');
  b.fillStyle=g;b.fillRect(0,0,256,88);
  const tail=b.createLinearGradient(0,0,256,0);tail.addColorStop(0,'#fff');tail.addColorStop(.87,'#fff');tail.addColorStop(1,'transparent');
  b.globalCompositeOperation='destination-in';b.fillStyle=tail;b.fillRect(0,0,256,88);return tex;
});
function flareAt(x,y,size,alpha,stretch=1){
  if(size<=0||alpha<=0)return;
  ctx.globalAlpha=Math.min(1,alpha);
  ctx.drawImage(flareImage,x-size*.5*stretch,y-size*.5,size*stretch,size);
}
function drawCross(beam){
  const t=beam.age/860, tier=Math.min(4,beam.chain);
  if(t>=1)return;
  const x=(beam.x+.5)*TILE,y=(beam.y+.5)*TILE;
  const launch=Math.max(0,(t-.11)/.32);
  const travel=1-(1-Math.min(1,launch))**2;
  const tail=Math.max(0,(t-.46)/.54),energy=1-tail;
  ctx.save();ctx.globalCompositeOperation='screen';ctx.translate(x,y);
  // Four tapered rays with hot moving tips; the off-axis filaments peel away in the wake.
  for(let arm=0;arm<4;arm++){
    const reach=[COLS*TILE-x,ROWS*TILE-y,x,y][arm];
    const dist=(tier===1?Math.min(105,reach):reach)*travel;
    ctx.save();ctx.rotate(arm*Math.PI/2);
    if(dist>1){
      const envelope=(17+tier*7)*energy*(1+.24*Math.sin(travel*Math.PI));
      ctx.globalAlpha=energy*.84;ctx.drawImage(rayTextures[tier],0,-envelope*1.7,dist,envelope*3.4);
      const core=ctx.createLinearGradient(0,0,dist,0);
      core.addColorStop(0,'#ffffe4');core.addColorStop(.84,'rgba('+rayColors[tier]+',.94)');core.addColorStop(1,'#ffffff');
      ctx.fillStyle=core;ctx.beginPath();ctx.moveTo(0,-(2+tier)*energy);ctx.lineTo(dist,0);ctx.lineTo(0,(2+tier)*energy);ctx.fill();
      for(let j=0;j<2+tier;j++){
        const dir=j%2?1:-1,offset=dir*(3+j*2)*energy;
        ctx.globalAlpha=.50*energy;ctx.strokeStyle=j%2?'#ffe49a':'#b0f5ff';ctx.lineWidth=.85;
        ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(dist*.24,offset*3,dist*.67,-offset*1.3,dist,0);ctx.stroke();
      }
      flareAt(dist,0,(34+tier*11)*energy,.96*energy,1.4);
      for(let i=0;i<4+tier*3;i++){
        const path=(i*.618034+arm*.15+t*.55)%1;
        const jitter=Math.sin(i*7+arm)*Math.sin(path*Math.PI)*(6+15*t);
        ctx.fillStyle=i%2?'#fff9ce':'rgb('+rayColors[tier]+')';ctx.globalAlpha=energy*(.3+.7*Math.sin(path*Math.PI));
        glint(dist*path,jitter,(1.4+2.5*(i%3)/2)*energy,0);
      }
    }
    ctx.restore();
  }
  const beat=Math.sin(Math.PI*Math.min(1,t/.48));
  flareAt(0,0,(50+(65+tier*18)*beat)*energy,energy*.98);
  for(const target of beam.targets){
    const hit=Math.max(0,(t-.29)/.71);
    const k=Math.sin(Math.PI*Math.min(1,hit*2.4));
    flareAt((target.x-beam.x)*TILE,(target.y-beam.y)*TILE,100*k,k);
  }
  ctx.restore();
}

function draw(){
  ctx.drawImage(plate,0,0,COLS*TILE,ROWS*TILE);
  for(let x=0;x<COLS;x++){
    for(let y=0;y<ROWS;y++){
      const d=drops.find(p=>p.x===x&&p.y===y);
      const dy=d?d.dist*(1-(d.age/200)**2):0;
      const flash=flashing.some(p=>p.x===x&&p.y===y)?Math.sin(Math.PI*(1-wait/260)):0;
      tile(ctx,x*TILE,(y-dy)*TILE,board[y][x],TILE,{flash});
    }
  }
  if(active){
    // Pieces are replaced, never mutated, by movement, rotation and drops.
    if(previousPiece!==active){
      plan=forecast(board,active);previousPiece=active;
    }
    for(const p of plan.pair)tile(ctx,p.x*TILE,p.y*TILE,p.color,TILE,{ghost:true});
    if(mode==='fall'&&!paused&&$('brief').hidden)showGuide(ctx,TILE,plan,viewY);
    tile(ctx,viewX*TILE,viewY*TILE,active.colors[0],TILE);
    tile(ctx,(viewX-Math.sin(angle))*TILE,(viewY+Math.cos(angle))*TILE,active.colors[1],TILE);
  }
  for(const p of pops)drawPop(p);
  for(const beam of beams)drawCross(beam);
  if(bannerLeft>0&&!active){
    ctx.save();ctx.globalAlpha=Math.min(1,bannerLeft/160);ctx.font='bold 31px Bakery';ctx.textAlign='center';ctx.lineWidth=5;ctx.strokeStyle='#472b1e';ctx.fillStyle='#ffdf8a';
    ctx.strokeText(banner,224,75);ctx.fillText(banner,224,75);ctx.restore();
  }
}
$('retryOrder').addEventListener('click',()=>{
  if(mode==='over'&&outcome==='clear'){outcome='retry';start();}
});
$('start').addEventListener('click',()=>{
  if(mode==='ready'&&matchMedia('(pointer: coarse)').matches&&!navigator.standalone)enterFull();
  command('start');
});
$('begin').addEventListener('click',()=>{
  $('brief').hidden=true;
  boardCanvas.focus({preventScroll:true});
});
$('goalDetails').addEventListener('click',()=>command('pause'));
$('pause').addEventListener('click',()=>command('pause'));
$('furnace').addEventListener('click',()=>command('burn'));
let contact=null;
function cancelInput(){
  if(!contact)return;
  clearTimeout(contact.timer);
  contact.el.classList.remove('pressed');
  contact=null;
}
function beginInput(event){
  if(contact||mode!=='fall'||paused||event.button!==0)return;
  const el=event.currentTarget;
  const action=el.dataset.action;
  event.preventDefault();
  el.setPointerCapture(event.pointerId);
  const finger={el,id:event.pointerId};
  contact=finger;
  el.classList.add('pressed');
  command(action);
  if(action==='left'||action==='right'){
    function repeat(){
      if(contact!==finger)return;
      command(action);
      finger.timer=setTimeout(repeat,105);
    }
    finger.timer=setTimeout(repeat,250);
  }
}
for(const el of document.querySelectorAll('[data-action]')){
  el.addEventListener('pointerdown',beginInput);
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    el.addEventListener(type,event=>{if(event.pointerId===contact?.id)cancelInput();});
  }
  el.addEventListener('contextmenu',event=>event.preventDefault());
  el.addEventListener('click',event=>{
    if(event.detail===0)command(el.dataset.action);
  });
}
function pauseAway(){
  cancelInput();
  if(!paused&&mode!=='ready'&&mode!=='over'&&$('brief').hidden)command('pause');
}
window.addEventListener('blur',pauseAway);
window.addEventListener('pagehide',pauseAway);
$('resume').addEventListener('click',()=>command('pause'));
const root=document.documentElement;
function enterFull(){
  if(!document.fullscreenEnabled||!root.requestFullscreen||document.fullscreenElement)return;
  root.requestFullscreen({navigationUI:'hide'}).catch(()=>{});
}
$('full').hidden=!document.fullscreenEnabled;
$('full').addEventListener('click',()=>{
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  else enterFull();
});
document.addEventListener('fullscreenchange',()=>{
  $('full').textContent=document.fullscreenElement?'全画面を終了':'全画面';
});
const keyboard={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'rotate',ArrowDown:'soft',Space:'drop',KeyX:'burn',KeyP:'pause',Escape:'pause',Enter:'start'};
document.addEventListener('keydown',event=>{
  if($('album').open)return;
  let action=keyboard[event.code];
  if(event.target instanceof HTMLAnchorElement||!action||event.metaKey||event.ctrlKey||event.altKey||(event.target instanceof HTMLButtonElement&&['Enter','Space'].includes(event.code)))return;
  if((mode==='ready'||mode==='over')&&event.code==='Space')action='start';
  event.preventDefault();
  if(!event.repeat||['left','right','soft'].includes(action))command(action);
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)pauseAway();
});
function sizeSurface(canvas,context,w,h){
  const pixelWidth=Math.max(w,Math.round(canvas.clientWidth*Math.min(3,window.devicePixelRatio||1)));
  const pixelHeight=Math.round(pixelWidth*h/w);
  if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){
    canvas.width=pixelWidth;canvas.height=pixelHeight;context.setTransform(pixelWidth/w,0,0,pixelHeight/h,0,0);
    context.imageSmoothingQuality='high';
  }
}
const resize=new ResizeObserver(()=>{
  sizeSurface(boardCanvas,ctx,COLS*TILE,ROWS*TILE);sizeSurface(preview,previewCtx,112,56);drawPreview();
});
resize.observe(boardCanvas);resize.observe(preview);
let last=performance.now();
function loop(now){
  advance(Math.min(80,Math.max(0,now-last)));last=now;draw();
  requestAnimationFrame(loop);
}
if(stage>0&&!reserve){
  $('start').textContent='第'+(stage+1)+'面からつづける';
  $('fromStart').hidden=false;
  $('fromStart').addEventListener('click',()=>{
    stage=0;stageScore=0;
    $('start').click();
  });
}
if(reserve){
  $('coverTitle').textContent=orders[stage].name;$('coverText').textContent=orders[stage].hint;

}
updateBakery();updateControls();$('start').disabled=false;requestAnimationFrame(loop);
