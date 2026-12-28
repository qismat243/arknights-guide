// Reuse numerical results only after checking the exact plan, its inputs and
// constraint-independent combat outcomes. Never manufacture stress trials.
import {isDeepStrictEqual as equal} from 'node:util';
import {model} from '../catalog/db.mjs';
import {contentId} from '../catalog/source.mjs';
import {PATRIOT_ID,PATRIOT_MODEL} from '../patriot/data.mjs';
import {makeTeam,simulate718} from '../patriot/engine.js';
import {patriotChecks,patriotGrid} from '../patriot/checks.js';
import {roster} from '../src/roster.js';
import {prepareStage} from '../src/stage.js';
import {simulate} from '../battle-sim.js';
import {scenarios,stressGrid} from '../src/checks.js';
import {checkPlan,accept} from '../solver.js';

export function validStamp(record){
  const {id,revision,saved,parent,digest,...body}=record;
  return digest===contentId(body);
}
export function skipFailed(records,trials,rev){
  const latest=new Map();
  for(const t of trials){
    if(t.rev!==rev)continue;
    const k=t.id+'#'+t.revision;
    if(!latest.has(k)||latest.get(k).recorded<t.recorded)latest.set(k,t);
  }
  return records.filter(g=>latest.get(g.id+'#'+g.revision)?.result!=='failed');
}
function compatible(g,s,req,checks,grid){
  const m=g.summary;
  if(g.rev!==s.rev||g.model!==(s.id===PATRIOT_ID?PATRIOT_MODEL:model)||g.stageId!==s.id||
     g.kind!=='simulation'||!m?.eligible||!m.perfect||g.tags.includes('需复核')||!validStamp(g))return false;
  // Tightening a cutoff could invalidate an older stress test even if the
  // nominal run is fine. Relaxing a cutoff is safe.
  if((req.noDeaths??true)&&g.request.noDeaths===false)return false;
  const horizon=s.id===PATRIOT_ID?600:180;
  if((req.finishBy??horizon)<(g.request.finishBy??horizon)&&s.id!==PATRIOT_ID)return false;
  return equal(m.checks,[checks,checks])&&equal(m.grid,[grid,grid])&&m.failed?.length===0;
}
function revive(g,main){
  const m=g.summary;
  if(!equal(main.steps,g.steps)||main.kills!==m.kills||main.time!==m.time||main.leaks!==m.leaks||
     main.remaining!==m.remaining||!equal(main.casualties,m.casualties))return null;
  return {plan:g.plan,main,eligible:true,allPassed:true,minimum:m.minHp,held:m.checks[0],
    checkCount:m.checks[1],failed:m.failed,manualActions:m.manualActions,
    grid:{held:m.grid[0],total:m.grid[1],cases:[]},...(m.reserve?{reserve:m.reserve,model:g.model}:{})};
}
function matchBoss(g,data,q){
  if((q.challenge??'idle')!==(g.request.challenge??'idle'))return null;
  if(q.devices&&!equal(q.devices,g.request.devices))return null;
  if(q.bench&&!equal(q.bench,g.request.bench??[]))return null;
  const request={...q,bench:g.request.bench??[],training:{...g.request.training,...q.training}};
  if(g.request.devices)request.devices=g.request.devices;
  // Caps are not permission to change the user's explicitly specified
  // per-person training, trust or potential. Never assume extra potential.
  for(const [name,old] of Object.entries(g.request.training??{})){
    if((old.potential??1)!==(q.training?.[name]?.potential??1))return null;
    if(old.trust===true&&q.trust===false&&q.training?.[name]?.trust!==true)return null;
    request.training[name]={...old,...q.training?.[name]};
  }
  const a=makeTeam(data,g.plan,request),b=makeTeam(data,g.plan,g.request);
  if(!equal(a,b))return null;
  return {request,run:()=>simulate718(data,a,{trace:true}),stars:a.map(u=>data.pool[u.name].stars),
    burden:a.reduce((n,u)=>n+u.level+10*Math.max(0,u.skillLevel-7),0)};
}
function matchGeneral(g,data,req,ctx,pool,gate){
  if((req.challenge??'idle')!==(g.request.challenge??'idle'))return null;
  const {ops,q}=pool,units=checkPlan(ctx,ops,q,g.plan);
  const prev=roster(data,ctx.s,g.request);
  if(!equal(units,checkPlan(ctx,prev.ops,prev.q,g.plan)))return null;
  const unique=units.filter(u=>u.previous==null);
  return {request:req,stars:unique.map(u=>u.rarity),burden:unique.reduce((n,u)=>n+u.level,0),
    run:()=>simulate(ctx,ops,g.plan,{trace:true,...(gate?{audit:req}:{})})};
}
function rank(row,goal){
  const m=row.g.summary,people=row.stars.length,rarity=row.stars.reduce((a,b)=>a+b,0);
  const base=[people,row.burden,-m.minHp,m.finish];
  if(goal==='show'&&row.request.challenge==='maneuver'){
    const back=m.actions.filter(a=>a.action==='redeploy');
    const useful=back.filter(a=>a.cell!==a.from&&m.split[a.index].kills>0&&m.split.slice(0,a.index).some(v=>v.name===a.name&&v.kills>0));
    return [people,-Math.min(2,useful.length),back.length-useful.length,...base];
  }
  if(goal==='show'&&m.actions){
    const locations=new Set(row.g.steps.map(s=>s.cell)).size;
    const shares=(m.split??[]).map(k=>k.kills/m.total);
    const diversity=1-shares.reduce((a,b)=>a+b*b,0);
    return [people,Number(shares.includes(0)),-Math.min(2,m.actions.filter(a=>a.action==='skill').length),-diversity-.02*locations,...base];
  }
  if(goal==='show'&&m.phases)return [people,-m.minHp,row.g.steps.length];
  if(m.devices&&goal==='few')return [people,-m.minHp,m.time,row.burden];
  if(goal==='early')return [m.finish,...base];
  if(goal==='low')return [Math.max(...row.stars),rarity,...base];
  if(goal==='safe')return [-m.minHp,...base];
  return base;
}
export function reuse(s,data,req,guides,n,gate){
  const boss=s.id===PATRIOT_ID;
  const ctx=boss?null:prepareStage(data,s.code),pool=boss?null:roster(data,ctx.s,req);
  const grid=boss?patriotGrid().length:stressGrid(ctx.s).length,options=[];
  for(const g of guides){
    const count=boss?patriotChecks(g.plan,g.request.devices).length:scenarios(g.plan,ctx.s).length;
    if(!compatible(g,s,req,count,grid))continue;
    try{
      const candidate=boss?matchBoss(g,data,req):matchGeneral(g,data,req,ctx,pool,gate);
      if(candidate)options.push({g,...candidate});
    }catch(e){
      // A saved placement can be incompatible with this request.
      if(e instanceof TypeError||e instanceof ReferenceError)throw e;
    }
  }
  if(gate)for(let i=options.length-1;i>=0;i--){
    const item=options[i];
    item.main=item.run();
    if(!gate(item.main,item.g.plan,item.g.summary.reserve))options.splice(i,1);
  }
  for(const item of options)item.rank=rank(item,pool?.q.prefer??req.prefer??'few');
  options.sort((a,b)=>{for(const [i,v] of a.rank.entries())if(v!==b.rank[i])return v-b.rank[i];return 0;});
  const picked=[],seen=new Set();
  let attempts=0;
  for(const item of options){
    const {g,request}=item,key=contentId([g.plan,g.steps,g.summary.reserve,g.summary.devices]);
    if(seen.has(key))continue;
    attempts++;
    const main=item.main??item.run();
    if(!equal(g.summary.devices,main.devices)||!equal(g.summary.actions,main.actions))continue;
    if(!(boss?main.eligible:accept(pool.q,main)))continue;
    const result=revive(g,main);
    if(!result)continue;
    seen.add(key);picked.push({g,request,result});
    if(picked.length>=n)break;
  }
  return {picked,ctx,pool,attempts};
}
