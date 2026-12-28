import {Worker} from 'node:worker_threads';
import {availableParallelism,freemem} from 'node:os';
import {laneProblem} from './lanes.mjs';
// Separate early-map performance experiment. No publication or guide export.
function seedEngine(seed){
  let v=seed>>>0;
  return ()=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return v/4294967296;};
}
const alt=a=>a.endsWith('3')?'5':'3';
const repeat=(time,gap,last)=>{
  const a=[];for(let t=time;t<last;t+=gap)a.push(t);return a;
};
export function* quickTower(g,{budget=50000,seed=18452,maxOperators=5,minOperators=3,require=[],onlyClasses=[],blocked=[],idle=false}={}){
  const random=seedEngine(seed),pick=a=>a[Math.floor(random()*a.length)],last=g.phase.at(-1),seen=new Set();
  const teams=['ASB','ABS','ASB','ABP','ASR','ABS','ABR','ASP','ASBP','ASPB','ABSP','ASBJ','ASJB','ABJP','ABPS','ABSR','ASRB','ASPR','ASJP','ASBPR','ASBPJ','ASBJP','ASBJR','ABSPR','ASBWM','ASBW','ABSW','ASBM','ASBC','ABSM','ABSWM','ABPRM','ABJC','ASJ','AJS','ABJ'];
  const codes=g.pool.filter(o=>(!onlyClasses.length||onlyClasses.includes(o.job))&&!blocked.includes(o.name)&&(!idle||!o.manual)).map(o=>o.code);
  if(idle)teams.push('ASJP','ASJP','ASJP','ASJP','AJP','ASP','AJS','ASJ');
  const focus=teams.filter(a=>a.length>=minOperators&&a.length<=maxOperators&&[...a].every(k=>codes.includes(k))&&require.every(n=>[...a].some(k=>g.ops[k].name===n)));
  if(!focus.length)return;
  for(let trial=0;trial<budget*8&&seen.size<budget;trial++){
    const lineup=pick(focus),plan=[],used=new Set(),first=pick(['3','3','3','3','5']),second=alt(first);
    let spend=-g.s.options.initialCost,ok=true;
    for(let i=0;i<lineup.length;i++){
      const code=lineup[i],o=g.ops[code];spend+=o.cost;
      const hold=i===0?Math.floor(random()*8):0;
      const time=Math.max(spend+hold,i?plan[i-1].at+1:0);
      let candidates=g.menus[code].filter(x=>!used.has(x.cell));
      if(!o.ward&&random()<.95)candidates=candidates.filter(x=>x.facing==='E'||x.facing==='W'&&random()<.12);
      if(i<2||i<4&&random()<.7){
        const lane=i===0?first:i===1?second:i===2?pick([first,second]):alt(plan[2].cell);
        const preferred=candidates.filter(x=>x.cell.endsWith(lane));
        if(preferred.length)candidates=preferred;
      }
      const loc=pick(candidates);if(!loc){ok=false;break;}
      const times=[];
      if(o.manual){
        const first=Math.ceil(time+o.delay),cycle=Math.ceil(o.cycle),end=Math.floor(last-7);
        const peak=end-Math.floor(random()*(o.duration+18));
        if(code==='B'){
          const turn=pick([first,first+Math.floor(random()*11),Math.max(first,peak-2*cycle),peak-cycle,peak-cycle-10]);
          if(turn>=first)times.push(turn);
          while(times.length&&times.at(-1)+cycle<end-1)times.push(times.at(-1)+cycle+Math.floor(random()*4));
        }else{
          let start=first+Math.floor(random()*12);
          times.push(...repeat(start,cycle,end));
        }
        if(!times.length||times.at(-1)>=last){ok=false;break;}
      }
      plan.push({code,cell:loc.cell,facing:loc.facing,at:time,times});used.add(loc.cell);
    }
    if(!ok)continue;
    const key=plan.map(x=>x.code+x.cell+x.facing+'@'+x.at+'-'+x.times.join('/')).join();
    if(seen.has(key))continue;
    seen.add(key);yield plan;
  }
}
export async function runFastLanes(ctx,pool,args={}){
  const g=laneProblem(ctx,pool),cores=Math.max(1,Math.min(args.workers??6,Math.floor(freemem()/1048576/90),availableParallelism()-2,10));
  const workers=Array.from({length:cores},()=>new Worker(new URL('lane-worker.mjs',import.meta.url),{workerData:{ctx,pool},execArgv:[]}));
  const plans=quickTower(g,args),stats={draws:0,passes:0,bySize:{},byTeam:{},rendered:0,workers:cores};
  const best=[],start=performance.now();
  const submit=(w,jobs)=>new Promise((res,rej)=>{
    const clear=()=>{w.off('error',bad);w.off('message',ok);w.off('exit',extra);};
    const bad=e=>{clear();rej(e);},ok=v=>{clear();res(v);},extra=code=>bad(Error('lane worker '+code));
    w.once('error',bad);w.once('message',ok);w.once('exit',extra);w.postMessage(jobs);
  });
  try{
    let more=true;
    await Promise.all(workers.map(async w=>{
      while(more){
        const jobs=[];
        for(let i=0;i<125;i++){
          const p=plans.next();if(p.done){more=false;break;}
          jobs.push([stats.draws++,p.value]);
        }
        if(!jobs.length)break;
        const z=await submit(w,jobs);
        for(const r of z){
          const plan=jobs[r.id-jobs[0][0]][1],team=plan.map(a=>a.code).sort().join('');
          stats.passes++;stats.bySize[plan.length]=(stats.bySize[plan.length]??0)+1;stats.byTeam[team]=(stats.byTeam[team]??0)+1;
          best.push({...r,plan,team,manual:plan.reduce((s,a)=>s+a.times.length,0)});
        }
        if(args.progress&&stats.draws%2000===0)args.progress(stats);
      }
    }));
  }finally{await Promise.all(workers.map(w=>w.terminate()));}
  best.sort((a,b)=>a.plan.length-b.plan.length||a.manual-b.manual||b.margin-a.margin||a.time-b.time||a.id-b.id);
  const top=[],seen=new Set();
  for(const a of best){
    const key=[a.team,a.plan.map(p=>p.cell+p.facing).join()].join('/');
    if(seen.has(key))continue;seen.add(key);top.push(a);
    if(top.length>=(args.keep??40))break;
  }
  return {stats:{...stats,unique:seen.size,elapsed:Math.round(performance.now()-start)},top,best};
}
