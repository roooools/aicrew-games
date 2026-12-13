// Source rectangles, with the gutters removed. Local coordinates face left.
const cells=[
 [12,11,270,297],[335,61,274,240],[646,10,243,302],[946,53,307,244],
 [22,322,280,302],[326,380,300,198],[630,334,307,281],[960,334,280,282],
 [15,630,280,304],[317,658,310,270],[637,625,268,310],[945,635,292,290],
 [5,972,302,258],[329,954,280,273],[638,944,273,290],[949,965,298,266]
];
function part(c,img,n,x,y,w,h,a=0,u=.5,v=.5){
  c.save();c.translate(x,y);c.rotate(a);
  c.drawImage(img,...cells[n],-w*u,-h*v,w,h);c.restore();
}
export function machine(c,img,e,x,y){
  const t=e.t, p=e.phase||0, step=Math.sin(p), up=Math.abs(step);
  c.save(); c.translate(x,y);c.scale(e.vx>0?-1:1,e.state==='dead'?.23:1);
  const draw=(...args)=>part(c,img,...args);
  if(e.type==='fox'){
    const bob=up*5, rush=e.rush>0;
    draw(3,22,-45-bob,55,38,.18*Math.sin(p-.8)+(rush?.34:0),.05,.8);
    const leg=(x,s)=>draw(2,x,-32-bob,27,38+ bob, .5*s,.68,.16);
    leg(-19,-step);leg(20,step);
    draw(1,0,-44-bob,63,46,.06*step);
    draw(0,-31,-61-bob+(rush?8:0),56,57,.08*Math.sin(p+.5)-(rush?.2:0));
    leg(-17,step);leg(19,-step);
  }else if(e.type==='wasp'){
    const flap=Math.sin(t*38);
    draw(6,10,-37,53,49,flap*.7-.35,.09,.9);
    draw(7,7,-25,28,26,.25*Math.sin(t*8),.9,.35);
    draw(5,15,-35,67,45,.11*Math.sin(t*6));
    draw(4,-23,-43,50,56,.09*Math.sin(t*6-.5));
    draw(6,6,-42,55,50,flap*.74+.16,.09,.9);
    draw(7,0,-24,26,29,.25*Math.sin(t*8-.9),.9,.35);
  }else{
    const bend=e.wind>0?Math.sin((.38-e.wind)*7)*15:13*Math.sin((e.impact||0)*Math.PI/.16);
    const dy=bend-4*up, air=!e.onGround;
    const leg=(x,s)=>draw(10,x,-43+dy,40,49-dy-(air?7:0),air?s*.42:s*.34,.57,.12);
    leg(-15,-step);
    draw(11,-26,-77+dy,44,53,air?1.35:step*.45,.82,.22);
    draw(9,0,-66+dy,79,68,.06*step);
    draw(8,-12,-107+dy,62,65,.06*Math.sin(t*6));
    leg(17,step);
    draw(11,29,-81+dy,56,62,air?-.7:-step*.55,.8,.23);
  }
  c.restore();
}
export function spectator(c,img,x,y,t,id,near){
  c.save();c.translate(x,y+Math.sin(t*3+id)*7-(near?12:0));
  c.rotate(Math.sin(t*(near?10:2))*(near?.15:.05));
  c.fillStyle='#66fff0';c.beginPath();c.ellipse(0,36,9,4+Math.sin(t*14)*2,0,0,7);c.fill();
  part(c,img,12+id,0,0,72,66);
  c.restore();
}
// Each moving region is clipped in source pixels. Keep a small overlap at the joint.
export function oldBot(c,img,e,x,y,dir){
  const boss=e.type==='boss', air=e.type==='hopper';
  const h=boss?280:air?100:e.type==='walker'?92:98, k=h/img.height;
  const p=e.phase||0, s=Math.sin(p), bob=Math.abs(s)*(boss?9:5);
  c.save(); c.translate(x,y);c.scale(dir>0?-k:k,k);c.translate(-img.width/2,-img.height);
  function limb(l,t,r,b,px,py,a,dy=0){
    c.save();c.translate(px,py+dy);c.rotate(a);c.translate(-px,-py);
    c.drawImage(img,l,t,r-l,b-t,l,t,r-l,b-t);c.restore();
  }
  if(air){
    const tilt=Math.max(-.14,Math.min(.14,e.vy/9000));
    c.translate(156,150);c.rotate(tilt);c.translate(-156,-150);
    limb(0,65,317,232,0,0,0);
    limb(0,0,145,66,104,65,.07*Math.sin(e.t*40));
    limb(145,0,317,66,225,65,-.08*Math.sin(e.t*40));
  }else{
    const cut=boss?417:e.type==='walker'?170:163;
    const split=boss?318:e.type==='walker'?122:161;
    const angle=boss?.15:.27;
    for(const side of [-1,1]){
      const l=side<0?0:split,r=side<0?split:img.width;
      limb(l,cut-5,r,img.height,(l+r)/2,cut,angle*s*side,-Math.max(0,side*Math.cos(p))*(boss?18:9));
    }
    const recoil=boss?Math.max(0,1-(e.recoil??1)*6):0;
    const compression=boss?Math.sin((e.impact||0)*Math.PI/.2)*17:0;
    limb(0,0,img.width,cut+4,img.width/2,cut,.025*s+recoil*.06,compression-bob);
  }
  c.restore();
}
export function tube(c,a,cam,t){
  const x=a.x-cam,y=a.y,h=a.base*96-y;
  if(x< -110||x>2030)return;
  c.save(); c.translate(x,y);
  const g=c.createLinearGradient(-96,0,96,0);
  const colors=a.entry?['#083446','#009591','#92fff3','#14cbc4','#066a79','#102641']:['#491e24','#b4571a','#fff2a3','#ffb62d','#ac4c15','#402133'];
  [0,.13,.28,.38,.83,1].forEach((n,i)=>g.addColorStop(n,colors[i]));
  function casing(x,y,w,h){
    c.fillStyle=g;c.strokeStyle='#0a1427';c.lineWidth=7;c.beginPath();c.roundRect(x,y,w,h,9);c.fill();c.stroke();
    c.fillStyle='#ffffff88';c.fillRect(x+6,y+4,w-12,5);
    c.fillStyle='#05152d77';c.fillRect(x+5,y+h-11,w-10,8);
  }
  casing(-84,23,168,h-24); casing(-94,3,188,53);
  c.fillStyle='#092335';c.beginPath();c.roundRect(-57,73,114,85,15);c.fill();
  c.fillStyle=a.entry?'#89fff2':'#ffe38b';c.textAlign='center';c.font='900 24px sans-serif';
  c.fillText(a.entry?'WARP':'OUT',0,143);
  c.strokeStyle=c.fillStyle;c.lineWidth=7;c.lineJoin='round';
  c.translate(0,99+Math.sin(t*5)*4);c.scale(1,a.entry?1:-1);
  c.beginPath();c.moveTo(-19,-7);c.lineTo(0,7);c.lineTo(19,-7);c.stroke();c.restore();
}
