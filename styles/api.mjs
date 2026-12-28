import {ensure} from '../catalog/source.mjs';
import {styleRoster,STYLE_MODEL,styleStage} from './data.mjs';
import {domain,searchSpecial,validateSpecial,runWard,runDrop} from './special.mjs';
import {interpret,normalizeStyles,stylePlan} from './parse.mjs';
import {styleNames,styleReport,styleCatalog,styleVersion,usingStyles,rulesFor,timingRules,inputRules} from './rules.js';
import {dataH8,H8} from '../erebus/data.mjs';
import {FROST,FROST_MODEL} from '../frost/data.mjs';
import {sceneForTrio} from '../frost/potential.mjs';
import {auditTrio,readTrio} from '../frost/checks.mjs';
import {layoutH,runH} from '../erebus/core.js';
import {simulate} from '../battle-sim.js';
import {roster} from '../src/roster.js';
import {fastPatriotData,PATRIOT_ID} from '../patriot/data.mjs';
import {FIRE,fireData} from '../starfire/data.mjs';
import {fireRun} from '../starfire/solver.mjs';
import {openRun} from '../starfire/check-open.mjs';
import {sceneForFire,isHunter} from '../starfire/roster.mjs';
import {makeTeam,simulate718} from '../patriot/engine.js';

