import {ROWS,getCells,landing,gravity,groupsToClear} from './oyatsu-rules.js?v=orders';
import {crossOrigin,bugsHit} from './bakery-orders.js?v=twenty14';

// Simulate the first clear on a copy. In a horizontal pair each piece can fall farther.
export function forecast(board,piece){
  const copy=board.map(row=>row.slice());
  const pair=getCells(landing(board,piece));
  const split=pair[0].x!==pair[1].x;
  for(const p of pair){
    if(split)while(p.y<ROWS-1&&!copy[p.y+1][p.x])p.y++;
    copy[p.y][p.x]=p.color;
  }
  gravity(copy);
  const group=groupsToClear(copy);
  const bugs=group.length?bugsHit(copy,group,crossOrigin(group),1):[];
  return {pair,group,bugs};
}

const key='sara-oyatsu-stamps-v1';
export function createAlbum(length,cleared,practiceOnly=false){
  let saved,canSave=!practiceOnly;
  if(!practiceOnly){
    try{saved=JSON.parse(localStorage.getItem(key));}
    catch(error){if(error.name!=='SyntaxError')canSave=false;}
  }
  const valid=n=>Number.isSafeInteger(n)&&n>0;
  // Old saves prove which orders were filled but don't contain individual records.
  const records=Array.from({length},(_,i)=>{
    const entry=Array.isArray(saved)?saved[i]:null;
    if(valid(entry?.moves)&&valid(entry?.chain))return {moves:entry.moves,chain:entry.chain};
    return entry===true||i<cleared ? true : null;
  });
  function persist(){
    if(!canSave)return;
    try{localStorage.setItem(key,JSON.stringify(records));}
    catch{canSave=false;}
  }
  if(cleared>0&&!practiceOnly&&records.some((v,i)=>i<cleared&&v&&!saved?.[i]))persist();
  return {
    records,
    get count(){return records.filter(Boolean).length;},
    get saved(){return canSave;},
    award(index,moves,chain){
      if(practiceOnly)return;
      const prior=records[index];
      records[index]={moves:Math.min(prior?.moves??moves,moves),chain:Math.max(prior?.chain??chain,chain)};
      persist();
    }
  };
}

export function showGuide(ctx,size,plan,fromY){
  ctx.save();
  for(const col of new Set(plan.pair.map(v=>v.x))){
    const row=Math.min(...plan.pair.filter(p=>p.x===col).map(p=>p.y));
    const x=(col+.5)*size,y1=(fromY+1)*size,y2=row*size;
    if(y2-y1<size)continue;
    const light=ctx.createLinearGradient(0,y1,0,y2);
    light.addColorStop(0,'#ffe4a000');light.addColorStop(1,'#ffe4a01d');
    ctx.fillStyle=light;ctx.fillRect(x-size/2,y1,size,y2-y1+size*.47);
    ctx.fillStyle='#fff0bc75';
    for(let y=y2-10;y>y1+10;y-=20){
      ctx.beginPath();ctx.arc(x,y,1.7,0,Math.PI*2);ctx.fill();
    }
  }
  for(const {x,y} of plan.pair){
    ctx.beginPath();ctx.arc((x+.5)*size,(y+.5)*size,size*.45,0,Math.PI*2);
    ctx.setLineDash([6,5]);ctx.strokeStyle='#fff3dcce';ctx.lineWidth=2;ctx.stroke();
  }
  ctx.setLineDash([]);ctx.lineJoin='round';
  for(const {x,y} of plan.group.concat(plan.bugs)){
    const cx=(x+.5)*size,cy=(y+.5)*size;
    ctx.beginPath();ctx.arc(cx,cy,size*.46,0,Math.PI*2);
    ctx.strokeStyle='#673217c9';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle='#ffda66';ctx.lineWidth=3;ctx.stroke();
    ctx.fillStyle='#fff4b613';ctx.fill();
    ctx.save();ctx.translate(cx+17,cy-17);
    ctx.beginPath();ctx.moveTo(0,-8);ctx.quadraticCurveTo(1,-1,7,0);ctx.quadraticCurveTo(1,1,0,8);
    ctx.quadraticCurveTo(-1,1,-7,0);ctx.quadraticCurveTo(-1,-1,0,-8);
    ctx.fillStyle='#fff8c1';ctx.strokeStyle='#ca8318';ctx.lineWidth=2;ctx.stroke();ctx.fill();ctx.restore();
  }
  ctx.restore();
}

export function stampBook(album,orders,replay){
  const el=id=>document.getElementById(id);
  const book=el('album'),list=el('stamps'),launch=el('openBook');
  const bread=i=>'assets/bakery/bread-'+(i%3)+'-2.png';
  let selected=-1;
  function refresh(index=-1){
    el('stampTotal').textContent=album.count+' / '+orders.length;
    el('stampImage').src=bread(index<0?Math.max(0,album.count-1):index);
    el('stampProgress').value=album.count;
    launch.classList.toggle('awarded',index>=0);
    el('stampCaption').textContent=index<0?'パンのスタンプ帳':album.count===orders.length?'スタンプ帳 完成！':'スタンプ帳を見る';
  }
  function select(i){
    const rec=album.records[i];
    if(!rec)return;
    selected=i;
    for(const [n,button] of [...list.children].entries())button.setAttribute('aria-pressed',String(n===i));
    el('orderDetail').textContent='第'+(i+1)+'面　'+orders[i].name;
    el('orderStats').textContent=rec===true?'クリア済み　遊ぶと記録が付くよ':'最少 '+rec.moves+'手　／　最大 '+rec.chain+'連鎖';
    el('playAgain').hidden=false;
  }
  launch.onclick=()=>{
    selected=-1;list.replaceChildren();
    el('orderDetail').textContent=album.count?'集めたパンを選んでね':'クリアするとパンがもらえるよ';
    el('orderStats').textContent=album.count?'遊び直しても、本編の続きは残るよ':'まずは第1面に挑戦！';
    el('playAgain').hidden=true;
    el('storageNote').hidden=album.saved;
    el('stampCount').textContent=album.count+' / '+orders.length;
    album.records.forEach((rec,i)=>{
      const b=document.createElement('button');b.disabled=!rec;
      b.setAttribute('aria-label','第'+(i+1)+'面 '+orders[i].name+(rec?' クリア済み':' 未クリア'));
      if(rec){
        const icon=document.createElement('img');icon.src=bread(i);icon.alt='';b.append(icon);
        b.onclick=()=>select(i);
      }
      const n=document.createElement('span');n.textContent=i+1;b.append(n);list.append(b);
    });
    if(album.count)select(album.records.map(Boolean).lastIndexOf(true));
    book.showModal();book.scrollTop=0;
  };
  el('closeBook').onclick=()=>book.close();
  el('playAgain').onclick=()=>{
    if(selected===-1||!album.records[selected])return;
    book.close();replay(selected);
  };
  refresh();
  return refresh;
}
