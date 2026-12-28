import {Worker} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {ensure} from '../catalog/source.mjs';
import {trial} from './trial.mjs';
import {generatePlans,teamKey,layoutKey,keyOfPlan} from './formations.mjs';
import {openScene} from './roster.mjs';

function executor(d,q,count){
  const workers=[];
  function processGroup(worker,rows,mode){
    return new Promise((resolve,reject)=>{
      const done=(f,value)=>{worker.off('message',success);worker.off('error',failure);worker.off('exit',exit);f(value)};
      const success=value=>done(resolve,value);
      const failure=error=>done(reject,error);
      const exit=()=>failure(Error('战斗线程意外结束'));
      worker.once('message',success);worker.once('error',failure);worker.once('exit',exit);
      worker.postMessage({mode,rows});
    });
  }
  async function run(tasks,mode){
    if(!tasks.length)return [];
    if(count<=1)return tasks.map(item=>trial(d,q,item,mode));
    const chunks=Array.from({length:Math.min(count,tasks.length)},()=>[]);
    tasks.forEach((t,i)=>chunks[i%chunks.length].push(t));
    const result=await Promise.all(chunks.map((rows,i)=>{
      const worker=workers[i]??=new Worker(new URL('open-worker.mjs',import.meta.url),{execArgv:[],workerData:{d,q}});
      return processGroup(worker,rows,mode);
    }));
    return result.flat().sort((a,b)=>a.id-b.id);
  }
  return {run,close:()=>Promise.all(workers.map(w=>w.terminate()))};
}

function measure(a,q){
  let preference=q.prefer;
  if(q.objective==='fast_clear')preference='speed';
  if(q.objective==='few_actions')preference='inputs';
  if(q.objective==='low_stars')preference='low';
  const reserve=a.risk*100+Math.min(2,a.hands)*4-Number(a.random)*12-a.empty.length*45;
  const simplicity=a.people*6+a.actions*2;
  switch(preference){
    case 'few':return reserve-a.people*250-a.actions*3;
    case 'low':return reserve-a.stars*50-simplicity;
    case 'speed':return reserve-a.seconds*20-simplicity;
    case 'early':return reserve-a.finish*10-simplicity;
    case 'inputs':return reserve-a.actions*120-a.people*3;
    case 'show':return reserve*.55+a.display*18-a.people*42-a.actions*2-a.empty.length*80;
    case 'safe':return reserve*1.7-simplicity;
    default:return reserve-a.people*25-a.actions*2;
  }
}

function refine(q,plan,add){
  // Leave-one-out / no-cast ablation. A redundant member, a needless
  // tap or a tighter signal is only removed if the resulting fight wins.
  for(const [i,u]of plan.entries()){
    if(plan.length>(q.minOperators??1)&&!q.required.includes(u.name))
      add(plan.filter((_,k)=>k!==i));
    if(u.casts?.length){
      for(const [j,cast]of u.casts.entries()){
        const withCasts=casts=>add(plan.map((t,k)=>k===i?{...t,casts}:t));
        withCasts(u.casts.filter((_,k)=>j!==k));
        if(cast.when==='hit')for(const h of [1,2,3,4,5])withCasts(u.casts.map((o,k)=>k===j?{...o,hits:h}:o));
        if(cast.when==='entry')for(const x of [cast.x-.35,cast.x+.35,cast.x+.8])withCasts(u.casts.map((o,k)=>k===j?{...o,x}:o));
      }
    }
    if(u.retreat)add(plan.map((t,k)=>k===i?{...t,retreat:undefined}:t));
    if(i>1){const swapped=plan.slice();swapped.splice(i,1);swapped.splice(i-1,0,u);add(swapped)}
  }
}

