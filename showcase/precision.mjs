// Optical appeal is evaluated on the numerical combat log. Separate
// deterministic execution difficulty from effects that would require luck.
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {dataH8} from '../erebus/data.mjs';
import {runH,layoutH,contrastH} from '../erebus/core.js';
import {individualH,gridH,variationsH} from '../erebus/checks.js';
import {rngPool} from './pool.mjs';
import {opposite,seeds} from './rng.mjs';
import {measure} from './metrics.mjs';
import {inspectImpact,byAngle,impactVersion} from './impact.mjs';
import {headlineH,topicPolicy,topicVersion,topicLeaders} from './entry.mjs';
import {referenceVersion,assessTheme} from './novelty.mjs';
import {loadRanked,jobDir} from './sweep.mjs';
import {indexOf,digest} from './generate.mjs';
import {ensure} from '../catalog/source.mjs';
import {settingsH} from '../erebus/request.mjs';

const read=f=>JSON.parse(readFileSync(f,'utf8'));
const write=(file,x)=>{
  const temp=file+'.'+randomUUID()+'.tmp';
  writeFileSync(temp,JSON.stringify(x,null,2)+'\n');renameSync(temp,file);
};
const round=v=>Math.round(v*100)/100;
export function decisive(d,team,q,p,policy=topicPolicy(d.stageId)){
  const main=runH(d,team,{measure:true,trace:true,contacts:true,audit:q});
  if(!main.eligible)return null;
  const headline=headlineH(d,p,main,policy);
  if(!headline.ok)return null;
  const metrics=measure(main);
  const impact=inspectImpact(d,q,p,main);
  const tested=impact.examples.filter(x=>x.kind==='move'),causal={tested,proven:tested.length,impact:impact.score};
  const byName=main.actions.filter(o=>['skill','redeploy','deploy','retreat','stop'].includes(o.kind));
  const minGap=Math.min(...byName.slice(1).map((v,i)=>v.at-byName[i].at));
  const minHealth=main.lowInfo;
  return {headline,metrics,causal,impact,score:impact.score,minGap:round(minGap),minHealth,
    attacks:main.details.filter(o=>o.code==='L').reduce((n,o)=>n+o.attacks,0),rolls:main.rolls,
    result:{kills:main.kills,evacuated:main.evacuated,leaks:main.leaks,hurt:main.civHit,casualties:main.deaths.length,
      projectiles:main.stats.projectiles,cleared:main.stats.swallowed,blocked:main.stats.hitAlly,phases:main.phases,
      chip:main.logs.filter(e=>e.key==='命中黑蛇'&&e.phase===2).slice(-3),rain:main.rain.map(a=>[a.clean,a.blocked,a.civil,a.pass])},
    actions:main.actions};
}
const groups=(xs,width)=>Array.from({length:Math.ceil(xs.length/width)},(_,i)=>xs.slice(i*width,(i+1)*width));
export async function packTests(pool,p,trials,size=16){
  const rows=await pool.map(groups(trials,size).map((t,i)=>({id:i,p,trials:t})),{firstFailure:false,observe:true});
  const combine=(key)=>{
    const entries={};
    for(const {report:r} of rows)for(const [k,n] of Object.entries(r[key]??{}))entries[k]=(entries[k]??0)+n;
    return entries;
  };
  const valid=rows.filter(({report:r})=>r.passed);
  const bounds=key=>valid.length?[Math.min(...valid.map(o=>o.report[key][0])),Math.max(...valid.map(o=>o.report[key][1]))]:null;
  return {total:trials.length,passed:rows.reduce((v,o)=>v+o.report.passed,0),
    failed:rows.flatMap(({report:r,id})=>r.fails.map(a=>({...a,index:a.index+id*size}))).slice(0,5),
    finishers:combine('winners'),cleared:combine('ballTotals'),min:Math.min(...rows.map(o=>o.report.low)),
    bonus:bounds('proc'),seconds:bounds('seconds'),burst:bounds('burst'),first:bounds('first'),second:bounds('second')};
}
export function controlsH(d,q,p){
  const table={};
  for(const mode of ['stayCellT','stayCellH','stayCellL','hold','top','stayT','keepL']){
    let tm;try{tm=layoutH(d,contrastH(p,mode),{...q,requireMove:false,minRedeploys:0});}catch{continue;}
    const z=runH(d,tm,{trace:true});
    table[mode]={first:z.events.find(e=>['漏怪','平民受伤','倒下','召唤分支'].includes(e.key)),
      killed:z.kills,leaks:z.leaks,down:z.deaths.map(o=>o.name),civInjured:z.civHit,dead:z.deadCiv,branch:z.stats.remnant>0};
  }
  return table;
}
export function ranksReady(id){
  const p=join(jobDir(id),'precision.json');
  if(!existsSync(p))return null;
  const {hash,...body}=read(p);
  ensure(body.run===id&&hash===digest(body)&&(!body.winner||indexOf(body.winner.p)===body.winner.key),'极限操作记录校验失败');
  return body;
}
export async function precisionH(db,{run,workers=5,samples=512,seed=3910231,sourceLimit=24,force=false},progress=()=>{}){
  const {input,checked}=loadRanked(run);
  const dir=jobDir(run),d=dataH8(db,input.rev),q=settingsH(d,input.request);
  const prior=force?null:ranksReady(run);
  if(prior&&prior.topicVersion===topicVersion&&prior.impactVersion===impactVersion&&prior.referenceVersion===referenceVersion&&prior.scene===d.digest&&prior.samples===samples&&prior.seed===seed&&prior.sourceLimit===sourceLimit)return prior;
  ensure(Number.isInteger(samples)&&samples>=64&&samples<=8192&&Number.isSafeInteger(seed)&&seed>0,'抽样或种子越界');
  const clock=performance.now(),pool=rngPool(d,q,workers);
  const candidates=[],tested=[];
  const audition=input.policy?topicLeaders(checked):checked;
  try{
    // All old plans are resimulated, including when ranking an earlier
    // revision of the numerical rules. No prior victories are transferred.
    const shortlist=audition.sort((a,b)=>(b.causal?.impact??b.metrics.base)-(a.causal?.impact??a.metrics.base)).slice(0,sourceLimit);
    const plans=new Set();
    for(const {id,key,family,p} of shortlist){
      ensure(indexOf(p)===key,'候选摘要不符');
      if(plans.has(key))continue;plans.add(key);
      const baseline=decisive(d,layoutH(d,p,q),q,p,input.policy);
      if(!baseline||baseline.minGap<.2){tested.push({id,why:baseline?'操作间隔不足':'基准不通过'});continue;}
      candidates.push({id,key,family,p,...baseline});
    }
    // Hold all input times and phase triggers fixed in every test. Include
    // high and low envelopes and several policies for selecting bonus targets.
    const extremes=opposite();
    const tests=[{hz:60},...extremes,...seeds(24,seed^0x55cc7f)];
    const distinct=byAngle(topicLeaders(candidates),Math.min(8,sourceLimit));
    const result=await pool.map(distinct.map(a=>({id:a.id,p:a.p,trials:tests})),{firstFailure:true,observe:true},
      (done,total)=>progress({stage:'极端触发',done,total}));
    const list=[];
    for(const {id,report} of result){
      const c=candidates.find(o=>o.id===id);
      if(!report.ok){tested.push({id,key:c.key,score:c.score,why:'极端触发或高精度检查失败',first:report.fails[0]});continue;}
      list.push({...c,screen:report,theme:assessTheme(input.stage,c)});
    }
    let winner=null;
    for(const x of list.sort((a,b)=>Number(b.theme.status==='review')-Number(a.theme.status==='review')||b.score-a.score||a.key.localeCompare(b.key))){
      const cannotRoll=x.attacks===0&&x.screen.proc?.[1]===0;
      const sample=await packTests(pool,x.p,seeds(cannotRoll?1:samples,seed));
      if(sample.passed!==sample.total){tested.push({id:x.id,score:x.score,why:'随机序列出现失败',first:sample.failed[0]});continue;}
      // Timing stress is reported separately. Deliberately nerfing an
      // operator or changing enemy stats is not evidence of RNG dependence.
      const checks=individualH();
      const fixed=await packTests(pool,x.p,checks.map(([_,v])=>v),4);
      const grid=await packTests(pool,x.p,gridH(),6);
      const jitter=await packTests(pool,x.p,variationsH(164,input.seed),8);
      const controls=controlsH(d,q,x.p);
      winner={...x,sample,stress:{fixed,issues:fixed.failed.map(t=>checks[t.index][0]),grid,jitter},controls};
      break;
    }
    const report={run,state:winner?'precision_candidate':'not_found',topicVersion,impactVersion,referenceVersion,model:d.model,scene:d.digest,ref:d.rev,rev:d.rev,
      samples,seed,sourceLimit,request:q,reranked:plans.size,distinct:distinct.length,extremes:extremes.length,survived:list.length,
      elapsedMs:Math.round(performance.now()-clock),rendered:false,winner,tested,
      review:list.map(c=>({key:c.key,family:c.family,score:c.score,angle:c.impact.leading,theme:c.theme.status})),
      note:'固定操作轴先关闭随机追加，再测强制触发与选敌、固定时序随机序列。不能证明实机所有分支。压力项单列。'};
    write(join(dir,'precision.json'),{...report,hash:digest(report)});
    return report;
  }finally{await pool.close();}
}
