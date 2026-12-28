// No module case. The restriction is fixed before searching any position.
// Blue Poison S2 is the only manual input. No dependency on a player.
import {compileFrost,runFrost,prepareFrost} from './engine.mjs';
import {frameCheck} from './frame-check.mjs';
import {externalPlan,validateFrost,frameGrid,variants} from './checks.mjs';
import {linePlans,runGroups} from './grid.mjs';
import {screening,slug,tiny} from './planner.mjs';
import {lostCases} from './evidence.mjs';
import {ensure} from '../catalog/source.mjs';

export const classicVersion='frost/no-modules-3';
export const classicTitle='H6-2 · 零模组 · 开服三速射手同排忍宗';
export const classicTags=['绝境作战','全狙击','开服干员','三人','速射手','忍宗','同排','零模组','零阻挡','不靠随机','待实战'];
export const classicPreset=[
  {code:'B',cell:'F4',facing:'E',at:12,casts:[133,204]},
  {code:'E',cell:'H4',facing:'S',at:37,casts:[]},
  {code:'P',cell:'C4',facing:'S',at:39,casts:[]}
];
export const personalized=d=>'BEP'.split('').some(k=>d.pool[k].sl!==10||d.pool[k].level!==(k==='E'?90:80));
export const classicNotes=d=>personalized(d)?
  '精二、信赖至少 100%、无模组。'+[...'BEP'].map(k=>d.pool[k]).map(o=>o.name+' '+o.level+' 级 '+o.potential+' 潜 S'+o.skill+' '+(o.sl===7?'7 级':'专'+(o.sl-7))).join('、')+
  '。蓝毒二技能手动，能天使三技能和白金二技能自动。仅数值推演，尚未实战。':'三人精二满级、满信赖、专三，无模组。'+[...'BEP'].map(k=>d.pool[k].name+d.pool[k].potential+'潜').join('、')+
  '。蓝毒二技能手动，能天使三技能和白金二技能自动。整局同排，无地面阻挡。仅数值推演，尚未实战。';
export const classicVariants=(n,seed)=>variants(n,seed).map(({angelSpeed,pierce,...o},i)=>({
  ...o,skillLag:[-.30,-.15,0,.15,.30][i%5]}));
const roster='BEP';
const fits=(d,p,q)=>p.at(-1).at<=(q.finishBy??600)&&
  p.reduce((sum,a)=>sum+1+a.casts.length,0)<=(q.maxActions??999)&&
  p.every(a=>!q.onlyCells?.length||q.onlyCells.includes(a.cell))&&
  p.every(a=>a.casts.every((t,i)=>t>=(i===0?a.at+d.pool[a.code].delay:a.casts[i-1]+d.pool[a.code].cycle)));

