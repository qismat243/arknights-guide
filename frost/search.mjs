// Fixed arrays of meaningful attack masks rather than searching everything
// and hoping a class-restricted squad appears in the winners.
import {compileFrost,runFrost} from './engine.mjs';
import {Worker} from 'node:worker_threads';
import {availableParallelism,freemem} from 'node:os';
import {rulesFor} from '../styles/rules.js';
import {ensure} from '../catalog/source.mjs';
const r2=x=>Math.round(x*100)/100;
const sig=p=>p.map(s=>s.code+s.cell+s.facing+'@'+s.at+'+'+s.casts.join('/')).join('|');
const shape=p=>p.map(s=>s.code+s.cell+s.facing).sort().join('/');
const roster=p=>p.map(s=>s.code).sort().join('');
const score=x=>x.margin*.5-x.p.reduce((n,a)=>n+a.casts.length,0)*.08;
const order=(a,b)=>b.score-a.score||a.key.localeCompare(b.key);
export function allowedFrost(d,q={}){
  const r=rulesFor(q);
  return Object.keys(d.pool).filter(c=>{
    const o=d.pool[c],t=q.training?.[o.name]??{};
    return (!r.onlyClasses.length||r.onlyClasses.includes(o.job))&&!q.banClasses?.includes(o.job)&&
      (!q.allow?.length||q.allow.includes(o.name))&&!q.exclude?.includes(o.name)&&
      o.stars>=(q.minRarity??1)&&o.stars<=(q.maxRarity??6)&&o.level<=(q.level??90)&&
      (q.elite??2)===2&&(q.trust??true)&&(q.skillLevel??10)===10&&
      (t.level??o.level)===o.level&&(t.elite??2)===2&&(t.trust??true)&&(t.skillLevel??10)===10&&(t.potential??1)===1&&
      (t.skill??o.skill)===o.skill&&(t.module??o.gear)===o.gear&&
      (!(q.allowManualEquipped===false||q.strict||r.ids.includes('idle'))||!o.manual);
  });
}

