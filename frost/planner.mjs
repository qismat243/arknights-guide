// Core challenge first, then deterministic clear, then the local payoff.
// Never attach a viewer to a search result.
import {compileFrost,runFrost} from './engine.mjs';
import {frameCheck} from './frame-check.mjs';
import {ordered,preset,externalPlan,compareTrio,validateFrost,frameGrid,frostChecks,frostGrid,variants} from './checks.mjs';
import {linePlans,runGroups} from './grid.mjs';
import {lostCases} from './evidence.mjs';
import {classifyTeam} from '../showcase/headline.js';
import {ensure,contentId} from '../catalog/source.mjs';
export const format='frost/search-3';
export const slug=p=>contentId(p).slice(0,18);
export const frostTitle='H6-2 · 开服三速射手 · 同排忍宗 · 三步';
export const frostNote='三人都在第 4 行，只操作三次部署。白金二技能、能天使三技能、蓝毒一技能。投掷手始终在第 7 行。用当前模组，一潜、精二满级、满信赖、专三。仅数值候选，尚未实战。';
export const tierNotes=d=>[...ordered].every(k=>d.pool[k].potential===1)?frostNote:
  frostNote.replace('一潜、',[...ordered].map(k=>d.pool[k].name+d.pool[k].potential+'潜').join('、')+'，');