export const specialModel=STYLE_MODEL;
export const engineFor=q=>q?.challenge==='drop'||q?.challenge==='phalanx';
export function categories(db){
  return {version:styleVersion,items:styleCatalog,timingRules,objectives:{few_actions:'解手，最少操作',fast_clear:'竞速，尽早清完',low_stars:'压星，降低总星数',show:'观赏优先'},
    rules:'使用 styles 叠加。noBasicBy 和 onlySkillBy 是个人限制，同名干员的多次部署合并检查，必须出场。未建模的限制返回未知或未支持。',
    available:{starfire:'H7-4 支持按名单选人、开技、撤退和严格挂机。历史三人案可单独复算。',frost:'H6-2，白金、能天使与蓝毒，同排忍宗。可选无模组手动版或带模组三步版。单独的纯数值搜索和复算。',drop:'落地即撤，纯近战、无环境伤害的常规图。二技能满级一潜，满信赖，指定模组。',phalanx:'阵法术师一技能。无A组只接入部分名单，不允许把可普攻者临时无目标当作其成员。'},
    pool:styleRoster(db).pool.map(o=>({name:o.name,job:o.job,special:o.type,level:o.level,gear:o.gear,skill:o.skill})),
    examples:['H6-2，全狙击，同排忍宗，三步','0-8，孤岛忍宗，快活队，禁普攻，一秒流，最多3人','SK-1，忍宗，纯狙击，双岛','SK-2，无A组，忍宗，双岛，纯术师','H8-4，逻各斯零普攻，不凹概率']};
}
export function specialDomain(db,s,request){
  const {ctx}=styleStage(db,s,{});
  const {pool}=styleRoster(db,s.rev);
  return domain(ctx,pool,request);
}
export function routeStyle(db,s,req){
  const q=normalizeStyles(req),{special,relay,r}=stylePlan(q);
  if(s.id===H8)return {q};
  if(s.id===PATRIOT_ID&&r.ids.every(id=>['no_manual','idle','after_setup','no_devices','no_medic'].includes(id))&&!r.basic.length&&!r.skill.length&&
    !['maxSlots','maxTiles','minTiles','maxActions','maxTime','maxStars','maxSecondsOnField','maxAttacksPerDeploy','onlyCells','onlyClasses','objective'].some(k=>q[k]!=null)){
    const {styles,...req}=q;return {q:req};
  }
  const unavailable=note=>({blocked:{state:'unsupported',code:s.code,stageId:s.id,rev:s.rev,solutions:[],note}});
  if(s.id==='main_07-16'||['act56side_01','act47side_01'].includes(s.id))
    return unavailable('该关尚未接入这组复合挑战，无法完整判定伤害或出手来源。');
  if(special||engineFor(req)){
    if(q.devices||q.bench||q.core||q.supportStars||q.strict||q.challenge==='single_core'||q.challenge==='device')
      return unavailable('此专项仅支持纯落地技能或阵法术师，暂不支持装置、后备、挂机或单核规则。');
    if(q.challenge==='solo')q.maxOperators=1;
    if(q.challenge==='relay')q.styles=[...new Set([...(q.styles??[]),'relay'])];
    if(q.challenge==='phalanx')q.styles=[...new Set([...(q.styles??[]),'no_a_team'])];
    q.challenge=r.ids.includes('no_a_team')||q.challenge==='phalanx'?'phalanx':'drop';
    if(q.challenge==='phalanx'&&r.ids.includes('no_basics'))
      return unavailable('已接入的无A组干员依靠技能期间的攻击输出，不能通过全队零普攻。');
    if(q.challenge==='drop'&&q.noRetreat)return unavailable('落地快活专项需要撤退');
    const request={elite:2,level:90,trust:true,skillLevel:10,maxOperators:3,maxLeaks:0,noDeaths:true,prefer:'show',...q};
    if(request.elite!==2||!request.trust||request.skillLevel!==10)return unavailable('当前专项只实现精二满级、满信赖、专三、一潜。');
    try{
      const g=specialDomain(db,s,request);
      if(!g.pool.length||request.required.some(n=>!g.pool.some(o=>o.name===n)))return unavailable('指定条件与当前专项可用的技能、模组、练度或名单不兼容。');
      return {q:request,special:g};
    }catch(e){if(e.message.includes('纯近战'))return unavailable(e.message);throw e;}
  }
  if(q.challenge==='relay'&&q.strict){
    q.styles=[...new Set([...(q.styles??[]),'relay','idle'])];q.challenge='solo';q.maxOperators=1;
    if(q.minOperators>1||r.required.length>1)return unavailable('纯部署与同时一部署位的组合最多只接受单人');
  }
  if(!q.challenge&&relay&&!q.strict&&!q.noRetreat)q.challenge=r.ids.includes('ninja')?'relay':'maneuver';
  if(q.challenge==='relay'&&!q.maxOperators&&q.styles?.includes('solo'))q.maxOperators=1;
  if(!q.challenge&&q.prefer==='show'&&!q.strict&&!q.noRetreat)q.challenge='maneuver';
  if(!q.challenge&&!q.requireMove&&q.minRedeploys==null&&q.strict!==false)q.challenge='idle';
  if(!q.challenge||q.challenge==='idle'){q.elite??=2;q.level??=60;}
  if(q.strict&&q.challenge==='maneuver')return unavailable('换位和严格挂机冲突');
  return {q};
}
export function runSpecial(g,args,manual){
  const batch=manual?{results:[validateSpecial(g,args.plan)]}:searchSpecial(g,{budget:args.budget??(args.effort==='deep'?24000:8500),
    finalists:args.finalists??(args.effort==='deep'?15:6),solutions:args.solutions??1,gate:args.gate});
  return batch;
}
export function verifySpecial(db,s,g){
  const input=specialDomain(db,s,g.request);
  return validateSpecial(input,g.plan);
}
// Audit any stored plan with fresh measurements from its version. Passing a
// style check does not imply a pass in the actual client.
export function inspectStyles(db,g,args){
  ensure(g.plan?.length,'只有可复算的操作轴可以检查流派');
  const q=args.text?interpret(g.stage+'，'+args.text):{styles:args.styles??[],noBasicBy:args.noBasicBy??[],onlySkillBy:args.onlySkillBy??[]};
  if(q.strict){q.styles=[...(q.styles??[]),'idle'];delete q.strict;}
  const allowed=['stage','styles','noModules','noBasicBy','onlySkillBy','maxSlots','minTiles','maxTiles','maxActions','maxStars','onlyClasses','onlyCells','maxTime','challenge','minOperators','maxOperators','maxRarity','minRarity','maxRedeploys','minRedeploys','noRetreat','requireMove','banClasses','noDeaths','maxLeaks','allowManualEquipped','finishBy','groundOnly','faction','bench'];
  ensure(Object.keys(q).every(k=>allowed.includes(k))&&(!q.challenge||['relay','solo','rescue'].includes(q.challenge)),'请只指定流派和要检查的个人规则');
  let report,cleared,inputs,civilians=null,firstDamage=null;
  if(q.noModules&&g.stageId!==FROST&&g.stageId!==FIRE&&!g.request.freeSearch)return {state:'unsupported',note:'该关缺少模组核对'};
  if(g.stageId===FIRE||g.request.freeSearch){
    const d=sceneForFire(db,g.rev,g.request),z=g.request.freeSearch?openRun(d,g.request,g.plan):fireRun(d,g.request,g.plan,{signal:g.request.fireSignal});
    inputs=z.actions;report=styleReport(q,z.measurements);cleared=z.eligible;firstDamage=z.measurements.firstDamage;
  }else if(g.stageId===FROST&&g.model===FROST_MODEL){
    const d=sceneForTrio(db,g.rev,g.request),p=readTrio(d,g.plan),a=auditTrio(d,p,q);
    report=a.report;cleared=a.x.ok;inputs=a.x.actions;
    const plain=!!d.noModules&&p.every(o=>d.pool[o.code].gear==='none'&&!d.pool[o.code].mod);
    if(plain&&cleared&&report.complete)report.matched.push('零模组');
    if(q.noModules){
      report.checks.push({rule:'no_modules',label:'零模组',pass:plain});
      report.ok=report.ok&&plain;
    }
  }else if(engineFor(g.request)){
    const s={id:g.stageId,code:g.stage,rev:g.rev};
    const view=specialDomain(db,s,g.request);
    const z=view.kind==='phalanx'?runWard(view,g.plan):runDrop(view,g.plan);
    const f=z.style.facts;
    inputs=z.actions;
    report=styleReport(q,{complete:z.eligible,inputs,stints:z.units,peak:f.peak,actions:f.actions,time:f.seconds,damageEvents:f.hitsTaken,heals:f.heals,blocks:f.blocks,
      avoided:f.mitigations,rolls:f.randomOpportunities,noRng:true,externalKills:0,nonDeploymentActions:z.actions.filter(a=>!['deploy','redeploy'].includes(a.action)).length});
    cleared=z.eligible;
  }else if(g.stageId===H8){
    const d=dataH8(db,g.rev),team=layoutH(d,g.plan,g.request);
    const z=runH(d,team,{audit:q,measure:true,includeBonus:true,proc:'never'});
    report=z.style;cleared=z.perfect&&!z.civHit;inputs=z.actions;civilians=z.civHit;
  }else if(g.stageId===PATRIOT_ID){
    const d=fastPatriotData(db,g.rev),team=makeTeam(d,g.plan,g.request),z=simulate718(d,team,{audit:true});
    report=styleReport(q,z.measurements);cleared=z.eligible;inputs=z.measurements.inputs;firstDamage=z.measurements.firstDamage;
  }else{
    const s={id:g.stageId,code:g.stage,rev:g.rev};
    const {ctx,runtime}=styleStage(db,s,g.request);
    const {ops}=roster(runtime,ctx.s,g.request);
    const z=simulate(ctx,ops,g.plan,{audit:q,trace:true});
    report=z.style;cleared=z.perfect&&!z.casualties.length;
    inputs=z.actions??z.steps.map(a=>({...a,action:'deploy'}));
  }
  const controls=inputRules(inputs),facts=report.facts;
  if(!cleared)report.matched=[];
  if(cleared&&report.complete)for(const t of timingRules)if(controls[t.id]===true&&!report.matched.includes(t.name))report.matched.push(t.name);
  const check=(label,pass,actual)=>report.checks.push({rule:'limit',label,pass,actual});
  if(q.challenge==='rescue')check('平民无伤',civilians==null?null:civilians===0,civilians);
  if(q.bench?.length===0)check('无后备',!g.summary.reserve?.length,g.summary.reserve?.length??0);
  if(q.faction)check('深海猎人',q.faction==='abyssal'&&(g.stageId===FIRE||g.stageId===PATRIOT_ID)?g.steps.every(t=>isHunter(t.name)):null);
  if(q.noModules&&(g.stageId===FIRE||g.request.freeSearch))check('零模组',g.steps.every(t=>t.gear==='none'));
  if(q.groundOnly){
    const grid=g.stageId===FIRE?fireData(db,g.rev).grid:g.stageId===PATRIOT_ID?fastPatriotData(db,g.rev).grid:null;
    const high=grid?g.steps.some(t=>grid[+t.cell.slice(1)-1][t.cell.charCodeAt(0)-65]==='h'):null;
    check('全地面',high==null?null:!high);
  }
  if(q.minOperators!=null||q.maxOperators!=null)check('编队人数',facts.people>=(q.minOperators??1)&&facts.people<=(q.maxOperators??12),facts.people);
  if(q.minRedeploys!=null||q.maxRedeploys!=null)check('再部署',facts.redeploys>=(q.minRedeploys??0)&&facts.redeploys<=(q.maxRedeploys??35),facts.redeploys);
  if(q.noRetreat)check('禁止撤退',controls.known?controls.counts.retreats===0:null,controls.counts.retreats);
  if(q.requireMove){
    const seen=new Map(),moved=report.stints.some(o=>{const old=seen.get(o.name);seen.set(o.name,o.cell);return old!=null&&old!==o.cell;});
    check('同人换位',moved);
  }
  if(q.banClasses?.length)check('职业禁用',facts.classes.every(Boolean)?!facts.classes.some(c=>q.banClasses.includes(c)):null,facts.classes);
  if(q.maxRarity!=null||q.minRarity!=null){
    const stars=[...report.stints,...(g.summary.reserve??[])].map(o=>o.stars);
    check('星级',stars.every(Number.isInteger)?stars.every(x=>x<=(q.maxRarity??6)&&x>=(q.minRarity??1)):null,stars);
  }
  if(q.allowManualEquipped===false)check('禁带手动技能',g.steps.some(t=>t.skillType==='MANUAL')?false:g.steps.every(t=>t.skillType)?true:null);
  if(q.finishBy!=null)check('摆完时限',controls.known?controls.lastDeploy<=q.finishBy:null,controls.lastDeploy);
  if(q.noDeaths)check('无人倒下',!g.summary.casualties.length);
  if(q.maxLeaks!=null)check('漏怪',g.summary.leaks<=q.maxLeaks,g.summary.leaks);
  report.ok=cleared&&report.complete&&report.checks.every(c=>c.pass===true);
  return {state:!cleared?'failed':report.ok?'matched':report.checks.some(c=>c.pass===false)?'mismatch':'unknown',controls,firstDamage,
    id:g.id,revision:g.revision,stage:g.stage,ref:g.rev,cleared,...report,note:'模拟事件口径，非实战认证。'};
}
