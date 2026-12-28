import {Worker} from 'node:worker_threads';
import {availableParallelism,freemem} from 'node:os';
import {compileFrost} from './engine.mjs';

export function* linePlans(d,opts={}){
  const g=compileFrost(d,{roster:'EPb'});
  // Lock the theme up front. Three launch marksmen, one shared row,
  // no manual input after deployment. Top and bottom paths must both
  // be reachable. Each operator's first and last frame are simulated.
  const orders=opts.orders??['EPb','EbP','PEb','bEP'];
  for(const order of orders){
    const lists=[...order].map(c=>g.pads[c].filter(pos=>pos.safe&&pos.cell[1]==='4'&&
      (pos.extended.cover.L7>0||pos.extended.cover.A5>=100)));
    for(const x of lists[0])for(const y of lists[1])for(const z of lists[2]){
      const a=[x,y,z],t=new Set(a.map(o=>o.cell));
      if(t.size!==3||!a.some(o=>o.normal.cover.L7>0)||
        a.reduce((v,o)=>v+o.extended.span[35],0)<14)continue;
      for(const start of opts.times??[4,7,10,13,16,19,22,25,28,31,34,37]){
        const off=opts.gap??2;
        let due=-d.initial,prev=-20;
        const p=a.map(({o,cell,facing})=>{
          due+=o.cost;
          prev=Math.max(due,prev+off,start);
          return {code:o.code,cell,facing,at:prev,casts:[]};
        });
        yield p;
      }
    }
  }
}
export async function runGroups(d,plans,checks,{workers=6,detail=false,roster='EPb'}={}){
  const width=Math.max(1,Math.min(availableParallelism()-2,workers,Math.floor(freemem()/1048576/90),12,plans.length));
  const threads=[];
  try{
    const chunks=await Promise.all(Array.from({length:width},(_,i)=>new Promise((resolve,reject)=>{
      const rows=plans.filter((a,j)=>j%width===i);
      const w=new Worker(new URL('grid-worker.mjs',import.meta.url),{workerData:{d,rows,checks,detail,roster},execArgv:[]});
      threads.push(w);w.once('message',resolve);w.once('error',reject);
      w.once('exit',code=>{if(code)reject(Error('阵容枚举线程异常 '+code));});
    })));
    const best=chunks.flatMap(a=>a.best).sort((a,b)=>b.score-a.score||b.minimum-a.minimum||b.base-a.base||JSON.stringify(a.p).localeCompare(JSON.stringify(b.p)));
    return {total:chunks.reduce((n,o)=>n+o.total,0),passes:chunks.reduce((n,o)=>n+o.passes,0),width,best};
  }finally{await Promise.all(threads.map(w=>w.terminate()));}
}