export function classicPool(d,q,{budget,seed,useLibrary}){
  ensure(d.noModules&&[...roster].every(c=>d.pool[c].gear==='none'&&d.pool[c].branch==='fastshot'&&d.pool[c].job==='SNIPER'),
    '三名速射手必须全部卸下模组');
  // The A5 wave gives the first cast. Leave a one-second input allowance
  // after skill cooldown before the simultaneous A3/A5 elite crossing.
  const first=d.events.find(e=>e.serial===19).raw;
  const last=first+d.pool.B.cycle+1;
  const known=useLibrary!==false&&fits(d,classicPreset,q);
  const keep=budget-Number(known),plans=[];
  let n=0,state=seed>>>0;
  if(keep>0)for(const row of linePlans(d)){
    const p=row.map(o=>o.code==='b'?{...o,code:'B',casts:q.maxActions===3?[]:q.maxActions===4?[last]:[first,last]}:o);
    if(!fits(d,p,q))continue;
    n++;
    if(plans.length<keep)plans.push(p);
    else{
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const j=Math.floor(n*state/4294967296);
      if(j<keep)plans[j]=p;
    }
  }
  if(known)plans.unshift(classicPreset);
  return {plans,known,available:n};
}
function adjust(d,q,rows,limit){
  const seen=new Set(rows.map(r=>slug(r.p))),plans=[];
  const g=compileFrost(d,{roster});
  for(const lag of [0,1,-1,2])for(const delta of [1,0,-1,2,-2]){
    for(const {p} of rows){
      // If the first sniper lands before the first enemy enters her
      // area, allow a clear whole-second cue ahead of the next waves.
      const earliest=Math.max(0,d.pool[p[0].code].cost-d.initial);
      const time=Math.ceil(Math.max(earliest,d.events[1].time));
      for(const early of p[0].code==='E'?[null]:[time,null]){
        const r=p.map((o,i)=>({...o,at:i===0&&early!=null?early:o.at+delta,casts:o.casts.map(t=>t+lag)}));
        const id=slug(r);if(seen.has(id)||!fits(d,r,q))continue;
        try{prepareFrost(g,r);}catch{continue;}
        seen.add(id);plans.push(r);
        if(plans.length>=limit)return plans;
      }
    }
  }
  return plans;
}
// The all-operators-at-maximum seed often fails when Overloading Mode
// or Toxic Barrage has a different cooldown. Sweep the entrance and the
// two elite crossings first. Keep exact costs and SP readiness mandatory.
function localTimings(d,q,budget){
  const out=[],seen=new Set(),g=compileFrost(d,{roster});
  const T=d.events.find(o=>o.serial===19).raw,cycle=d.pool.B.cycle;
  const deploy=Math.ceil(d.events.find(o=>o.origin==='A5').time);
  const offsets=[-1,0,1,-2,-3,2,-5,-8,4,-11,6,-13,9,11,13];
  const waits=[0,1,-1,2,-2,3,-3,4,-4,6,-6,8,-8,10,-10,-12,12];
  for(const step of [1,3,5])for(const lag of waits)for(const offset of offsets){
    const p=structuredClone(classicPreset);
    const t=Math.round(T+lag);
    p[0].casts=[t,t+cycle+step];
    p[1].at=deploy+offset;
    p[2].at=Math.max(p[1].at+2,d.pool.B.cost+d.pool.E.cost+d.pool.P.cost-d.initial);
    if(!fits(d,p,q)||seen.has(slug(p)))continue;
    try{prepareFrost(g,p)}catch{continue}
    seen.add(slug(p));out.push(p);
    if(out.length>=budget)return out;
  }
  return out;
}
export function solveClassic(d,q,{manual,budget,effort,solutions=1,useLibrary=true,finalists=4}={}){
  if(manual)return {results:[validateFrost(d,q,manual)]};
  const custom=personalized(d);
  budget??=custom&&effort==='deep'?1200:140;
  const preset=useLibrary&&fits(d,classicPreset,q);
  const results=[],search={screened:0,screenPass:0,checked:0,stressRuns:0,seeded:preset,cacheHit:false,rendered:0};
  function check(p){
    const a=validateFrost(d,q,externalPlan(d,p));search.checked++;search.stressRuns+=a.checks.length+a.grid.total;
    if(a.eligible&&a.checks.at(-1).ok){results.push(a);return true;}
    return false;
  }
  if((custom||!useLibrary)&&budget>=6&&(q.maxActions??5)>=5){
    const checks=[{},{delay:1},{delay:-1},{reset:true},{bless:false},{raw:true},{skillLag:-.4},{skillLag:.4}];
    const cache=checks.map(opt=>compileFrost(d,{...opt,roster}));
    const selected=[];
    search.seeded=false;
    for(const plan of localTimings(d,q,Math.ceil(budget*.8))){
      search.screened++;
      const base=runFrost(cache[0],plan,{stop:true});
      if(!base.ok)continue;
      search.screenPass++;
      let score=0;
      for(const g of cache.slice(1)){score+=Number(runFrost(g,plan,{stop:true}).ok);search.stressRuns++}
      selected.push({plan,score,margin:base.margin});
    }
    selected.sort((a,b)=>b.score-a.score||b.margin-a.margin);
    for(const {plan} of selected.slice(0,Math.max(finalists,solutions)))check(plan);
    if(results.length){
      results.sort((a,b)=>(b.held*2+b.grid.held)-(a.held*2+a.grid.held));
      return {results:results.slice(0,solutions),search};
    }
  }
  if(preset&&search.screened<budget){
    search.seeded=true;
    search.screened++;
    if(check(classicPreset))search.screenPass++;
    if(results.length===solutions)return {results,search};
  }
  const g=compileFrost(d,{roster});
  const {plans}=classicPool(d,q,{budget:Math.max(0,budget-search.screened),seed:731,useLibrary:false});
  for(const p of plans){
    search.screened++;
    if(!runFrost(g,p,{stop:true}).ok)continue;
    search.screenPass++;check(p);
    if(results.length>=solutions||search.checked>=finalists)break;
  }
  return {results,search};
}
const brief=z=>({id:z.id,at:z.at,cell:z.cell,margin:z.margin,by:z.by,kind:z.kind});
export function compareClassic(d,p){
  const g=compileFrost(d,{roster});
  const a=runFrost(g,p,{trace:true}),frame=frameCheck(d,p,{allHits:true});
  const blue=p.find(o=>o.code==='B');
  const remove=blue.casts.map((at,i)=>{
    const r=p.map(o=>o===blue?{...o,casts:o.casts.filter((_,k)=>k!==i)}:o);
    const x=runFrost(g,r,{trace:true}),y=frameCheck(d,r);
    return {at,kills:x.kills,frameKills:y.kills,leaks:x.logs.filter(t=>t.kind==='leak').map(brief),
      frameLost:y.lost,margin:x.margin,earlyThreat:x.logs.find(o=>o.id===24)?.margin};
  });
  const lanes=a.logs.filter(o=>[29,34].includes(o.id)).map(brief);
  const fatal=remove.find(t=>t.leaks.some(r=>t.frameLost.some(z=>z.id===r.id)));
  const drop=p.map((o,i)=>{
    const r=p.filter((_,j)=>i!==j),x=runFrost(g,r);
    return {omit:d.pool[o.code].name,kills:x.kills,leaks:x.leaks,first:x.firstLeak};
  });
  const hit=a.hits.filter(t=>t.id===29).at(-1),last=frame.trace.filter(t=>t.id===29).at(-1);
  const both=lanes.length===2&&lanes.every(e=>frame.final.some(t=>t.id===e.id&&Math.abs(t.at-e.at)<=1));
  const split=both&&Math.abs(lanes[0].at-lanes[1].at)<=1&&
    lanes.some(t=>t.id===29&&t.cell==='B7'&&t.kind==='持续伤害'&&hit?.by==='白金'&&hit.hp>0&&hit.hp<=d.foes.enemy_1062_rager_2.dot)&&
    lanes.some(t=>t.id===34&&t.by==='蓝毒'&&t.kind==='skill')&&
    frame.final.some(t=>t.id===29&&t.by==='自身流失')&&last?.hp>0&&last.src==='白金';
  return {throwers:a.logs.filter(o=>o.spawn==='L7'),drop,remove,decisive:fatal??null,
    finish:{lanes,hit,frameHit:last,frameLanes:frame.final.filter(o=>[29,34].includes(o.id)),split},
    frame:{ok:frame.ok,kills:frame.kills,spans:frame.spans,caught:frame.caught,lost:frame.lost,end:frame.end},
    counters:blue.casts.map(at=>({at,kills:a.logs.filter(o=>o.at<=at).length}))};
}
export async function drawClassic(d,q,opts,progress=()=>{}){
  const {budget=12000,workers=6,finalists=12,samples=256,seed=30169,profile='precision'}=opts;
  const start=performance.now(),{known,plans,available}=classicPool(d,q,opts);
  const stats={core:classicTitle,generated:plans.length,gridAvailable:available,seeded:Number(known),
    themeBeforeCombat:plans.length,coarsePass:0,screened:0,uniqueRoutes:0,verified:0,shortlisted:0,rendered:0};
  const stop=(state,item=null)=>({state,stats,elapsedMs:Math.round(performance.now()-start),item});
  if(!plans.length)return stop('not_found');
  const scan=(plans,checks,detail=false)=>runGroups(d,plans,checks,{workers,roster,detail});
  progress('screening',stats);
  const raw=await scan(plans,screening,true),routes=new Set();
  stats.cores=raw.width;stats.coarsePass=raw.passes;
  const passed=raw.best.filter(r=>r.score===screening.length);
  stats.screened=passed.length;
  for(const r of passed)routes.add(tiny(r.p));stats.uniqueRoutes=routes.size;
  if(!passed.length)return stop(raw.passes?'no_verified':'not_found');
  const source=passed.slice(0,finalists);
  if(known&&!source.some(o=>slug(o.p)===slug(classicPreset))){
    const found=passed.find(o=>slug(o.p)===slug(classicPreset));
    if(found){if(source.length>=finalists)source.pop();source.push(found);}
  }
  progress('retiming',stats);
  const more=budget>=16?adjust(d,q,source,Math.min(1200,Math.floor(budget*.08))):[];
  const sub=more.length?await scan(more,screening):{best:[]};
  stats.refined=more.length;stats.refinedPass=sub.best.length;
  // Preserve each cast schedule through the first timing screen. Run
  // frames and held-out tests only on finalists.
  const unique=new Map();
  for(const a of [...source,...sub.best]){
    const id=tiny(a.p)+'@'+a.p.find(o=>o.code==='E').at+'#'+a.p.find(o=>o.code==='B').casts.join('/');
    const previous=unique.get(id);
    if(!previous||previous.p[0].at>a.p[0].at)unique.set(id,a);
  }
  if(known&&source.some(o=>slug(o.p)===slug(classicPreset))&&!Array.from(unique.values()).some(o=>slug(o.p)===slug(classicPreset)))
    unique.set('seed',source.find(o=>slug(o.p)===slug(classicPreset)));
  const sorted=[...unique.values()];
  const probes=Math.min(samples,96);
  const rank=await scan(sorted.map(o=>o.p),[{},...classicVariants(probes,seed)],true);
  stats.sampled=rank.total;stats.perSample=probes;
  progress('checking',stats);
  const qualified=[],clocks=new Map(),groupBy=r=>tiny(r.p)+'@'+r.p.find(o=>o.code==='E').at;
  for(const row of rank.best){
    const id=groupBy(row);if(!clocks.has(id))clocks.set(id,row);
  }
  const entries=[...clocks.values(),...rank.best.filter(r=>clocks.get(groupBy(r))!==r)].slice(0,finalists);
  const tieBreakers=await scan(entries.map(r=>r.p),[{},...classicVariants(Math.min(samples,384),seed)],true);
  stats.rechecked=tieBreakers.best.length;stats.perRecheck=Math.min(samples,384);
  for(const row of tieBreakers.best){
    const plan=externalPlan(d,row.p),sim=validateFrost(d,q,plan);stats.verified++;
    if(!sim.eligible||!sim.headline.ok||!sim.checks.at(-1).ok)continue;
    if(profile==='stable'&&(!sim.allPassed||lostCases(sim.sensitivity)))continue;
    const proof=compareClassic(d,row.p);
    if(!proof.frame.ok||!proof.drop.every(x=>x.leaks))continue;
    qualified.push({row,sim,proof});
  }
  // A visible two-lane finish and a cast that changes the outcome are
  // secondary to the fixed theme, legal actions and two successful models.
  qualified.sort((a,b)=>Number(!!b.proof.decisive)-Number(!!a.proof.decisive)||
    Number(b.proof.finish.split)-Number(a.proof.finish.split)||b.row.score-a.row.score||
    (b.sim.held+b.sim.grid.held)-(a.sim.held+a.sim.grid.held)||a.row.p[0].at-b.row.p[0].at||
    slug(a.row.p).localeCompare(slug(b.row.p)));
  progress('sensitivity',stats);
  for(const {row,sim,proof} of qualified){
    const p=row.p,grid=frameGrid(),lost=[];
    for(const [i,settings] of grid.entries())if(!frameCheck(d,p,settings).ok)lost.push(i);
    const stress=await scan([p],[{},...classicVariants(samples,seed)],true);
    const bad=stress.best[0].fail.filter(i=>i>0).map(i=>i-1);
    if(profile==='stable'&&(bad.length||lost.length))continue;
    const id=slug(p);stats.shortlisted=1;
    return stop('precision_candidate',{key:id,headline:sim.headline,title:classicTitle,notes:classicNotes(d),p,
      plan:sim.plan,steps:sim.main.steps,actions:sim.main.actions,kills:sim.main.kills,leaks:sim.main.leaks,proof,
      checks:{fixed:[sim.held,sim.checks.length],cross:[sim.grid.held,sim.grid.total],frames:[grid.length-lost.length,grid.length],
        missedFrames:lost,jitter:[samples-bad.length,samples],jitterMisses:bad.slice(0,20),seed},
      usedPreset:known&&id===slug(classicPreset),matchesPreset:id===slug(classicPreset),rendered:false});
  }
  return stop('no_verified');
}
