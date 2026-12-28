import {runFrost,compileFrost,prepareFrost} from './engine.mjs';
import {frameCheck} from './frame-check.mjs';
import {rulesFor,styleReport} from '../styles/rules.js';
import {classifyTeam} from '../showcase/headline.js';
import {ensure} from '../catalog/source.mjs';
import {knownStress} from './evidence.mjs';

export const ordered='PEb';
export const actors=d=>d.noModules?'PEB':ordered;
export const preset=[
  {code:'P',cell:'H4',facing:'W',at:10,casts:[]},
  {code:'E',cell:'C4',facing:'S',at:32,casts:[]},
  {code:'b',cell:'D4',facing:'S',at:34,casts:[]}
];
export const defaultFrost={stage:'H6-2',challenge:'frost',strict:true,maxLeaks:0,noDeaths:true,elite:2,level:90,
  skillLevel:10,trust:true,onlyClasses:['SNIPER'],styles:['ninja','no_rng','no_block','idle'],maxOperators:3,
  required:['白金','能天使','蓝毒']};
export function frostChecks(){return [
  ['基准',{}],['60 Hz',{hz:60}],['表内时间',{raw:true}],['另一条等长路线',{other:true}],
  ['无碰撞外扩',{padding:0}],['弹道较慢',{wind:.5,flight:5}],['移速增加',{speed:1.04}],
  ['移速下降',{speed:.96}],['输出减少',{output:.94}],['生命增加',{hp:1.04}],['不计毒伤',{venom:0}],
  ['不计初毒倍率',{doublePoison:false}],['不计队友祝福',{bless:false}],['每轮只叠一层',{stackPerAttack:true}],
  ['不计蓄力',{charge:0}],['开技重置攻击',{reset:true}],['按预计进门秒数索敌',{target:'timer'}],
  ['全体晚一秒',{delay:1}],['自动技能启动偏晚',{cycleLag:.15,autoLag:.3}],['攻击间隔延长',{slow:1.04}],
  ['不计能天使模组攻速',{angelSpeed:-8}],['改连续流失',{drain:'continuous',poisonContinuous:true}],['倒序破同优先级',{reverse:true}]
];}
export function frostGrid(){
  const out=[];
  for(const raw of [false,true])for(const other of [false,true])for(const speed of [.96,1,1.04])
    for(const padding of [0,.1])for(const delay of [0,1])for(const slowShot of [false,true]){
      out.push({raw,other,speed,padding,delay,...(slowShot?{autoLag:.2,cycleLag:.1,flight:6,first:.7,wind:.56,reset:true,doublePoison:false}:{})});
    }
  return out;
}
export function frameGrid(){
  const out=[];
  for(const hz of [30,60])for(const raw of [true,false])for(const other of [false,true])
    for(const speed of [1,.985,1.015])for(const reset of [true,false])for(const fast of [true,false])
      out.push({hz,raw,other,reset,speed,burstSpread:hz/30*(fast?1:2),wind:fast?.27:.48,flight:fast?12:7});
  return out;
}
export function variants(n,seed=2348190){
 let st=seed;const pick=(a,b)=>{st=(Math.imul(st,1664525)+1013904223)>>>0;return +((st/4294967296)*(b-a)+a).toFixed(5);};
 return Array.from({length:n},(_,i)=>({raw:i%2===0,other:Math.floor(i/2)%2===1,first:pick(.15,.83),wind:pick(.15,.60),flight:pick(5,13),padding:pick(.02,.13),
 reverse:pick(0,1)>.5,cycleLag:pick(0,.14),autoLag:pick(0,.24),doublePoison:pick(0,1)>.3,exit:pick(.24,.49),slow:pick(.98,1.045),speed:pick(.974,1.027),
 reset:pick(0,1)>0.55,charge:pick(.80,1.03),angelSpeed:pick(0,1)>.75?-8:0,pierce:pick(.84,1),deployOffsets:[pick(-.36,.36),pick(-.36,.36),pick(-.36,.36)],output:pick(.98,1.01),
 target:pick(0,1)>.8?'timer':undefined,drain:pick(0,1)>.5?'continuous':undefined,poisonContinuous:pick(0,1)>.5}));
}

