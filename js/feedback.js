// World-space cues and HUD. Read-only with respect to the simulation.
import { emblem } from './rewards.js';

const lowMotion = matchMedia('(prefers-reduced-motion: reduce)');
const ink = '#07172e', aqua = '#63f7ec', gold = '#ffce50';
const font = 'system-ui, "Hiragino Sans", sans-serif';
const tau = Math.PI * 2;
function path(c,points,color,edge,width=4){
  c.beginPath();
  for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.closePath();
  if(color){c.fillStyle=color;c.fill()}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
}
function label(c,text,x,y,size,color,align='left',max=1800){
  c.textAlign=align; c.font='900 '+size+'px '+font; c.fillStyle=color;
  c.fillText(text,x,y,max);
}
function band(c,y,h,a,b){
  const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,a);g.addColorStop(1,b);
  return g;
}
function chevron(c,x,y,r,color){
  path(c,[x-r,y-r,x-r*.26,y-r,x+r*.6,y,x-r*.26,y+r,x-r,y+r,x-r*.16,y],color);
}
// Reserve the actual screen space occupied by the mute/fullscreen buttons.
export function hudWidth(canvasRect){
  let right=canvasRect.right;
  for(const id of ['mute','fs','bp']){
    const box=document.getElementById(id)?.getBoundingClientRect();
    if(box?.width && box.bottom>canvasRect.top)right=Math.min(right,box.left);
  }
  return canvasRect.width ? Math.min(1872,Math.max(1080,(right-canvasRect.left-6)*1920/canvasRect.width)) : 1650;
}

export function meters(c,g,p,l,d,width,coin,tile){
  c.save();
  c.lineJoin='round';
  c.fillStyle=band(c,0,104,'#0b213df5','#07162ad9');c.fillRect(0,0,1920,98);
  c.fillStyle='#356482'; c.fillRect(0,96,1920,3);
  c.scale(width/1800,1);
  path(c,[0,0,19,0,19,70,0,94],aqua);
  label(c,'SCORE',45,62,30,'#78eadd');
  label(c,String(g.score).padStart(6,'0'),166,65,48,'#fff','left',244);
  if(coin)c.drawImage(coin,442,21,56,56);
  else {c.fillStyle=gold;c.beginPath();c.arc(470,48,20,0,tau);c.fill()}
  label(c,'×'+String(g.coins).padStart(2,'0'),506,65,43,'#ffe291');
  // Central plate with a marker for the level's actual checkpoint.
  path(c,[650,0,1144,0,1104,96,610,96],'#123756');
  path(c,[649,0,658,0,618,96,609,96],aqua);
  path(c,[1135,0,1144,0,1104,96,1095,96],aqua);
  label(c,'STAGE',844,49,30,'#86fff5','right');
  label(c,d.name,873,51,46,'#fff');
  if(l && g.scene==='play'){
    const start=d.start+.5,end=d.goal??d.end;
    const position=col=>684+386*Math.max(0,Math.min(1,(col-start)/(end-start)));
    const here=position(p.x/tile);
    c.fillStyle='#041527';c.fillRect(682,66,390,13);
    c.fillStyle='#527995';c.fillRect(684,69,386,7);
    c.fillStyle=aqua;c.fillRect(684,69,here-684,7);
    if(d.mid){
      const m=position(d.mid);
      path(c,[m,60,m+12,72,m,84,m-12,72],gold,ink,3);
    }
    c.fillStyle='#fff';c.beginPath();c.arc(here,72,9,0,tau);c.fill();
    c.fillRect(1068,63,5,17);
  }
  label(c,'TIME',1212,62,30,'#9dd6f1');
  label(c,g.scene==='play'?String(Math.max(0,g.time)).padStart(3,'0'):'---',1313,65,47,'#fff');
  if(p.wing && g.scene==='play'&&!d.sea){
    c.save();if(!p.airJumps&&!p.onGround)c.globalAlpha=.38;
    emblem(c,'wing',1492,50,74);c.restore();
  }
  emblem(c,'life',1587,49,56);
  label(c,'×'+g.lives,1630,65,46,'#fff','left',150);
  c.restore();
}

export function bossMeter(c,b,name){
  const hp=Math.max(0,b.hp);
  c.save();
  c.translate(960,109);
  path(c,[-411,0,411,0,379,107,-379,107],'#07152bf0','#48728b',3);
  path(c,[-409,0,-391,0,-359,107,-377,107],'#ff8556');
  path(c,[409,0,391,0,359,107,377,107],'#ff8556');
  label(c,name,-330,47,36,'#fff','left',465);
  label(c,'HP  '+hp+' / '+b.maxHp,329,46,32,'#ffcc9f','right');
  const pitch=660/b.maxHp;
  const fill=band(c,63,26,'#ffaf54','#ff4c3c');
  for(let j=0;j<b.maxHp;j++){
    const x=-330+j*pitch;
    path(c,[x+6,63,x+pitch-1,63,x+pitch-7,89,x,89],j<hp?fill:'#304057');
  }
  c.restore();
}

