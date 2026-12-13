// Detached plates. Rectangles are in native source pixels, joints in local coordinates.
const rects=[
[6,60,304,236],[320,47,322,252],[697,16,205,296],[990,27,235,285],
[15,342,293,271],[311,397,317,140],[630,394,309,173],[944,426,309,122],
[1,662,309,273],[315,699,317,166],[710,631,189,310],[960,650,292,283],
[0,972,312,198],[313,1040,316,170],[630,1022,312,171],[944,950,308,301],
[0,8,315,305],[318,40,312,266],[656,12,243,300],[944,40,308,253],
[0,390,310,164],[311,331,320,272],[633,420,304,99],[952,332,302,285],
[10,623,300,317],[313,638,318,294],[688,621,205,318],[975,634,239,305],
[65,942,199,307],[316,943,270,306],[623,944,314,305],[940,941,314,312],
[19,10,286,289],[380,29,201,264],[648,21,276,277],[943,25,305,253],
[1,325,313,265],[393,363,150,228],[612,332,339,252],[1037,314,129,312],
[1,633,358,293],[387,632,180,302],[625,630,316,225],[1016,650,165,281],
[8,957,340,287],[370,1013,243,207],[627,941,314,306],[967,981,273,271]
];
export const names=['ボルトバイソン','リーフクラブ','蒼翼ファルク','エクリプス・コング'];
export const specs={fin:[93,72],owl:[85,83],bug:[109,102],jelly:[91,114],press:[155,123],spring:[92,111],whale:[154,103],calf:[62,46],wheel:[85,108]};
const sin=Math.sin,cos=Math.cos;
export function paint(c,I,e,x,y,world){
  c.save(); c.translate(x,y);c.scale(e.face|| (e.vx>0?-1:1),e.state==='dead'?.18:1);
  const t=e.t,p=e.phase||0,s=sin(p),b=Math.abs(s),k=e.windup||0;
  function part(i,x,y,w,h,a=0,u=.5,v=.5){
    c.save();c.translate(x,y);c.rotate(a);c.drawImage(i<16?I.forge:i<32?I.orbit:I.scouts,...rects[i],-u*w,-v*h,w,h);c.restore();
  }
  function joint(x,y,a,fn){c.save();c.translate(x,y);c.rotate(a);fn();c.restore()}
  if(e.type==='boss'){
    const squash=(e.impact||0)*.52+k*.075;
    c.scale(1+squash*.25,1-squash);
    const q=sin(3*t)*3;
    if(world===1){
      const leg=(x,f)=>{
        const a=.39*sin(f),lift=22*Math.max(0,cos(f));
        joint(x,-98-lift,a,()=>{part(2,0,0,58,82,-.15,.65,.19);
          part(3,-14,44,61,63,-a+.13*cos(f),.7,.18)});
      };
      leg(-64,p+Math.PI);leg(66,p);
      part(5,88,-123,102,46,.35*sin(p-.9),.04,.5);
      part(6,78,-175,100,50,-.22+.05*s);
      part(1,7,-136-6*b,210,150,.035*s);
      leg(62,p+Math.PI);leg(-52,p);
      part(4,-43,-119-b*6,97,93,.12*s);
      part(0,-105,-145-5*b+21*k,158,128,-.07+.05*s-.23*k);
    }else if(world===2){
      for(let i=0;i<6;i++){
        const side=i<3?-1:1, f=p+i*2.53, a=side*.25*sin(f);
        const reach=44+24*(i%3);
        joint(side*reach,-73-15*Math.max(0,cos(f)),a,()=>{
          part(9,0,0,92,46,side<0?-.3:.3);
          part(10,side*33,3,48,76,-side*.24-a,.65,.11);
        });
      }
      const claw=(side)=>{
        const open=.09+.14*(1+sin(t*5))+k*.36;
        joint(side*77,-111+q,side*(.1+.14*sin(p)),()=>{
          c.scale(-side,1);part(14,-26,0,85,51);part(11,0,0,60,60);
          part(13,-62,2,100,49,-open,.86,.32);part(12,-62,-3,107,67,open,.86,.7);
        });
      };
      claw(1);part(8,0,-131+q,201,158);claw(-1);part(15,62,-112+q,69,69);
    }else if(world===3){
      const flap=sin(t*7.5),tail=.21*sin(t*4);
      const wing=(f)=>{
        joint(30,-128,-.34+f*.63,()=>{
          part(20,0,0,102,53,0,.22,.5);
          part(21,71,0,158,108,.32*sin(t*7.5-.7),.1,.46);
          for(let i=0;i<3;i++)part(22,68,3,124-i*9,29,.3*i+f*.11,.1,.5);
        });
      };
      wing(-flap);part(19,50,-82,128,82,tail,.12,.5);
      for(const a of [-1,1])part(18,a*29,-63,54,69,.25*a+tail,.56,.11);
      part(17,2,-105,158,136);part(16,-60,-160+q,134,121,-.11+k*.24);
      wing(flap);part(23,39,-125,69,69,.08*flap);
    }else{
      part(31,37,-156,261,261,t*.63);
      for(const a of [-1,1]){
        const lift=Math.max(0,a*cos(p))*23;
        part(28,a*44,-87-lift,64,96,a*s*.27);
        part(29,a*49-10+a*17*s,-42-lift,84,87,-a*.1*s);
      }
      const arm=(a)=>{
        joint(a*82,-176+q,a*.18+.22*s-k*(a<0?-1.85:1.85),()=>{
          part(26,0,0,90,119,0,.5,.2);
          part(27,0,77,101,112,.21*sin(p-.6),.57,.12);
          part(30,0,-5,109,102,.13*s);
        });
      };
      arm(-1);part(25,0,-153+q,204,166,.034*s);part(24,-43,-225+q,132,130,-.06-.15*k);arm(1);
    }
    const top=-e.h/(1-squash);
    c.fillStyle='#0c182c';c.fillRect(-23,top+25,46,world===3?58:32);
    c.fillStyle='#56dbf2';c.fillRect(-12,top+29,24,world===3?43:18);
    part(7,0,top+15,world===4?164:136,40);
  }else switch(e.type){
    case 'fin':part(33,31,-34,52,69,.31*sin(t*14),.1,.5);part(32,-6,-40,82,82);break;
    case 'owl':{
      const f=sin(t*11);
      part(35,-6,-48,78,77,-1.8-.55*f,.1,.72);part(34,-5,-43,83,82);
      part(35,19,-47,83,69,.45+.85*f,.1,.73);break;
    }
    case 'bug':
      for(let i=0;i<6;i++)part(37,(i%3-1)*29,-38-7*Math.max(0,cos(p+i*3)),31,45,.41*sin(p+i*3),.68,.19);
      part(36,0,-67-4*b,117,89,.04*s);break;
    case 'jelly':
      for(let i=-2;i<=2;i++)part(39,13*i,-69,22,64,.18*i+.21*sin(5*t+i),.54,.05);
      part(38,0,-87,110+8*sin(t*5),77-6*sin(t*5));break;
    case 'press':
      part(41,0,-e.y,76,Math.max(0,e.y-96),0,.5,0);part(40,0,-60,163,124);
      if(e.warn>0){c.fillStyle='#ff512e';c.shadowColor='#ff3300';c.shadowBlur=24;c.beginPath();c.arc(0,-65,12+4*sin(38*t),0,7);c.fill()}break;
    case 'spring':{
      const h=e.onGround?32+12*sin(t*8):49;
      part(43,0,-h/2,43,h);part(42,0,-h-29,99,74,.07*s);break;
    }
    case 'whale':part(44,0,-55,151,112,.08*sin(4*t));break;
    case 'calf':part(45,0,-24,63,51,.17*sin(6*t));break;
    case 'wheel':part(46,0,-69-3*b,93,91,.09*s);part(47,4,-29,59,59,-p*.64);break;
  }
  c.restore();
}
