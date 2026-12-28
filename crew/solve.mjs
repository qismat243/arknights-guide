// The player workflow is the same from a browser, CLI or MCP. Only the
// selected numerical solution is persisted. Rendering always needs a second call.
import {contentId,ensure} from '../catalog/source.mjs';
import {compute} from '../ai/operations.mjs';
import {setupRequest} from './constraints.mjs';
import {inspectStyles} from '../styles/api.mjs';
import {changeShelf,libraryState} from '../showcase/collection.mjs';
import {buildRecord,storeRecord} from '../library/archive.mjs';
import {scopeId,activeId} from './home.mjs';
import {readBox} from './store.mjs';
import {classifyTeam} from '../showcase/headline.js';
import {topicPolicy} from '../showcase/entry.mjs';
import {jobNames} from '../catalog/db.mjs';
import {FIRE} from '../starfire/data.mjs';
import {findOpen} from '../starfire/find.mjs';
import {isHunter} from '../starfire/roster.mjs';
import {FROST} from '../frost/data.mjs';
import {PATRIOT_ID} from '../patriot/data.mjs';
import {H8} from '../erebus/data.mjs';

const uniq=xs=>[...new Set(xs)];
const protect=(value,message)=>{if(!value)throw Error(message)};
const zero=(n)=>n===0;
const presetTitle={line:'三狙同排',relay:'自忍接力',idle:'摆完挂机',single_core:'单核',solo:'单人',ninja:'忍宗',snipers:'全狙击',maneuver:'换位'};
function verifyChoice(c,g,a){
  const q=c.constraints,steps=g.steps,more=g.summary.reserve??[];
  const people=uniq([...steps,...more].map(t=>t.name)),active=uniq(steps.map(t=>t.name)),all=people.map(n=>c.book.byName.get(n));
  protect(g.summary.eligible&&g.summary.perfect&&zero(g.summary.leaks)&&zero(g.summary.casualties.length)&&g.summary.kills===g.summary.total,'未通过完整战斗检查');
  protect(a.cleared&&a.complete&&a.ok&&a.controls.known,'战斗事件不完整或未满足流派要求');
  protect(people.length<=(q.maxOperators??12)&&people.length>=(q.minOperators??1),'编队人数不符');
  protect(!q.locked||(!more.length&&people.length===q.allow.length),'锁定阵容中有人没有实际部署');
  protect(q.required.every(n=>active.includes(n)),'必上干员未实际部署');
  protect(people.every(n=>!q.exclude.includes(n)&&(!q.allow?.length||q.allow.includes(n))),'解法出现未允许的干员');
  protect(all.every(o=>o&&o.stars<=(q.maxRarity??6)&&o.stars>=(q.minRarity??1)&&!q.banClasses?.includes(o.job)&&
    (!q.onlyClasses?.length||q.onlyClasses.includes(o.job))),'星级或职业不符');
  protect(!q.maxActions||a.facts.actions<=q.maxActions,'输入次数过多');
  protect(!q.noRetreat||a.controls.counts.retreats===0,'解法出现撤退');
  protect(!q.requireMove||g.summary.actions?.some(t=>t.action==='redeploy'&&t.cell!==t.from),'缺少换位');
  protect(!q.core||active.includes(q.core),'指定核心未部署');
  if(c.box)for(const o of [...steps,...more]){
    const b=c.owned.get(o.operatorId??o.id),skill=o.skill??1;
    protect(b&&b.name===o.name&&b.elite===o.elite&&b.level===o.level&&b.potential===(o.potential??1),'实际练度不符 '+o.name);
    protect(!o.gear||o.gear==='none'||b.modules[o.gear[0]]>=+o.gear[1],'模组不足 '+o.name);
    protect(o.skillLevel==null||!o.skillLevel||o.skillLevel<=(b.skillLevel??1)+(b.mastery[skill-1]??0),'技能练度不足 '+o.name);
    protect(o.favor==null||o.favor===(b.trust??0),'信赖数据不一致 '+o.name);
  }
  return {people,active,all};
}
function trim(g,people){
  const q=structuredClone(g.request);
  // No unused portion of a player's roster should travel with a guide.
  if(q.training)q.training=Object.fromEntries(Object.entries(q.training).filter(([n])=>people.includes(n)));
  q.allow=people.slice();delete q.exclude;
  return q;
}
function materialize(c,item,a,validated,source){
  const g=item.record,m=g.summary;
  const {people,active,all}=validated,bench=people.filter(n=>!active.includes(n));
  const attack=active.map(n=>c.book.byName.get(n));
  const policy=topicPolicy(g.stageId);
  const theme=classifyTeam({stage:g.stage,team:attack,bench:bench.map(n=>c.book.byName.get(n)),audit:a,
    complete:true,singleCore:g.request.challenge==='single_core',fewMax:policy.fewMax});
  const primary=presetTitle[c.mode]??(g.request.freeSearch?(a.controls.idle?'摆完挂机':a.controls.counts.retreats?'撤退避枪':'分阶段开技'):g.stageId===H8?'平民救援':g.stageId===FROST&&!c.scene?'同排忍宗':g.request.challenge==='device'?'干扰地雷':a.controls.idle?'摆完挂机':a.matched.includes('自忍')?'自忍接力':'手动战术');
  const level=c.stage.difficulty==='FOUR_STAR'?'突袭':c.stage.difficulty==='SIX_STAR'?'险地':c.stage.environment==='TOUGH'&&c.stage.mode!=='hard'?'磨难':c.stage.environment==='EASY'?'剧情体验':'';
  const tags=uniq([primary,...(level?[level]:[]),...a.matched,...theme.topics.map(t=>t.label),...(c.q.onlyClasses?.length===1?['全'+jobNames[c.q.onlyClasses[0]]]:[]),
    ...(g.request.freeSearch?[...(people.every(isHunter)?['深海猎人']:[]),...(attack.every(o=>['TANK','PIONEER','SPECIAL','WARRIOR'].includes(o.job))?['全地面']:[])]:[]),source==='personal'?'我的练度':'示例练度',item.robust?'模拟通过':'需复核']);
  const title=g.stage+(level?' '+level:'')+' · '+primary+' · '+people.length+' 人'+(bench.length?'（含后备 '+bench.length+'）':'')+' · '+active.join(' / ');
  const request=trim(g,people);
  const h={...g,title,request,tags:tags.slice(0,24),
    notes:g.notes+' '+(source==='personal'?'按本机个人档案复算。':'使用示例练度。')+' 数值模拟，实战待验。',
    source:'个人求解 / '+g.model,context:{workflow:1,preset:c.mode,basis:source,styles:c.constraints.styles,
      required:c.constraints.required,locked:c.constraints.locked,verified:a.matched,inputs:a.controls.counts,recordVersion:c.box?.revision??null}};
  delete h.digest;
  return {...h,digest:contentId(h)};
}
function reportFor(s,guide,a,validated){
  const m=guide.summary,z=a.controls.counts;
  const actions=m.actions??[...guide.steps.map((o,index)=>({...o,index,action:'deploy'})),...(m.devices??[]).map(t=>({...t,action:'device',name:'干扰地雷'}))].sort((x,y)=>x.at-y.at);
  const panel=actions.map(o=>{
    const step=guide.steps[o.index??-1];
    return {action:o.action,name:o.name,at:o.at,cell:o.cell,facing:o.facing,dp:o.dp??(['deploy','redeploy'].includes(o.action)?step?.dp:undefined),
      kills:o.kills,signal:o.signal,cost:o.cost,from:o.from,skill:o.skill};
  });
  return {stage:s.code,stageId:s.id,title:guide.title,model:guide.model,ref:s.rev,
    team:validated.people,actions:panel,steps:guide.steps.map(({name,cell,facing,elite,level,skill,skillLevel,gear,potential,cost,dp,at})=>
      ({name,cell,facing,elite,level,skill,skillLevel,gear,potential,cost,dp,at})),bench:(m.reserve??[]).map(u=>u.name),
    audit:{matched:a.matched,counts:z,peak:a.facts.peak,damage:a.facts.hitsTaken,mitigations:a.facts.mitigations,normalStarts:a.facts.normalStarts},
    checks:m.checks,grid:m.grid,risks:m.failed??[],kills:m.kills,total:m.total,time:m.time,tags:guide.tags};
}
const fail=(state,note,extras={})=>({state,note,rendered:false,saved:null,...extras});
export async function solveCrew(db,args){
  const started=performance.now(),c=setupRequest(db,args),s=c.stage,personal=!!c.box;
  const base={source:personal?'personal':'example',stage:s.code,stageId:s.id,ref:s.rev,
    revision:c.box?.revision,labels:c.labels,issues:c.issues,skipped:c.skips.slice(0,36),info:c.info,available:c.q.allow.length};
  const gaps=c.scene?.gaps??[];
  if(gaps.length)base.gaps=gaps;
  if(c.issues.length)return fail('incompatible','当前名单或练度不符合该关条件。',base);
  const deep=args.effort==='deep',seek={stage:s.id,ref:s.rev,request:c.q,save:false,includePlan:true,exportReplay:false,
    effort:deep?'deep':'fast',solutions:1,useLibrary:false,previewUnmodeled:true,useLanes:true,scene:c.scene};
  if(args.budget!=null)seek.budget=args.budget;
  let search={},answer;
  try{
    if(c.q.freeSearch){
      const found=await findOpen(db,s,c.q,seek);
      search=found.search;
      if(!found.sim)return fail('not_found',found.note,{...base,search});
      const {sim,request}=found;
      const record=buildRecord(db,s,{request,title:s.code+' · 自由编队',source:'数值搜索',
        notes:'在个人限制内组合部署与开技，按场上信号行动。模拟采用近似路径、攻击前摇和仇恨选择。'},sim);
      answer={solutions:[{record,robust:sim.allPassed}]};
    }else{
      answer=compute(db,seek);search=answer.search??{};
    }
  }catch(e){
    if(e instanceof TypeError||e instanceof ReferenceError||e.name==='AssertionError')throw e;
    return fail('unsupported',e.message,base);
  }
  const raw=answer.solutions?.[0];
  if(!raw?.record)return fail(answer.state??'not_found',answer.note??answer.warning??'当前预算内没有找到方案。',{...base,search});
  const audit=inspectStyles(db,raw.record,{styles:c.constraints.styles,noBasicBy:c.q.noBasicBy,onlySkillBy:c.q.onlySkillBy});
  let validated;
  try{validated=verifyChoice(c,raw.record,audit)}
  catch(e){return fail('no_verified',e.message,{...base,search})}
  const estimates=c.box?c.box.operators.filter(o=>validated.people.includes(o.name)&&(o.skillLevel==null||o.trust==null||o.unconfirmed)).map(o=>o.name):[];
  const guide=materialize(c,raw,audit,validated,base.source);
  if(gaps.length){
    guide.tags=uniq(['战术草稿','需复核',...guide.tags.filter(t=>t!=='模拟通过')]).slice(0,24);
    guide.title='草稿 · '+guide.title;
    guide.notes='战术草稿，未计算'+gaps.join('、')+'。'+guide.notes;
    guide.context.gaps=gaps;
    delete guide.digest;guide.digest=contentId(guide);
  }
  if(search.screened!=null){
    const proof={};
    for(const key of ['method','screened','screenPass','teams','layouts','checked','stressRuns','validTeams','minHP','effort','budget'])
      if(search[key]!=null)proof[key]=search[key];
    guide.context.search=proof;
    delete guide.digest;guide.digest=contentId(guide);
  }
  const usesEstimates=estimates.some(n=>c.borrowed.has(n));
  if(estimates.length){
    guide.tags=uniq(['练度待确认','需复核',...guide.tags.filter(t=>t!=='模拟通过')]).slice(0,24);
    if(usesEstimates)guide.context.assumption=c.policy;
    guide.context.estimateText=usesEstimates?c.assumptionNote:'等级与潜能来自截图，请对照游戏。';
    guide.notes+=' '+estimates.join('、')+'。'+guide.context.estimateText;
    guide.context.estimates=estimates;
    delete guide.digest;guide.digest=contentId(guide);
  }
  if(guide.request.fieldKits&&c.scene&&guide.summary.grid?.[1]===96&&raw.gridChecks){
    const groups=flag=>raw.gridChecks.filter(o=>o.off===flag);
    const pair=a=>[a.filter(o=>o.ok).length,a.length];
    guide.context.skillGrid={enabled:pair(groups(false)),disabled:pair(groups(true))};
    const z=guide.context.skillGrid;
    guide.context.checkNote='保留技能 '+z.enabled.join('/')+'，强制关闭技能 '+z.disabled.join('/')+'。关闭技能用于对照。';
    delete guide.digest;guide.digest=contentId(guide);
  }
  // Recheck after reducing training to participants only. This prevents a
  // roster change mid-run or a stale imported profile from being committed.
  const compact=inspectStyles(db,guide,{styles:c.constraints.styles,noBasicBy:c.q.noBasicBy,onlySkillBy:c.q.onlySkillBy});
  if(!compact.cleared||!compact.ok||compact.facts.actions!==audit.facts.actions)return fail('no_verified','精简后未通过相同约束，未入库',base);
  if(personal)ensure(readBox(scopeId()).digest===c.box.digest,'本轮计算期间练度已更新，请重新计算');
  const out=reportFor(s,guide,audit,validated);
  if(personal)out.switchSkill=guide.steps.filter(t=>t.skill&&c.owned.get(t.operatorId)?.shownSkill&&c.owned.get(t.operatorId).shownSkill!==t.skill)
    .map(t=>t.name+' 换用 S'+t.skill+(t.skillName?'「'+t.skillName+'」':''));
  let saved=null;
  if(args.save===true){
    if(personal&&activeId()&&scopeId()!==activeId())throw Error('已切换档案，本次结果未保存。');
    const row=storeRecord(guide);
    if(row.duplicate){
      const shelf=libraryState().get(row.id+'@'+row.revision);
      if(shelf?.hidden)changeShelf(db,{id:row.id,revision:row.revision,index:shelf.index,hidden:false});
    }
    saved={id:row.id,revision:row.revision,duplicate:!!row.duplicate,watch:'/#watch/'+row.id+'/'+row.revision,record:'/manage#guide/'+row.id+'/'+row.revision};
  }
  return {...base,estimates,usesEstimates,estimateText:guide.context.estimateText,checkNote:guide.context.checkNote,state:gaps.length?'draft':raw.robust&&!estimates.length?'candidate':'fragile',rendered:false,...out,search:{...search,elapsedMs:Math.round(performance.now()-started),rendered:0},
    saved,note:gaps.length?'仅完成基础战斗试算。缺少 '+gaps.join('、')+'。':'按当前战斗模型复算。通过的检查组数不代表实战胜率。'};
}