export async function findOpen(db,s,q,{budget,effort='fast',workers}={}){
  const start=performance.now(),deep=effort==='deep';
  budget??=deep?1500:212;
  ensure(Number.isInteger(budget)&&budget>0&&budget<=20000,'搜索上限应为 1 到 20000');
  const d=openScene(db,s.rev,s.id);
  const count=Math.min(8,workers??(deep?7:5),Math.max(1,availableParallelism()-2),Math.ceil(budget/36));
  const pool=executor(d,q,count);
  const tries=[],entries=[],scanned=new Set(),layouts=new Set(),rosters=new Set(),keys=new Set();
  let next=0;
  const add=plan=>{
    if(entries.length>=budget||!plan.length)return;
    if(plan.some(o=>o.casts?.some(v=>v.when==='hit'))&&!plan.some(o=>o.name==='乌尔比安'))return;
    const key=keyOfPlan(plan);
    if(keys.has(key))return;keys.add(key);
    entries.push({id:entries.length,plan});
  };
  const screen=async()=>{
    const result=await pool.run(entries.slice(next),'screen');
    for(const a of result){
      const {plan}=entries[a.id];
      layouts.add(layoutKey(plan));rosters.add(teamKey(plan));
      scanned.add(a.id);a.value=measure(a,q);tries.push(a);
    }
    next=entries.length;
  };
  const best=()=>tries.filter(t=>t.success).sort((a,b)=>b.value-a.value||a.id-b.id);
  try{
    const initial=generatePlans(d,q,budget);
    for(const p of initial.slice(0,Math.ceil(budget*.73)))add(p);
    await screen();
    const first=best(),seeds=first.length?first:tries.slice().sort((a,b)=>b.kills-a.kills||b.boss-a.boss);
    for(const a of seeds.slice(0,deep?24:5)){
      if(entries.length>=budget)break;
      refine(q,entries[a.id].plan,add);
    }
    for(const plan of initial){if(entries.length>=budget)break;add(plan)}
    await screen();
    const passed=best();
    const search={method:'formation',effort,workers:count,cacheHit:false,libraryAttempts:0,rendered:0,
      budget,teams:rosters.size,layouts:layouts.size,screened:scanned.size,screenPass:passed.length,
      validTeams:new Set(passed.map(a=>teamKey(entries[a.id].plan))).size,checked:0,stressRuns:0};
    if(!passed.length){
      const nearest=tries.slice().sort((a,b)=>b.kills-a.kills||b.boss-a.boss||a.id-b.id)[0];
      if(nearest)search.closest=nearest.why;
      search.elapsedMs=Math.round(performance.now()-start);
      return {search,note:nearest?'这轮最接近的方案打到 '+nearest.why.kills+'/'+nearest.why.total+'。'+nearest.why.reason+'。':'名单、格数和部署限制没有可尝试的组合。'};
    }
    const limit=deep?12:5,shortlist=[],unique=new Set();
    for(const a of passed){
      const key=teamKey(entries[a.id].plan);
      if(unique.has(key))continue;
      unique.add(key);shortlist.push(a);if(shortlist.length===limit)break;
    }
    for(const a of passed)if(shortlist.length<limit&&!shortlist.includes(a))shortlist.push(a);
    const finalists=await pool.run(shortlist.map(a=>entries[a.id]),'validate');
    const index=new Map(shortlist.map(a=>[a.id,a]));
    const weight=q.prefer==='safe'?64:q.prefer==='few'?3:12;
    for(const o of finalists){
      const {sim}=o;
      o.score=index.get(o.id).value+weight*(sim.held+sim.grid.held)+Number(sim.allPassed)*weight*2;
      search.checked++;search.stressRuns+=sim.checks.length-1+sim.grid.total;
    }
    const winner=finalists.filter(t=>t.sim.eligible).sort((a,b)=>b.score-a.score||a.id-b.id)[0];
    search.elapsedMs=Math.round(performance.now()-start);
    if(!winner)return {search,note:'候选未通过独立复算。'};
    const sim=winner.sim,allow=sim.plan.map(t=>t.name);
    const request={...q,allow,training:Object.fromEntries(allow.map(n=>[n,q.training[n]]))};
    search.minHP=sim.main.minHpFraction;
    search.selection=shortlist.findIndex(t=>t.id===winner.id)+1;
    return {sim,request,search};
  }finally{await pool.close()}
}
