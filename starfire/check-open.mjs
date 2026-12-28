// We validate the actual commands again on load. Signals are evaluated
// against the current wave and skill readiness, never the saved timestamps.
import {ensure} from '../catalog/source.mjs';
import {makeTeam,simulate718} from '../patriot/engine.js';
import {fieldRules} from './field.js';
import {styleReport,rulesFor} from '../styles/rules.js';
import {classifyTeam} from '../showcase/headline.js';
import {OPEN_FIRE,OPEN_PATRIOT,isHunter,fireSkills} from './roster.mjs';

export function makeOpenTeam(d,q,plan){
  ensure([OPEN_PATRIOT,OPEN_FIRE].includes(d.model)&&d.code===q.stage&&q.freeSearch===true&&!q.bench?.length&&Array.isArray(plan)&&plan.length>0,'需要对应首领战的自由编队');
  const r=rulesFor(q);
  ensure(plan.length<=Math.min(r.limit,r.slots,r.cells)&&plan.length>=r.minCells,'部署数量不符');
  ensure(q.required.every(n=>plan.some(a=>a.name===n)),'缺少指定出战干员');
  const n=(x,l,h)=>Number.isFinite(x)&&x>=l&&x<=h;
  for(const a of plan){
    ensure(Object.hasOwn(fireSkills,a.name)&&d.pool[a.name]&&q.training?.[a.name]?.skill===fireSkills[a.name],'未知技能配置 '+a.name);
    ensure(q.allow.includes(a.name)&&(!r.onlyCells.length||r.onlyCells.includes(a.cell)),'不在可选干员或部署格内');
    ensure(!a.casts?.length||!r.ids.includes('no_manual')&&!q.strict,'禁用手动技能');
    if(a.retreat)ensure(!q.noRetreat&&!q.strict&&['rise','phase','break','kills'].includes(a.retreat.when),'不能撤退或信号无效');
    for(const t of [...a.casts??[],...a.retreat?[a.retreat]:[]]){
      const valid={ready:true,approach:n(t.row,0,d.grid.length-1),break:true,rise:true,entry:n(t.x,0,d.grid[0].length),hit:n(t.hits,1,20)&&Number.isInteger(t.hits),
        kills:n(t.kills,0,96)&&Number.isInteger(t.kills),phase:n(t.lead,0,15),health:n(t.ratio,0,1)};
      ensure(Object.hasOwn(valid,t.when)&&valid[t.when]&&n(t.delay??0,0,5),'未实现该开技信号');
      if(t.when==='hit')ensure(plan.some(k=>k.name==='乌尔比安'),'缺少锚击信号来源');
    }
  }
  const team=makeTeam(d,plan,q);
  ensure(team.reduce((a,u)=>a+d.pool[u.name].stars,0)<=r.maxStars,'总星数超过上限');
  ensure(team.every(u=>!u.reserve&&(!q.groundOnly||!u.high)),'不能携带后备或高台');
  return team;
}

export function openRun(d,q,plan,opts={}){
  const team=makeOpenTeam(d,q,plan);
  const z=simulate718(d,team,{...opts,combat:fieldRules,audit:true});
  // Include utility actions in feasibility. A turn that requires two
  // simultaneous taps may not be promoted to a player guide.
  const spaced=z.actions.every((a,i,l)=>!i||a.at-l[i-1].at>=.48);
  const finite=z.units.every(o=>[o.ending,o.atk,o.max,o.dealt,o.low,o.lowRate].every(Number.isFinite));
  const style=styleReport(q,z.measurements);
  const eligible=z.eligible&&spaced&&finite&&style.ok&&z.steps.at(-1)?.at<=(q.finishBy??600);
  return {...z,eligible,spaced,style,peakSlots:z.measurements.peak,damageEvents:z.measurements.damageEvents};
}
export const spotChecks=[
  ['基准',{}],['晚部署 0.6 秒',{delay:.6}],['敌军生命多 3%',{enemyHp:1.03}],['少 3% 输出',{output:.97}],
  ['施放慢 0.4 秒',{skillLag:.4}],['更快移速',{enemySpeed:1.02}],['提前出怪',{raw:true}],
  ['敌方伤害提高 3%',{enemyAtk:1.03}],['路径转角变化',{path:'wide'}],['缩短阻挡半径',{blockRadius:.55}],
  ['不计算直线拖拽',{pull:false}],['步长减半',{hz:60}]
];
export const handGrid=[.2,.65].flatMap(delay=>[0,.35].flatMap(skillLag=>[.99,1.01].map(enemySpeed=>({delay,skillLag,enemySpeed}))));
export function diagnose(z){
  const first=z.events.find(x=>x.key==='漏怪'||x.key==='倒下');
  const why=first?first.detail:(z.performed===false?'技能或撤退未能按时执行':!z.spaced?'操作间隔小于 0.48 秒':z.style.checks.find(a=>!a.pass)?.label??'尚未清场');
  return {at:first?.t??z.time,kills:z.kills,total:z.total,reason:why,cause:z.lowHP?.source,phase:z.phases.first!=null?2:1};
}
export function validateOpen(d,q,plan){
  const main=openRun(d,q,plan,{trace:true});
  const test=(name,settings,z=openRun(d,q,plan,{stopEarly:true,...settings}))=>({name,settings,ok:z.eligible,kills:z.kills,
    seconds:z.time,minHp:z.minHpFraction,...z.eligible?{}:{failure:diagnose(z)}});
  const checks=[test(...spotChecks[0],main)];
  if(main.eligible)for(const [name,cfg]of spotChecks.slice(1))checks.push(test(name,cfg));
  const cases=main.eligible?handGrid.map((opts,i)=>test('部署与技能 '+(i+1),opts)):[];
  const count=a=>a.filter(x=>x.ok).length,grid={held:count(cases),total:cases.length,cases};
  const headline=classifyTeam({stage:d.code,team:main.style.stints,complete:main.eligible,audit:main.style,fewMax:3});
  if(main.eligible){
    if(plan.every(a=>isHunter(a.name)))headline.topics.push({id:'abyssal',label:'深海猎人'});
    if(plan.every(a=>d.pool[a.name].position==='MELEE'))headline.topics.push({id:'ground',label:'全地面'});
  }
  const held=count(checks),minimum=Math.min(...checks.map(t=>t.minHp));
  return {model:d.model,plan,main,checks,held,grid,minimum,manualActions:main.manualActions,eligible:main.eligible,
    allPassed:main.eligible&&held===checks.length&&grid.held===grid.total,headline};
}
