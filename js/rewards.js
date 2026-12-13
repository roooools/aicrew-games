// Local icon coordinates are -50..50, shared by boxes, pickups and HUD.
const feathers = [
  new Path2D('M-28 19 Q-28 -7 -8 -15 L46 -41 Q45 -19 28 -10 L-12 9 Z'),
  new Path2D('M-21 12 L35 -12 Q30 7 16 11 L-16 23 Z'),
  new Path2D('M-17 22 L20 12 Q13 32 -16 33 Z')
];
const heart = new Path2D('M0 41 L-35 8 C-60 -18 -26 -53 0 -27 C26 -53 60 -18 35 8 Z');
export function emblem(ctx, kind, x, y, size) {
  ctx.save();
  ctx.translate(x,y); ctx.scale(size/100,size/100);
  ctx.lineJoin='round'; ctx.lineCap='round';
  const paint=(path,color)=>{
    ctx.strokeStyle='#071a38'; ctx.lineWidth=8; ctx.stroke(path);
    ctx.fillStyle=color; ctx.fill(path);
  };
  if(kind==='wing'){
    for(const j of [2,1,0])paint(feathers[j],['#f5ffff','#9bf5ff','#3db8ff'][j]);
    const hub=new Path2D();hub.arc(-25,20,16,0,Math.PI*2);paint(hub,'#ffbc2a');
    ctx.fillStyle='#fff7c3';ctx.beginPath();ctx.arc(-29,15,6,0,Math.PI*2);ctx.fill();
  }else{
    const red=ctx.createLinearGradient(0,-32,0,34);
    red.addColorStop(0,'#ff8189');red.addColorStop(.44,'#ff345e');red.addColorStop(1,'#bd114b');
    paint(heart,red);
    ctx.fillStyle='#fff';ctx.fillRect(-17,-6,34,11);ctx.fillRect(-5.5,-17,11,34);
  }
  ctx.restore();
}