export function frameVariants(n,seed){
  return variants(n,seed).map((t,i)=>({hz:30,raw:t.raw,other:t.other,speed:t.speed,reset:t.reset,
    wind:t.wind,flight:t.flight,pad:t.padding,offsets:t.deployOffsets,first:t.first,exit:t.exit,slow:t.slow,
    cycleLag:t.cycleLag,autoLag:t.autoLag,output:t.output,burstSpread:i%3,intervalRound:i%5===4?'ceil':'round'}));
}

export function compareTrio(d,p){
  const g=compileFrost(d,{roster:ordered});
  const frame=frameCheck(d,p),good=runFrost(g,p,{trace:true});
  const angel=p.find(o=>o.code==='E'),offset=p.findIndex(a=>a.code==='E');
  const changes=[];
  for(const diff of [-5,-4,-3,-2,-1,0,1,2,3,4]){
    const q=structuredClone(p);q[offset].at=angel.at+diff;
    try{prepareFrost(g,q);}catch{continue;}
    const x=runFrost(g,q,{trace:true}),y=frameCheck(d,q);
    changes.push({diff,at:q[offset].at,kills:x.kills,frameKills:y.kills,
      lost:x.logs.filter(o=>o.kind==='leak').map(o=>o.id),frameLost:y.lost.map(o=>o.id),
      end:y.spans[offset].trigger[4]==null?null:y.spans[offset].trigger[4]+d.pool.E.duration,
      over:x.hits.filter(o=>o.id===33&&o.by==='能天使'&&o.skill).length,
      frameOverHits:y.trace.filter(o=>o.id===33&&o.src==='能天使'&&o.skill).length});
  }
  const drop=p.map((o,i)=>{
    const q=p.filter((_,j)=>j!==i),x=runFrost(g,q);
    return {omit:d.pool[o.code].name,kills:x.kills,leaks:x.leaks,first:x.firstLeak};
  });
  const throwers=good.logs.filter(o=>o.spawn==='L7');
  const next=good.logs.find(o=>o.id===33);
  const first=good.hits.filter(o=>o.id===33);
  const earlier=changes.findLast(c=>c.diff<0&&c.lost.length===1&&c.lost[0]===33&&c.frameLost.length===1&&c.frameLost[0]===33);
  return {throwers,drop,next,first,changes,earlier,frame};
}
export function externalPlan(d,p){
  return p.map(a=>({name:d.pool[a.code].name,cell:a.cell,facing:a.facing,skillId:d.pool[a.code].skillId,earliest:a.at,
    ...(a.casts.length?{casts:a.casts.map(at=>({after:'start',at}))}:{})}));
}
export function readTrio(d,plan){
  ensure(plan?.length===3,'当前专项只复算三名开服速射手');
  const codes=[...actors(d)];
  const p=plan.map(a=>{
    ensure(Object.keys(a).every(k=>['name','cell','facing','earliest','skillId'].includes(k)||k==='casts'&&d.noModules),'只接受部署与已适配的蓝毒二技能');
    const code=codes.find(k=>d.pool[k].name===a.name);
    ensure(code&&(!a.skillId||d.pool[code].skillId===a.skillId),'该干员或技能不在开服三速射手专项');
    const times=a.casts??[];
    ensure(!times.length||code==='B'&&times.every(t=>[undefined,'start'].includes(t.after)&&t.stop==null&&Number.isFinite(t.at)),'蓝毒仅接受从开局计时的瞬时开技指令');
    return {code,cell:a.cell,facing:a.facing,at:a.earliest,casts:times.map(t=>t.at)};
  });
  ensure(p.every(o=>o.cell[1]==='4'),'三人都要在第 4 行');
  prepareFrost(compileFrost(d,{roster:actors(d)}),p);return p;
}
export function auditTrio(d,p,q){
  const g=compileFrost(d,{roster:actors(d)}),x=runFrost(g,p,{trace:true}),stints=x.style.stints;
  const lineup=new Set(p.map(a=>d.pool[a.code].name));
  const r=rulesFor(q);
  const report=styleReport(q,{complete:x.ok,stints,peak:p.length,actions:x.actions.length,inputs:x.actions,time:x.time,damageEvents:0,avoided:0,
    blocks:0,heals:0,externalKills:x.external,rolls:0,noRng:true,nonDeploymentActions:x.actions.length-p.length});
  const legal=r.required.every(n=>lineup.has(n))&&p.at(-1).at<=(q.finishBy??600)&&
    p.reduce((n,o)=>n+d.pool[o.code].cost,0)<=(q.maxCost??999);
  return {x,report,legal};
}
export function settingsFrost(d,req){
  ensure(!d.noModules||!req.strict&&req.challenge!=='idle'&&req.allowManualEquipped!==false,'无模组专项需要蓝毒二技能，不能指定挂机');
  ensure([undefined,'idle','frost'].includes(req.challenge)&&!req.core&&!req.bench&&!req.devices&&!req.maxDevices&&!req.supportStars&&
    !req.minRedeploys&&!req.requireMove&&
    !req.allow?.includes('')&&Object.keys(req.training??{}).length<=3,'仅支持开服三速射手同排无伤，不混入其他挑战');
  ensure(!req.required||new Set(req.required).size===req.required.length,'必带条件重复');
  const defaults=d.noModules?defaultFrost.styles.filter(k=>k!=='idle'):defaultFrost.styles;
  const q={...defaultFrost,...req,stage:d.code,challenge:'frost',strict:!d.noModules,styles:[...new Set([...defaults,...req.styles??[]])],
    ...(d.noModules?{noModules:true}:{})};
  const r=rulesFor(q);
  ensure(!d.noModules||!r.ids.some(id=>['no_manual','after_setup'].includes(id)),'当前零模组解需在布阵完成后手动开技');
  ensure(!d.noModules||!r.ids.includes('idle'),'无模组专项需要开技');
  ensure(!r.ids.some(id=>!['idle','ninja','no_rng','no_block','no_heals','no_medic','no_manual','after_setup','no_devices'].includes(id))&&
    !r.basic.length&&!r.skill.length&&r.slots>=3&&r.limit>=3&&(q.minOperators??1)<=3&&r.maxStars>=16&&r.maxActions>=3&&
    r.minCells<=3&&r.cells>=3&&(q.maxLeaks??0)===0&&(q.maxCost??999)>=[...actors(d)].reduce((n,c)=>n+d.pool[c].cost,0)&&!q.banClasses?.includes('SNIPER')&&
    (!r.onlyClasses.length||r.onlyClasses.includes('SNIPER'))&&q.elite===2&&q.trust&&q.skillLevel===10,
    '当前只适配白金、能天使、蓝毒同排，三人全狙击忍宗。不能认证所给限制');
  const team=[...actors(d)].map(k=>d.pool[k]);
  ensure(!r.onlyCells.length||new Set(r.onlyCells.filter(k=>/^[CDFHIJ]4$/.test(k))).size>=3,'同排高台可用地块不足');
  ensure([...r.required,...Object.keys(q.training??{})].every(n=>team.some(o=>o.name===n)),'必带或练度条件不在专项名单');
  for(const a of team){
    const t=q.training?.[a.name]??{};
    ensure(!q.exclude?.includes(a.name)&&(!q.allow?.length||q.allow.includes(a.name))&&
      (q.maxRarity??6)>=a.stars&&(q.minRarity??1)<=a.stars&&(q.level??90)>=a.level&&
      (t.elite??2)===2&&(t.level??a.level)===a.level&&(t.skill??a.skill)===a.skill&&
      (t.module??a.gear)===a.gear&&(t.trust??true)&&(t.potential??1)===a.potential&&(t.skillLevel??10)===a.sl,
      (d.noModules?'无模组专项需要精二、信赖至少 100% 和指定技能 7 级以上 ':'带模组专项需要精二满级、满信赖和指定模组专三 ')+a.name);
  }
  const names=team.map(o=>o.name);
  return {...q,onlyClasses:['SNIPER'],required:names};
}

