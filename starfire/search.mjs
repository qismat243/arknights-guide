import {Worker} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {contentId} from '../catalog/source.mjs';
import {keys,focusSignal,fireRun,fireTeam,resolveSignal,validateFire,fireResult,controlsFire} from './solver.mjs';
import {simulate718} from '../patriot/engine.js';

const compress=(p)=>p.map(t=>t.name+t.cell+t.facing).join('/');
export function formations(d,q,max=3000,seed=7421){
  // Three exits. Start with both possible assignments of the two side
  // lanes. Afterward include the reversed order and formations farther up.
  const opts=[['B5','C5','D5','B6','E5','F5','B3','D3'],['D3','E3','F3','G3','D5','B3','C3','D4'],['D5','C5','E5','F5','D3','C3','G5','B5','B4']];
  const dirs=[['E','N','S','W'],['S','N','E','W'],['N','E','W','S']];
  const orders=[[0,1,2],[2,1,0],[1,0,2],[0,2,1],[1,2,0],[2,0,1]];
  const list=[],seen=new Set(),sizes=opts.map(o=>o.length*4);
  const emit=(o,i,j,k)=>{
    const ids=[i,j,k],order=orders[o];
    const p=order.map(a=>({name:keys[a],cell:opts[a][Math.floor(ids[a]/4)],facing:dirs[a][ids[a]%4],
      ...(a===2?{casts:[{at:239},{at:291}]}:{})}));
    if(new Set(p.map(u=>u.cell)).size!==3||p.some(u=>q.onlyCells?.length&&!q.onlyCells.includes(u.cell)))return;
    const key=compress(p);if(seen.has(key))return;seen.add(key);
    list.push(p);
  };
  // Start from the three columns closest to the blue objectives. No
  // acceptance test depends on coordinates: only the simulator can pass.
  for(let i of [0,1,2])for(let j of [0,4,8,12,16])for(let k=0;k<12&&list.length<max;k++)emit(0,i,j,k);
  let r=seed>>>0;
  const random=cap=>{r=(Math.imul(r,1664525)+1013904223)>>>0;return Math.floor(r/4294967296*cap)};
  for(let n=0;n<max*4&&list.length<max;n++)emit(random(6),...sizes.map(random));
  return list;
}
export function coarse(d,q,rows){
  const passed=[];let legal=0,cleared=0;
  for(const plan of rows){
    let team;try{team=fireTeam(d,q,plan);}catch{continue;}
    legal++;
    // Other deployment orders can also place the three units. Both
    // manual skill presses still belong to the shark.
    const z=simulate718(d,team,{hz:10,stopEarly:true,signal:focusSignal});
    if(!z.eligible)continue;
    cleared++;
    if(!team.every(t=>!t.high&&!t.reserve)||z.kills!==96||z.phases.end==null)continue;
    passed.push({plan,low:z.min,duration:z.time});
  }
  return {passed,cleared,legal};
}
export const timingCases=()=>[{}, {raw:true},{path:'axis'},{path:'wide'},{path:'flip'},{enemySpeed:1.02},{enemySpeed:.98},{output:.98},
  {pull:false},{noExtra:true},{resetCast:true},{enemyHp:1.03},{foeInterval:.98},{attackTime:1.02},{bossSpeed:1.03},{blockRadius:.55}];
