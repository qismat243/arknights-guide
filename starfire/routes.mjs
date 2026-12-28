// Equal-cost ground cells. Reconstruct the distance field backwards from
// each mandatory endpoint, then smooth individual legs without crossing a
// blocked square. Keep the original grid walk as an independent stress case.
import {ensure} from '../catalog/source.mjs';
const walkable=(s,x,y)=>s.tiles[s.grid[s.grid.length-1-y]?.[x]]?.passableMask==='ALL';
const key=(x,y)=>x+32*y;
function segment(s,from,to,order){
  const queue=[to],parent=new Map([[key(to.col,to.row),null]]);
  for(let i=0;i<queue.length;i++){
    const p=queue[i];if(p.col===from.col&&p.row===from.row)break;
    for(const [dx,dy] of order){
      const col=p.col+dx,row=p.row+dy,k=key(col,row);
      if(!parent.has(k)&&walkable(s,col,row)){
        parent.set(k,p);queue.push({col,row});
      }
    }
  }
  let v=from;const nodes=[];
  while(v.col!==to.col||v.row!==to.row){
    v=parent.get(key(v.col,v.row));ensure(v,'路线中断');
    nodes.push({...v,x:v.x??v.col,y:v.y??v.row});
  }
  return nodes;
}
function straight(s,a,b,r){
  const n=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)*36);
  for(let i=1;i<n;i++){
    const x=a.x+(b.x-a.x)*i/n,y=a.y+(b.y-a.y)*i/n;
    for(const dx of [-r,r])for(const dy of [-r,r])if(!walkable(s,Math.round(x+dx),Math.round(y+dy)))return false;
  }
  return true;
}
export function fireRoute(s,r,{radius=.18,offsets=true,corner=true,flip=false}={}){
  const a=r.startPosition,path=[{row:a.row,col:a.col,x:a.col,y:a.row}],waits={};
  const order=[[0,1],[1,0],[0,-1],[-1,0]];if(flip)order.reverse();
  for(const cp of [...r.checkpoints,{type:'MOVE',position:r.endPosition}]){
    if(cp.type==='WAIT_FOR_SECONDS'){waits[path.length-1]=(waits[path.length-1]??0)+cp.time;continue;}
    ensure(cp.type==='MOVE'&&!cp.reachDistance&&!cp.randomizeReachOffset,'不支持这个检查点');
    const {col,row}=cp.position;
    const to={col,row,x:col+(offsets?cp.reachOffset?.x??0:0),y:row+(offsets?cp.reachOffset?.y??0:0)};
    const leg=segment(s,path.at(-1),to,order);
    for(let i=0;i<leg.length;){
      let j=i;
      if(corner&&r.allowDiagonalMove)for(let h=leg.length-1;h>i;h--){
        if(straight(s,path.at(-1),leg[h],radius)){j=h;break;}
      }
      path.push(leg[j]);i=j+1;
    }
  }
  let remaining=0;
  for(let i=path.length-1;i>=0;i--){
    const v=path[i],w=path[i+1];
    if(w){
      v.distance=Math.hypot(v.x-w.x,v.y-w.y);
      ensure(v.distance>.05,'路线段长度不正确');remaining+=v.distance;
    }
    v.remaining=remaining;
  }
  return {path,waits};
}
