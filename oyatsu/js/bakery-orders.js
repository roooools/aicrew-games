// Columns are stored bottom first, just as they appear after gravity.
export const BUG=6;
export const orders=[
  {name:'朝のメロンパン',limit:11,chain:1,recipeGoals:[[2,5]],hint:'虫を追い払ったら、クロワッサンを5個つなげて朝の注文を仕上げよう。',
   cols:[[6],[1],[1],[],[1],[1],[6],[]],pairs:[[5,1],[2,3],[4,2],[1,5],[2,3],[2,2],[4,3],[2,1],[2,4],[3,2],[2,1]]},
  {name:'最後の取り置き',limit:2,chain:1,firstCatchBonus:1,
   hint:'虫は2匹。初手で虫を取れば＋1手。2連鎖なら十字光が遠くまで届くよ。',
   cols:[[6],[2,2,2,1,1,1],[2,1],[],[],[6],[1,1],[1,1]],pairs:[[3,1],[5,2],[2,1],[4,1]]},
  {name:'メロンパン十個の予約',limit:16,chain:1,recipeGoals:[[1,10]],hint:'注文はメロン10個。左右の虫のそばで5個ずつそろえると、仕込みと虫退治を一緒に進められるよ。',
   cols:[[6],[],[],[3],[5],[],[],[6]],pairs:[[1,2],[3,1],[4,2],[1,4],[2,1],[1,3],[2,5],[1,3],[4,1],[1,2],[3,1],[2,4],[1,3],[1,1],[1,2],[1,3]]},
  {name:'二色の詰め合わせ',limit:18,chain:1,recipeGoals:[[2,10],[4,10]],hint:'クロワッサンとドーナツを10個ずつ。先に消した色の上に何が落ちるか、次のペアを見て置こう。',
   cols:[[6],[2],[4],[],[],[2],[4],[6]],pairs:[[2,4],[4,2],[1,5],[2,4],[4,2],[2,4],[3,1],[4,2],[2,4],[4,2],[1,3],[2,4],[4,2],[2,4],[2,4],[4,2],[2,2],[4,4]]},
  {name:'閉店前の大掃除',limit:16,chain:3,recipeGoals:[[4,10]],hint:'最後の注文はドーナツ10個。塔のメロンを起点に3連鎖を狙って、虫も一掃しよう。',
   cols:[[],[],[],[1,2,3],[1,1,1,2,2,2,2,3,3,3,3],[],[4,4,4,4,6],[2,6]],pairs:[[5,1],[4,4],[2,4],[5,3],[4,2],[1,3],[2,4],[1,2],[4,3],[3,4],[2,4],[5,1],[4,4],[3,4],[4,2],[4,1]]}
];
export function crossOrigin(cells){
  const mid=cells.reduce((m,c)=>({x:m.x+c.x/cells.length,y:m.y+c.y/cells.length}),{x:0,y:0});
  const dist=c=>(c.x-mid.x)**2+(c.y-mid.y)**2;
  return cells.reduce((best,c)=>dist(c)<dist(best)?c:best,cells[0]);
}
export function bugsHit(board,cells,origin,chain){
  const hit=[];
  for(let y=0;y<board.length;y++)for(let x=0;x<board[y].length;x++){
    if(board[y][x]!==BUG)continue;
    if((chain>=2&&(x===origin.x||y===origin.y))||cells.some(c=>Math.abs(c.x-x)+Math.abs(c.y-y)===1))hit.push({x,y});
  }
  return hit;
}
