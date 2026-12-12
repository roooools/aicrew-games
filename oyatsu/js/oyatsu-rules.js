export const COLS = 8;
export const ROWS = 13;
export const GROUP = 5;
export const COLORS = 4;
export const makeBoard = () => Array.from({length: ROWS}, () => Array(COLS).fill(0));

const offsets = [
  [[0, 0], [0, 1]],
  [[0, 0], [-1, 0]],
  [[0, 0], [0, -1]],
  [[0, 0], [1, 0]],
];

export function getCells(piece) {
  return offsets[piece.turn].map(([x, y], i) => ({x: piece.x+x, y: piece.y+y, color: piece.colors[i]}));
}
export function fits(board, piece) {
  return getCells(piece).every(({x,y}) => x>=0 && x<COLS && y>=0 && y<ROWS && board[y][x]===0);
}
export function rotatePiece(board, piece) {
  const turn=(piece.turn+1)%offsets.length;
  // The extra positions allow a pair to turn at a wall or just above a pile.
  for (const [dx,dy] of [[0,0],[-1,0],[1,0],[0,-1],[0,1]]) {
    const next={...piece,turn,x:piece.x+dx,y:piece.y+dy};
    if (fits(board,next)) return next;
  }
  return piece;
}
export function landing(board,piece) {
  let next=piece;
  while(fits(board,{...next,y:next.y+1})) next={...next,y:next.y+1};
  return next;
}
export function gravity(board) {
  for (let x=0;x<COLS;x++) {
    let bottom=ROWS-1;
    for(let y=ROWS-1;y>=0;y--) if(board[y][x]) board[bottom--][x]=board[y][x];
    while(bottom>=0)board[bottom--][x]=0;
  }
}
export function groupsToClear(board) {
  const seen=new Set(), clear=[];
  for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++) {
    const color=board[y][x], id=y*COLS+x;
    if(!color||color>5||seen.has(id))continue;
    const group=[{x,y}];seen.add(id);
    for(let i=0;i<group.length;i++) {
      const tile=group[i];
      for(const [dx,dy] of [[0,1],[1,0],[0,-1],[-1,0]]) {
        const xx=tile.x+dx, yy=tile.y+dy, key=yy*COLS+xx;
        if(board[yy]?.[xx]===color&&!seen.has(key)) { seen.add(key); group.push({x:xx,y:yy}); }
      }
    }
    if(group.length>=GROUP)clear.push(...group);
  }
  const matches=new Map(clear.map(p=>[p.y*COLS+p.x,p]));
  for(const {x,y} of clear) if(board[y][x]!==5) for(const [dx,dy] of [[0,1],[1,0],[0,-1],[-1,0]]) {
    const xx=x+dx, yy=y+dy;
    if(board[yy]?.[xx]===5)matches.set(yy*COLS+xx,{x:xx,y:yy});
  }
  return [...matches.values()];
}