// The line follows the boss's real aim. It is never a damage zone.
export function telegraph(c,b,world,cam){
  if(!b || b.state!=='walk')return;
  const remaining=world===2||world===3?b.shootT:b.hopT;
  const k=b.windup||0, dir=-b.face;
  const landing=world===4&&!b.onGround&&b.vy>0;
  if(!landing && (k<=0 || remaining>1))return;
  c.save();
  c.translate(b.x-cam,b.y);
  c.scale(dir,1);
  const warm='#ff9f41', pale='#fff2a0';
  function lane(x,y,len,strength,heavy){
    const a=heavy?19:10;
    const grad=c.createLinearGradient(x,y,x+len,y);
    grad.addColorStop(0,'#ff5c2190');grad.addColorStop(1,'#ff6b1d00');
    c.fillStyle=grad;c.fillRect(x,y-a,len,a*2);
    c.strokeStyle='#ffb348';c.lineWidth=heavy?5:3;
    c.setLineDash([24,14]);c.beginPath();c.moveTo(x,y);c.lineTo(x+len*.87,y);c.stroke();c.setLineDash([]);
    for(let i=0;i<3;i++){
      const dx=x+33+i*(heavy?55:44)+(lowMotion.matches?0:strength*54);
      c.save(); c.translate(dx,y); c.scale(heavy?1:.78,heavy?1:.78);
      path(c,[-21,-29,-4,-29,21,0,-4,29,-21,29,2,0],i===0?pale:warm,'#6b2618',4);
      c.restore();
    }
  }
  c.globalAlpha=landing?1:Math.min(1,.38+k*1.25);
  if(world===1)lane(156,-56,545,k,true);
  if(world===2){
    lane(160,-163,552,k,false);
    lane(160,-70,729,k,false);
  }
  if(world===3){
    // Match the sine flight on the first fixed step which will emit the pulse.
    const t=b.combatTime+Math.ceil(remaining*60)/60;
    const fireY=960-123*(1-Math.cos(t*2.8))-70;
    lane(133,fireY-b.y,705,k,false);
  }
  if(world===4){
    if(landing){
      c.translate(0,960-b.y-43);
      for(let side=0;side<2;side++){lane(118,0,620,.5,false);c.scale(-1,1)}
    }else{
      for(const side of [-1,1]){
        c.save();c.translate(side*186,-133);c.rotate(-Math.PI/2);
        for(let j=0;j<3;j++)chevron(c,j*42+(lowMotion.matches?0:k*30),0,24,j===2?pale:warm);
        c.restore();
      }
    }
  }
  c.restore();
}

// Short effects use the simulation clock; no random numbers, timers, or physics changes.
export function impulse(l,kind,x,y,life=.32){
  if(lowMotion.matches)return;
  if(l.fx.length<100)l.fx.push({k:'accent',kind,x,y,t:0,life});
}
export function drawImpulse(c,f,x,k){
  const t=1-(1-k)**2;
  c.save();c.translate(x,f.y);c.globalAlpha=1-k*k;
  if(f.kind==='takeoff'||f.kind==='land'){
    const jump=f.kind==='takeoff',w=jump?75:131;
    c.lineWidth=3+8*(1-t);c.strokeStyle=jump?'#fffaba':'#95fff8';
    c.beginPath();c.ellipse(0,-3,19+w*t,3+14*t,0,0,tau);c.stroke();
    for(const sign of [-1,1]){
      c.save();c.scale(sign,1);
      for(let i=0;i<5;i++){
        const dx=23+t*(42+19*i),y=-6-(i%3+1)*(jump?18:24)*t*(1-k*.86);
        path(c,[dx-21,y+4,dx+13,y-9,dx+4,y+3],i%2?'#fff':jump?gold:aqua);
      }
      c.restore();
    }
  }else{
    const size=f.kind==='coin'?67:113;
    c.strokeStyle=f.kind==='coin'?gold:'#fff4a8';c.lineWidth=9-7*k;
    c.beginPath();c.arc(0,0,13+t*size*.65,0,tau);c.stroke();
    for(let i=0;i<8;i++){
      c.rotate(tau/8);
      const d=(.35+t)*size*(i%2?.7:1);
      path(c,[d-33*(1-k),0,d,-8*(1-k),d+17*(1-k),0,d,8*(1-k)],i%2?gold:'#fff');
    }
  }
  c.restore();
}
export function speedTrail(c,p,cam,sea,time){
  if(lowMotion.matches||p.dead||p.goal||p.freeze>0||p.warp||p.star>0||p.skid)return;
  const speed=Math.abs(p.vx);
  const amount=Math.max(0,Math.min(1,(speed-(sea?475:566))/(sea?175:300)));
  if(!amount)return;
  c.save();c.translate(p.x-cam,p.y);c.scale(-Math.sign(p.vx),1);
  c.globalAlpha=.88*amount;
  if(sea){
    for(let i=0;i<10;i++){
      const t=(i*.39+time*1.4)%1;
      c.globalAlpha=(1-t)*amount;c.strokeStyle='#cdffff';c.lineWidth=3;
      c.beginPath();c.arc(34+145*t,-(i%3)*30-14-64*t,4+(i%4)*3,0,tau);c.stroke();
    }
  }else{
    const h=p.form==='small'?1:1.32;
    for(let i=0;i<5;i++){
      const phase=(time*3+i*.43)%1;
      const y=-(24+i*21)*h, x=24+phase*50;
      const w=(i===2?211:i%2?162:107)*amount*(1-.37*phase);
      path(c,[x,y-8,x+w,y+2,x,y+6],i===2?'#fff7b2':'#43e9f3','#135f8a77',3);
      path(c,[x,y-4,x+w*.8,y+1,x,y+2],'#fff');
    }
  }
  c.restore();
}

export function checkpoint(c,age){
  c.save();c.translate(960,216);
  if(!lowMotion.matches){
    c.globalAlpha=Math.min(1,age*7,(1.65-age)*5);
    c.translate(0,Math.max(0,1-age*7)*-25);
  }
  path(c,[-238,-39,238,-39,204,39,-204,39],ink,aqua,4);
  for(const i of [-1,1]){
    c.save();c.scale(-i,1);chevron(c,-173,0,19,aqua);chevron(c,-197,0,19,aqua);c.restore();
  }
  label(c,'中間地点 通過',0,14,39,'#fff','center');
  c.restore();
}