export function screen(d,q,rows){
  const passed=[];
  for(const {plan,signal} of rows){
    const team=fireTeam(d,q,plan),set=timingCases();
    const results=[];
    for(const opts of set){
      const z=simulate718(d,team,{...opts,signal,stopEarly:true});
      if(!results.length&&!z.eligible)break;
      results.push(z);
    }
    if(!results.length)continue;
    const main=results[0];
    const hands=[.15,.5,.85,1.2,1.6,2].map(react=>simulate718(d,team,{signal:{...signal,react,ready:1.2},stopEarly:true}));
    const good=results.filter(o=>o.eligible);
    const paired=main.phases.firstCell===main.phases.finalCell;
    passed.push({plan,signal,passed:good.length,tests:set.length,margin:main.min,paired,seconds:main.time,hits:main.phases.hits,
      low:Math.min(...good.map(o=>o.min)),window:hands.filter(v=>v.eligible&&v.min>.2).length,grace:Math.min(...hands.map(v=>v.min))});
  }
  return {passed};
}
export function sampleFire(d,q,rows){
  return rows.map(({plan,signal,opts,i})=>{
    const z=fireRun(d,q,plan,{...opts,signal});
    return {i,...fireResult(z),actions:z.actions.map(x=>[x.at,x.kills]),low:z.lowHP?.name??null};
  });
}
export async function fireGroups(d,q,rows,request,workers=4){
  const n=Math.max(1,Math.min(8,workers,Math.max(1,availableParallelism()-2),rows.length));
  const selected=Array.from({length:n},()=>[]);
  rows.forEach((r,i)=>selected[i%n].push(r));
  if(n===1)return [({coarse,screen,sampleFire})[request](d,q,rows)];
  const pool=[];
  try{return await Promise.all(selected.map(arr=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./worker.mjs',import.meta.url),{workerData:{d,q,arr,request},execArgv:[]});
    pool.push(worker);worker.once('error',reject);worker.once('message',resolve);worker.once('exit',r=>{if(r)reject(Error('搜索线程退出 '+r))});
  })));}finally{await Promise.all(pool.map(w=>w.terminate()));}
}
export function variations(n,seed=514513){
  let state=seed>>>0;const rnd=(a,b)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return +(a+(b-a)*state/4294967296).toFixed(4)};
  return Array.from({length:n},(_,i)=>({raw:i%2===1,enemySpeed:rnd(.985,1.015),output:rnd(.985,1.01),
    blockRadius:rnd(.57,.73),attackTime:rnd(.988,1.012),rangeRadius:rnd(.52,.62),bossSpeed:rnd(.985,1.015),
    regen:rnd(.95,1.03),enemyAtk:rnd(.98,1.03),hitDelay:rnd(.4,.66),bossWindup:rnd(.37,.7),
    extraDelay:[rnd(0,.8),rnd(0,.8),rnd(0,1)],path:['axis','wide','center','flip',undefined][i%5],
    pull:i%3!==0,resetCast:i%2===0,volleySpan:rnd(.44,.87)}));
}
export async function searchFire(d,q,{budget=1400,workers=5,seed=7421,samples=96,profile='precision',finalists=6}={},progress=()=>{}){
  const start=performance.now();
  const plans=formations(d,q,Math.min(24000,budget),seed);
  const stats={core:'深海三人，全地面，只开归鲨三技能两次',generated:plans.length,legal:0,coarsePass:0,timing:0,verified:0,shortlisted:0,rendered:0};
  const stop=(state,item=null)=>({state,stats,elapsedMs:Math.round(performance.now()-start),item});
  progress('screening',stats);
  const stage1=await fireGroups(d,q,plans,'coarse',workers);
  stats.legal=stage1.reduce((n,v)=>n+v.legal,0);stats.coarsePass=stage1.reduce((n,v)=>n+v.cleared,0);
  const all=stage1.flatMap(o=>o.passed).sort((a,b)=>b.low-a.low||a.duration-b.duration||compress(a.plan).localeCompare(compress(b.plan)));
  const pool=[];
  for(const row of all.slice(0,Math.max(3,Math.min(16,finalists)))){
    for(const hits of q.fireSignal?[q.fireSignal.hits]:[2,3,4,5])for(const ready of q.fireSignal?[q.fireSignal.ready]:[.25,.7,1.5]){
      const signal=q.fireSignal??{hits,atGate:true,react:.5,ready};
      pool.push({plan:row.plan,signal});
    }
  }
  stats.timing=pool.length;if(!pool.length)return stop('not_found');
  progress('timing',stats);
  const rows=(await fireGroups(d,q,pool,'screen',workers)).flatMap(v=>v.passed);
  stats.timingPass=rows.length;
  rows.sort((a,b)=>b.window-a.window||b.passed-a.passed||Number(b.paired)-Number(a.paired)||Math.abs(a.signal.ready-.7)-Math.abs(b.signal.ready-.7)||b.grace-a.grace||b.margin-a.margin||a.seconds-b.seconds||
    JSON.stringify(a.plan).localeCompare(JSON.stringify(b.plan)));
  progress('checking',stats);
  for(const row of rows.slice(0,Math.min(finalists,8))){
    const signal=row.signal;
    const req={...q,fireSignal:signal},plan=resolveSignal(d,req,row.plan,signal);
    if(!plan)continue;
    const v=validateFire(d,req,plan);stats.verified++;
    if(!v.eligible||!v.headline.ok||!v.main.style.matched.includes('不靠随机'))continue;
    if(profile==='stable'&&!v.allPassed)continue;
    const schedule=variations(samples,seed).map((opts,i)=>({plan,signal,opts,i}));
    const test=(await fireGroups(d,req,schedule,'sampleFire',workers)).flat();
    const count=test.filter(t=>t.ok).length;
    if(profile==='stable'&&count!==samples)continue;
    const proof=controlsFire(d,req,plan);
    const item={window:row.window,key:contentId({plan,signal}).slice(0,18),request:req,plan,signal,headline:v.headline,title:v.headline.title,
      steps:v.main.steps,actions:v.main.actions,phases:v.main.phases,
      checks:{fixed:[v.held,v.checks.length],cross:[v.grid.held,v.grid.total],jitter:[count,samples],seed},
      issues:v.checks.filter(x=>!x.ok).map(x=>x.name),proof,kills:v.main.kills,leaks:v.main.leaks,
      needsReview:!v.allPassed||count<samples,rendered:false};
    stats.shortlisted=1;
    return stop('precision_candidate',item);
  }
  return stop('no_verified');
}