const tails=['I4S','D4S','F4S','H4S','C4S','J4S'];
const main=['D4E','F4E','H4W','I4W','C4E','J4W','F2S','G2S','H2S','E2S'];
const codes=['E','e','R','P','T','A','B','b','G','J','C','F','H','t'];
export function generator(g,q,seed){
  let st=seed>>>0;const rand=()=>{st=(Math.imul(st,1664525)+1013904223)>>>0;return st/4294967296;};
  const pick=a=>a[Math.floor(rand()*a.length)],int=(a,b)=>a+Math.floor(rand()*(b+1-a));
  const r=rulesFor(q),pool=allowedFrost(g.d,q).filter(k=>codes.includes(k)),m={};
  for(const c of pool){
    const roles={left:[],bottom:[]};
    for(const t of g.pads[c]){
      if(r.onlyCells.length&&!r.onlyCells.includes(t.cell))continue;
      const v=t.extended.cover;
      const bottom=t.extended.span[15]+t.extended.span[20],a5=t.extended.span[35];
      const b=bottom+v.A3*.025+v.A5*.012;
      const left=a5*1.6+v.A3*.028+v.L7*.025;
      const key=t.cell+t.facing;
      if(bottom>1)roles.bottom.push({k:key,score:b+(tails.includes(key)?1:0)});
      if(a5>1)roles.left.push({k:key,score:left+(main.includes(key)?1:0)});
    }
    m[c]=Object.fromEntries(Object.entries(roles).map(([k,list])=>[k,list.sort((a,b)=>b.score-a.score).map(x=>x.k)]));
  }
  function placement(c,type,seen){
    const options=m[c][type].filter(s=>!seen.has(s.slice(0,2)));
    return pick(options.slice(0,rand()<.1?16:rand()<.65?4:8));
  }
  function times(o,begin,tail){
    if(!o.manual)return [];
    let min=Math.max(Math.ceil(begin+o.delay),tail?int(96,130):int(50,86));
    let start=pick([min,Math.max(min,int(95,123)),Math.max(min,int(100,138))]);
    if(o.code==='R')start=tail?int(90,136):int(47,76);
    if(o.code==='F'||o.code==='B')start=tail?int(103,132):int(48,87);
    start=Math.max(Math.ceil(begin+o.delay+.2),start);
    const out=[];
    while(start<(tail?239:243)){
      out.push(start);start+=Math.ceil(o.cycle)+int(0,12);
    }
    return out;
  }
  function draw(n){
    if(pool.length<n||r.limit<n||r.minCells>n||r.cells<n||r.slots<n||r.required.length>n)return null;
    const req=r.required.map(name=>pick(pool.filter(c=>g.d.pool[c].name===name)));
    if(req.some(x=>!x))return null;
    const chosen=new Set(req),has=c=>[...chosen].some(a=>g.d.pool[c].id===g.d.pool[a].id);
    const add=s=>{const c=pick([...s].filter(c=>pool.includes(c)&&!has(c)));if(c&&chosen.size<n)chosen.add(c);};
    if(rand()<.72)add('EEeEGBbPARF');
    if(rand()<.82)add('RRFFTAAGBP');
    if(rand()<.75)add('BBbbPPRFFAGEH');
    while(chosen.size<n){
      const k=chosen.size;add(pool);if(chosen.size===k)return null;
    }
    const arr=[...chosen].map(c=>[c,rand()+(c.toUpperCase()==='E'?-4:c==='G'?-1:0)]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
    const viable=arr.filter(c=>m[c].bottom.length&&c!=='H');
    if(!viable.length)return null;
    const tail=pick(viable.filter(c=>'RTAFtG'.includes(c)).length&&rand()<.77?viable.filter(c=>'RTAFtG'.includes(c)):viable);
    const seen=new Set(),p=[];
    let due=-g.d.initial,last=-1,stars=0;
    for(const [i,c] of arr.entries()){
      const o=g.d.pool[c];stars+=o.stars;
      const bottom=c===tail||n>2&&rand()<(n===3?.14:.3);
      const loc=placement(c,bottom?'bottom':'left',seen);
      if(!loc)return null;
      const cell=loc.slice(0,2);
      seen.add(cell);due+=o.cost;
      const extra=c.toUpperCase()==='E'?int(0,28):int(0,4);
      const at=Math.max(0,due+extra,last+1);
      last=at;
      const casts=times(o,at,bottom);
      p.push({code:c,cell,facing:loc[2],at,casts});
    }
    if(stars>r.maxStars||due+g.d.initial>(q.maxCost??999)||last>(q.finishBy??600)||
      p.reduce((v,a)=>v+a.casts.length+1,0)>r.maxActions)return null;
    return p;
  }
  function tweak(src){
    const p=structuredClone(src),a=pick(p),o=g.d.pool[a.code],seen=new Set(p.filter(t=>t!==a).map(v=>v.cell));
    const z=rand();
    if(z<.22){
      const place=placement(a.code,rand()<.65&&a.facing==='S'&&a.cell[1]==='4'?'bottom':'left',seen);
      if(!place)return null;a.cell=place.slice(0,2);a.facing=place[2];
    }else if(z<.45||!o.manual){
      const i=p.indexOf(a),cost=p.slice(0,i+1).reduce((n,u)=>n+g.d.pool[u.code].cost,-g.d.initial);
      let next=Math.max(0,cost,(p[i-1]?.at??-1)+1,a.at+int(-9,10));
      if(next>=(p[i+1]?.at??999)||next>(q.finishBy??600)||next+o.delay>(a.casts[0]??999))return null;
      a.at=next;
    }else if(a.casts.length&&z<.88){
      if(rand()<.09)a.casts.splice(int(0,a.casts.length-1),1);
      else{
        const k=int(0,a.casts.length-1);
        const low=k===0?a.at+o.delay:a.casts[k-1]+o.cycle,hi=(a.casts[k+1]??(242+o.cycle))-o.cycle;
        let next=Math.min(Math.floor(hi),Math.max(Math.ceil(low),a.casts[k]+int(-15,15)));
        if(next<low)return null;
        a.casts[k]=next;
      }
    }else a.casts=times(o,a.at,a.facing==='S');
    return p;
  }
  return {draw,tweak,pick,rand,pool};
}

export function shard(d,req,n,budget,seed){
  const g=compileFrost(d),r=rulesFor(req),gen=generator(g,req,seed),seen=new Set(),saved=new Map(),bases=[];
  const controls=[{raw:true},{padding:0,slow:1.04,wind:.50,flight:6},{speed:1.06,hp:1.035},{other:true},{raw:true,output:.93,venom:0}];
  const hard=controls.map(a=>compileFrost(d,a));
  let passes=0,robust=0,evaluated=0;
  for(let i=0;i<budget*10&&evaluated<budget;i++){
    const clone=bases.length&&gen.rand()<.6;
    const p=clone?gen.tweak(gen.pick(bases).p):gen.draw(n);
    if(!p||p.reduce((v,a)=>v+1+a.casts.length,0)>r.maxActions)continue;
    const key=sig(p);if(seen.has(key))continue;
    seen.add(key);evaluated++;
    const x=runFrost(g,p,{stop:true});
    if(!x.ok||x.time>r.maxTime)continue;
    passes++;
    let good=0,min=x.margin;
    for(const u of hard){
      const v=runFrost(u,p,{stop:true});if(v.ok)good++;min=Math.min(min,v.ok?v.margin:0);
    }
    if(good===controls.length)robust++;
    const row={p,key,margin:x.margin,good,score:r2(10*good+score({...x,p})+Math.min(min,2)),min,shape:shape(p),team:roster(p)};
    if(!saved.has(row.shape)||order(row,saved.get(row.shape))<0)saved.set(row.shape,row);
    if(bases.length<36||order(row,bases.at(-1))<0){
      bases.push(row);bases.sort(order);if(bases.length>36)bases.pop();
    }
  }
  return {evaluated,passes,robust,items:[...saved.values()].sort(order).slice(0,80)};
}
export async function searchFrost(d,req,{workers=6,seed=73291,budget=24000,sizes=[2,3,4]}={},progress=()=>{}){
  const nWorkers=Math.min(workers,Math.max(1,availableParallelism()-2),Math.max(1,Math.floor(freemem()/1048576/105)),12);
  ensure(Number.isInteger(nWorkers)&&nWorkers>=1&&budget>0,'工作线程或预算无效');
  const out=[],start=performance.now();
  for(const n of sizes){
    const max=Math.min(nWorkers,budget);
    const workers=[];
    let rows;
    try{
      rows=await Promise.all(Array.from({length:max},(_,i)=>new Promise((resolve,reject)=>{
        const w=new Worker(new URL('worker.mjs',import.meta.url),{execArgv:[],workerData:{d,req,n,budget:Math.floor(budget/max)+(i<budget%max?1:0),seed:(seed+n*981+i*398431)>>>0}});
        workers.push(w);w.once('message',resolve);w.once('error',reject);
        w.once('exit',code=>{if(code!==0)reject(Error('数值线程中断 '+code));});
      })));
    }finally{await Promise.all(workers.map(w=>w.terminate()));}
    const picked=new Set(),items=[];
    for(const z of rows.flatMap(r=>r.items).sort(order)){
      if(picked.has(z.shape))continue;picked.add(z.shape);items.push(z);
    }
    const count=key=>rows.reduce((v,p)=>v+p[key],0);
    const t={n,workers:max,evaluated:count('evaluated'),passes:count('passes'),robust:count('robust'),items};
    out.push(t);progress(t);
  }
  return {sizes:out,elapsedMs:Math.round(performance.now()-start)};
}
