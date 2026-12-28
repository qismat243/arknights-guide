import {isDeepStrictEqual as equal} from 'node:util';
import {contentId,ensure} from '../catalog/source.mjs';
import {validStamp} from '../library/fast.mjs';
import {layoutH,runH} from './core.js';
import {individualH,gridH,checkH} from './checks.js';

// Store the compact player instructions, not captured frames. One step is a
// deployment. The full action stream also contains skill triggers and retreats.
export function archiveH(d,r){
  const {main:m,team}=r;
  const steps=m.actions.filter(a=>['deploy','redeploy'].includes(a.kind)).map((a,i)=>{
    const u=team[a.index],o=d.pool[u.code];
    return {n:i+1,name:u.name,operatorId:u.id,action:a.kind,at:a.at,cell:u.cell,facing:u.facing,
      row:7-u.y,col:u.x,elite:2,level:u.level,potential:1,trust:true,module:o.gearId,gear:u.gear,gearName:u.gearName,
      skillId:u.skillId,skillName:u.skill.name,skillType:u.skill.kind,skillLevel:u.sl,skill:u.number,
      pass:u.pass,cost:u.cost,dp:a.dp,...(u.pass>1?{from:a.from,waited:a.waited,cooldown:u.cooldown}:{})};
  });
  const actions=m.actions.map(({kind,...a})=>({action:kind,...a}));
  return {...r,sceneDigest:d.digest,baseline:contentId([steps,actions,m.phases,m.details,m.stats,m.rain,m.losses,m.deaths,m.escaped]),
    main:{...m,steps,actions,units:m.details,remaining:39-m.kills-m.leaks,peakSlots:m.peak,
      casualties:m.deaths.map(v=>v.name),firstLeak:m.losses[0]?.at??null},
    manualActions:actions.filter(a=>!['deploy','redeploy'].includes(a.action)).length};
}
export function validateH(d,q,plan,{n=0,seed}={}){
  ensure(Number.isInteger(n)&&n>=0&&n<=4096,'扰动组数越界');
  return archiveH(d,checkH(d,q,plan,{n,seed}));
}
export function restoreH(d,g,q,{onlyRobust=true}={}){
  const m=g.summary;
  if(g.kind!=='simulation'||!m?.eligible||!m.perfect||g.rev!==d.rev||g.model!==d.model||g.stageId!==d.stageId||
    !validStamp(g)||m.sceneDigest!==d.digest||m.checks?.[1]!==individualH().length||m.grid?.[1]!==gridH().length)return null;
  const allPassed=m.checks[0]===m.checks[1]&&m.grid[0]===m.grid[1]&&(!m.sensitivity||m.sensitivity.held===m.sensitivity.total);
  if(onlyRobust&&(!allPassed||g.tags.includes('需复核')))return null;
  const team=layoutH(d,g.plan,q),old=layoutH(d,g.plan,g.request);
  if((q.finishBy??600)<(g.request.finishBy??600)||!equal(team.map(({deadline,...t})=>t),old.map(({deadline,...t})=>t)))return null;
  const main=runH(d,team,{trace:true});
  if(!main.eligible)return null;
  const sol=archiveH(d,{model:d.model,team,main,eligible:true,plan:g.plan,allPassed,minimum:m.minHp,held:m.checks[0],
    checkCount:m.checks[1],failed:m.failed,grid:{held:m.grid[0],total:m.grid[1],cases:[]},sensitivity:m.sensitivity});
  return sol.baseline===m.baseline&&equal(sol.main.steps,g.steps)?sol:null;
}
export function summaryH(sim){
  const a=sim.main;
  return {sceneDigest:sim.sceneDigest,baseline:sim.baseline,team:a.used,deployments:a.steps.length,
    redeployed:a.redeployed,movements:a.movements,evacuated:a.evacuated,civHit:a.civHit,deadCiv:a.deadCiv,
    phases:a.phases,baselineLow:a.low,lowest:a.lowInfo,missing:a.missing,invalid:a.invalid,unsupportedSummons:a.stats.remnant,
    rain:a.rain.map(v=>({at:Math.round(v.start*100)/100,created:v.created*6,clean:v.clean,blocked:v.blocked,civil:v.civil,pass:v.pass})),
    sensitivity:sim.sensitivity??null,finish:a.steps.at(-1)?.at??null};
}