export function validateFrost(d,request,plan){
  const q=settingsFrost(d,request),p=readTrio(d,plan);
  const {x,report,legal}=auditTrio(d,p,q);
  const eligible=x.ok&&report.ok&&legal;
  const run=(name,settings)=>{
    const y=runFrost(compileFrost(d,{...settings,roster:actors(d)}),p);
    return {name,settings,ok:eligible&&y.ok&&y.time<=(q.maxTime??Infinity)&&
      p.at(-1).at+(settings.delay??0)<=(q.finishBy??600)&&
      (q.maxSecondsOnField==null||y.time-p[0].at-(settings.delay??0)<=q.maxSecondsOnField)&&
      (q.maxAttacksPerDeploy==null||auditTrioLimited(d,q,p,settings)),kills:y.kills,leaks:y.leaks,first:y.firstLeak};
  };
  const tests=d.noModules?frostChecks().map(([name,options])=>{
    if('angelSpeed' in options)return ['手动开技偏晚 0.4 秒',{skillLag:.4}];
    if('doublePoison' in options)return ['手动开技提前 0.4 秒',{skillLag:-.4}];
    if('stackPerAttack' in options)return ['能天使攻击间隔按表单次变动',{rawInterval:true}];
    return [name,options];
  }):frostChecks();
  const checks=tests.map(([n,c])=>run(n,c));
  const frames=frameCheck(d,p);
  checks.push({name:'独立逐帧基准',settings:{},ok:frames.ok&&eligible,kills:frames.kills,leaks:frames.lost.length});
  const cases=frostGrid().map((o,i)=>run('组合 '+(i+1),o)),held=checks.filter(x=>x.ok).length;
  const grid={cases,held:cases.filter(x=>x.ok).length,total:cases.length};
  let balance=d.initial,prev=0;
  const steps=p.map((o,i)=>{
    const a=d.pool[o.code],cost=a.cost;
    const dp=Math.min(99,balance+Math.floor(o.at)-prev);
    balance=dp-cost;prev=Math.floor(o.at);
    return {n:i+1,name:a.name,operatorId:a.id,action:'deploy',cell:o.cell,row:8-Number(o.cell[1]),col:o.cell.charCodeAt(0)-65,
      facing:o.facing,at:o.at,cost,dp,level:a.level,elite:2,potential:a.potential,trust:true,
      skill:a.skill,skillType:a.manual?'MANUAL':'AUTO',skillName:a.skillName,skillId:a.skillId,skillLevel:a.sl,gear:a.gear,module:a.mod};
  });
  const main={eligible,perfect:x.ok,units:report.stints,steps,style:report,damageEvents:0,peakSlots:3,casualties:[],total:36,
    time:x.time,kills:x.kills,leaks:x.leaks,remaining:36-x.kills-x.leaks,firstLeak:x.firstLeak?.at??null,
    actions:steps.map((o,i)=>({action:'deploy',index:i,name:o.name,cell:o.cell,facing:o.facing,at:o.at,cost:o.cost,dp:o.dp}))};
  if(d.noModules){
    for(const [index,u] of p.entries())for(const at of u.casts){
      main.actions.push({action:'skill',index,name:d.pool[u.code].name,cell:u.cell,at,until:at+d.pool[u.code].duration});
    }
    main.actions.sort((a,b)=>a.at-b.at);
  }
  const headline=classifyTeam({stage:d.code,team:report.stints,audit:report,complete:eligible,fewMax:1});
  if(d.noModules&&eligible&&steps.every(a=>a.gear==='none'&&!a.module)){
    headline.topics.push({id:'no_modules',label:'零模组'});
    headline.title=d.code+' · 零模组 · 开服三速射手同排忍宗';
  }
  const resolved=externalPlan(d,p);
  return {plan:resolved,sensitivity:knownStress(d,resolved),eligible,model:d.model,minimum:1,manualActions:main.actions.length-steps.length,main,checks,held,grid,headline,
    allPassed:eligible&&held===checks.length&&grid.held===grid.total};
}
function auditTrioLimited(d,q,p,settings){
  const t=runFrost(compileFrost(d,{...settings,roster:actors(d)}),p,{trace:true});
  return t.style.facts.maxAttacks<=q.maxAttacksPerDeploy;
}