export const frostTags=['绝境作战','全狙击','速射手','开服干员','三人','同排','忍宗','零阻挡','三步','不靠随机','待实战'];
export const screening=[{},{raw:true},{delay:1},{other:true},{padding:0},{wind:.55,flight:6},{bless:false},{slow:1.04},{autoLag:.3,cycleLag:.1}];
export const tiny=p=>p.map(a=>a.code+a.cell+a.facing).join('/');
const compare=(a,b)=>b.score-a.score||b.minimum-a.minimum||b.base-a.base||slug(a.p).localeCompare(slug(b.p));
function fits(p,q){
  return (!q.onlyCells?.length||p.every(o=>q.onlyCells.includes(o.cell)))&&p.at(-1).at<=(q.finishBy??600);
}
function pools(d,q,budget,seed,usePreset){
  // Reservoir sample to avoid filling small budgets with one fixed order.
  let state=seed>>>0,seen=0;
  const out=[],known=usePreset&&fits(preset,q),keep=budget-Number(known);
  if(keep>0)for(const p of linePlans(d)){
    if(!fits(p,q))continue;
    seen++;
    if(out.length<keep)out.push(p);
    else{
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const i=Math.floor(state/4294967296*seen);
      if(i<keep)out[i]=p;
    }
  }
  if(known)out.unshift(preset);
  return {plans:out,available:seen,known};
}
function tight(d,q,row){
  if(!fits(row.p,q))return false;
  if(q.maxTime==null&&q.maxSecondsOnField==null&&q.maxAttacksPerDeploy==null)return true;
  const z=runFrost(compileFrost(d,{roster:ordered}),row.p,{trace:true});
  return z.ok&&z.time<=(q.maxTime??Infinity)&&z.style.facts.longest<=(q.maxSecondsOnField??Infinity)&&
    z.style.facts.maxAttacks<=(q.maxAttacksPerDeploy??Infinity);
}
export function firstFrost(d,q,{manual,budget=120,useLibrary=true,solutions=1,finalists=3}={}){
  if(manual)return {results:[validateFrost(d,q,manual)]};
  const quick=useLibrary&&solutions===1&&q.objective!=='fast_clear'&&q.prefer!=='early'&&fits(preset,q);
  if(quick){
    const check=validateFrost(d,q,externalPlan(d,preset));
    if(check.eligible&&check.allPassed)return {results:[check],search:{screened:1,screenPass:1,checked:1,
      stressRuns:check.checks.length+check.grid.total,cacheHit:false,seeded:true,rendered:0}};
  }
  const {plans,known}=pools(d,q,budget,731,useLibrary&&!quick);
  const g=compileFrost(d,{roster:ordered}),top=[];
  let used=0,passed=0;
  for(const p of plans){
    const z=runFrost(g,p,{stop:true});used++;
    if(!z.ok||!tight(d,q,{p}))continue;
    passed++;
    top.push({p,score:Number(p===preset),minimum:z.margin,base:z.margin,time:z.time});
    if(p===preset&&solutions===1&&q.objective!=='fast_clear'&&q.prefer!=='early')break;
  }
  const results=[];
  const orderedRows=top.sort((a,b)=>q.objective==='fast_clear'?a.time-b.time||compare(a,b):
    q.prefer==='early'?a.p.at(-1).at-b.p.at(-1).at||compare(a,b):compare(a,b));
  let checked=0;
  for(const row of orderedRows.slice(0,Math.max(finalists,solutions))){
    const r=validateFrost(d,q,externalPlan(d,row.p));checked++;
    if(r.eligible)results.push(r);
    if(results.filter(x=>x.allPassed).length>=solutions)break;
  }
  return {results:results.sort((a,b)=>Number(b.allPassed)-Number(a.allPassed)).slice(0,solutions),
    search:{screened:used,screenPass:passed,checked,stressRuns:checked*120,cacheHit:false,seeded:known,rendered:0}};
}
function candidates(rows,n){
  const keys=new Set(),list=[];
  for(const row of rows){
    const key=tiny(row.p);
    if(keys.has(key))continue;
    keys.add(key);list.push(row);if(list.length>=n)break;
  }
  return list;
}
// Refine the deployment clock independently of route selection. A cooldown
// changes with the time of the relevant deployment, not with the team's
// last deployment. Allow an earlier first member without shifting the rest.
export function refineTimes(d,rows,q,limit=2000){
  const more=[],seen=new Set(rows.map(slug));
  const offsets=[-1,1,-2,2,0,-.5,.5,-1.5,1.5,-3,3];
  for(const shift of offsets)for(const source of rows){
    const i=source.findIndex(a=>a.code==='E');
    const s=source[i].at+shift;
    const earliest=d.pool[source[0].code].cost-d.initial;
    const possible=[source[0].at+shift,source[0].at,earliest];
    for(let t=Math.ceil(earliest/5)*5;t<source[1].at;t+=5)possible.push(t);
    for(const t of new Set(i===0?[s]:possible)){
      const p=source.map(o=>({...o,at:o.at+shift}));
      p[0].at=t;p[i].at=s;
      let due=-d.initial,prev=-1,legal=true;
      for(const a of p){
        due+=d.pool[a.code].cost;
        if(a.at<due||a.at<prev+1){legal=false;break;}prev=a.at;
      }
      if(!legal||!fits(p,q))continue;
      const key=slug(p);
      if(seen.has(key))continue;
      seen.add(key);more.push(p);
      if(more.length>=limit)return more;
    }
  }
  return more;
}
export async function drawFrost(d,q,options={},progress=()=>{}){
  const {workers=6,budget=12000,seed=30169,finalists=12,profile='precision',samples=256}=options;
  const initial=classifyTeam({stage:d.code,team:[...ordered].map(k=>d.pool[k]),fewMax:1});
  ensure(initial.topics.some(t=>t.id==='profession')&&[...ordered].every(k=>d.pool[k].branch==='fastshot'),
    '当前干员数据不符合全速射手核心');
  const begin=performance.now();
  const {plans,available,known}=pools(d,q,budget,seed,options.useLibrary!==false);
  const stats={generated:plans.length,gridAvailable:available,seeded:Number(known),core:'开服三速射手，同排忍宗，三步',
    themeBeforeCombat:plans.length,coarsePass:0,screened:0,uniqueRoutes:0,verified:0,shortlisted:0,rendered:0};
  const stop=(state,item=null)=>({state,stats,elapsedMs:Math.round(performance.now()-begin),item});
  if(!plans.length)return stop('not_found');
  progress('screening',stats);
  const batch=await runGroups(d,plans,screening,{workers});
  stats.cores=batch.width;stats.coarsePass=batch.passes;
  const passed=batch.best.filter(t=>tight(d,q,t));
  stats.screened=passed.length;stats.uniqueRoutes=new Set(passed.map(o=>tiny(o.p))).size;
  if(!passed.length)return stop('not_found');
  // Each finalist has already cleared all nine inexpensive checks. Reserve
  // capacity for distinct deployments before considering timing variants.
  const chosen=candidates(passed,finalists).map(o=>o.p);
  if(known&&passed.some(o=>slug(o.p)===slug(preset))&&!chosen.some(o=>slug(o)===slug(preset))){
    if(chosen.length>=finalists)chosen.pop();
    chosen.push(preset);
  }
  progress('checking',stats);
  const combined=[...frostChecks().map(t=>t[1]),...frostGrid()];
  const retest=await runGroups(d,chosen,combined,{workers,detail:true});
  stats.verified=retest.total;
  let finalistsAll=retest.best;
  const refineLimit=Math.min(2400,Math.floor(budget*.08));
  if(refineLimit>0&&!retest.best.some(c=>!c.fail.length)){
    const tuned=refineTimes(d,chosen,q,refineLimit);
    stats.refined=tuned.length;progress('retiming',stats);
    if(tuned.length){
      const test=await runGroups(d,tuned,screening,{workers});
      const additional=test.best.filter(row=>tight(d,q,row));
      stats.refinedPass=additional.length;
      if(additional.length){
        // Stop retesting a new clock on the first failed preset. Full
        // sensitivity checks are only for candidates that survived.
        const extra=await runGroups(d,additional.map(r=>r.p),combined,{workers});
        stats.verified+=extra.total;
        finalistsAll=extra.best.map(c=>({...c,fail:[]})).concat(finalistsAll);
      }
    }
  }
  stats.fixedPass=finalistsAll.filter(c=>!c.fail.length).length;
  const ranked=[];
  for(const c of finalistsAll.slice(0,Math.max(finalists,4))){
    if(profile==='stable'&&c.fail.length)continue;
    const sim=validateFrost(d,q,externalPlan(d,c.p));
    if(!sim.eligible||!sim.headline?.ok||!sim.checks.at(-1).ok||!sim.main.style.ok)continue;
    if(profile==='stable'&&(!sim.allPassed||lostCases(sim.sensitivity)))continue;
    const proof=compareTrio(d,c.p);
    // Prefer a timing decision that changes the result in two implementations.
    const effect=Number(!!proof.earlier)+Number(proof.drop.every(x=>x.leaks>0));
    ranked.push({...c,sim,proof,effect});
  }
  ranked.sort((a,b)=>Number(b.sim.allPassed)-Number(a.sim.allPassed)||b.score-a.score||
    (q.objective==='fast_clear'?a.sim.main.time-b.sim.main.time:q.prefer==='early'?a.p.at(-1).at-b.p.at(-1).at:0)||
    b.effect-a.effect||compare(a,b));
  progress('sensitivity',stats);
  for(const row of ranked){
    const grid=frameGrid(),lost=[];
    for(const [j,opt] of grid.entries())if(!frameCheck(d,row.p,opt).ok)lost.push(j);
    const sensitivity=await runGroups(d,[row.p],[{},...variants(samples,seed)],{workers:1,detail:true});
    const bad=sensitivity.best[0].fail.filter(i=>i>0).map(i=>i-1);
    if(profile==='stable'&&(bad.length||lost.length))continue;
    const {sim,proof}=row;
    stats.shortlisted=1;
    const item={key:slug(row.p),headline:sim.headline,title:frostTitle,notes:tierNotes(d),
      p:row.p,plan:sim.plan,steps:sim.main.steps,kills:sim.main.kills,leaks:sim.main.leaks,proof,
      checks:{fixed:[sim.held,sim.checks.length],cross:[sim.grid.held,sim.grid.total],frames:[grid.length-lost.length,grid.length],
        missedFrames:lost,jitter:[samples-bad.length,samples],jitterMisses:bad.slice(0,20),seed},
      usedPreset:known&&slug(row.p)===slug(preset),matchesPreset:slug(row.p)===slug(preset),rendered:false};
    return stop('precision_candidate',item);
  }
  return stop('no_verified');
}
