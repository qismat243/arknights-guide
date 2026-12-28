import {readFileSync} from 'node:fs';
import {getRecord,viewRecord} from '../library/archive.mjs';
import {signature} from '../library/compatibility.mjs';
import {validStamp} from '../library/fast.mjs';
import {ensure,contentId} from '../catalog/source.mjs';
import {FIRE} from '../starfire/data.mjs';
import {sceneForFire} from '../starfire/roster.mjs';
import {makeOpenTeam} from '../starfire/check-open.mjs';
import {fieldRules} from '../starfire/field.js';
import {PATRIOT_ID,fastPatriotData} from '../patriot/data.mjs';
import {makeTeam,simulate718} from '../patriot/engine.js';
import {FROST,FROST_MODEL} from '../frost/data.mjs';
import {sceneForTrio} from '../frost/potential.mjs';
import {readTrio} from '../frost/checks.mjs';
import {frameCheck} from '../frost/frame-check.mjs';
import {H8,dataH8} from '../erebus/data.mjs';
import {runH,layoutH} from '../erebus/core.js';
import {patriotSeries} from './series.js';
import {commonSeries} from './general.mjs';
import {scopeId} from '../crew/home.mjs';
import {readBox} from '../crew/store.mjs';

const proofFile=name=>JSON.parse(readFileSync(new URL('../results/'+name,import.meta.url),'utf8'));
function reference(g,d,plan){
  if(g.id!=='example-h74-hunters')return null;
  const a=proofFile('H7-4-audit.json');
  if(d.digest!==a.scene||a.model!==g.model||g.rev!==a.rev||contentId(plan)!==contentId(a.plan)||contentId(g.request)!==contentId(a.request))return null;
  const third=a.timings.find(t=>t.hits===3);
  return {checks:a.audit.checks,grid:a.audit.grid,issues:a.audit.issues,timing:[third.passed,third.total],
    stress:[a.audit.stress.passed,a.audit.stress.total],levels:[a.training.passed,a.training.total],
    misses:a.controls.omission.map(o=>[o.leaks,o.down]),pair:a.audit.paired,delay:[a.delays.passed,a.delays.total]};
}
export function actorData(db,g,levels,{fresh=false}={}){
  ensure(g.kind==='simulation'&&(fresh||validStamp(g))&&g.plan.length,'需要一份完整且未损坏的数值记录');
  const part=g.stageId===FIRE,d=part||g.request.freeSearch?sceneForFire(db,g.rev,g.request):fastPatriotData(db,g.rev);
  ensure(g.model===d.model,'数值版本已变更，先复核原方案');
  const q=structuredClone(g.request);
  if(levels){
    ensure(part&&!q.freeSearch&&levels.length===3&&levels.every(t=>Number.isInteger(t)&&t>=1&&t<=6),'按部署顺序填写三人潜能，范围 1 到 6');
    g.steps.forEach((s,i)=>q.training[s.name].potential=levels[i]);
  }
  const team=q.freeSearch?makeOpenTeam(d,q,g.plan):makeTeam(d,g.plan,q);
  const record={id:g.id,revision:g.revision,title:g.title,signal:q.fireSignal,plan:g.plan,request:q,
    proof:part&&team.every((a,i)=>a.potential===g.steps[i].potential)?reference(g,d,g.plan):null};
  if(record.proof){
    // Include the separately tested snapshot, even after a local rollback.
    // A modified plan, model or result is never awarded historical checks.
    try{
      const {digest,...doc}=proofFile('update-comparison.json');
      const entry=doc.checked.find(o=>o.id===g.id&&o.digest===g.digest&&o.model===g.model);
      if(entry?.ok&&entry.equivalent&&!entry.manualReview&&doc.code===signature()&&doc.before===d.manifest&&
         doc.from===g.rev&&contentId(doc)===digest&&String(entry.holdout)===String(record.proof.stress))
        record.proof.updated=doc.to.slice(0,8);
    }catch{/* The base guide works without the update comparison file. */}
  }
  return {d,record,team};
}
export function recordSeries(db,g,levels){
  const {d,record,team}=actorData(db,g,levels);
  const z=simulate718(d,team,{combat:fieldRules,capture:true,trace:true,frameSkip:3,signal:record.signal});
  if(!levels)ensure(z.eligible&&z.kills===g.summary.total&&z.steps.every((s,i)=>s.cell===g.steps[i].cell&&s.at===g.steps[i].at&&s.dp===g.steps[i].dp),'已保存的结果需先重新核对');
  if(g.request.freeSearch){
    const a=g.summary.actions;
    ensure(z.actions.length===a.length&&z.actions.every((v,i)=>v.at===a[i].at&&v.name===a[i].name&&v.action===a[i].action&&v.cell===a[i].cell&&v.kills===a[i].kills),'操作或触发时机发生变化，需重新计算');
  }
  return patriotSeries(d,record,team,z);
}
function frostSeries(db,g){
  const d=sceneForTrio(db,g.rev,g.request),p=readTrio(d,g.plan),units=g.steps.map(t=>({...t}));
  const frames=[],enemies={},grid=d.grid.map(row=>row.replaceAll('B','E').replaceAll('-','.'));
  d.events.forEach(e=>enemies[e.id]={name:d.foes[e.id].name,max:d.foes[e.id].hp});
  const z=frameCheck(d,p,{allHits:true,captureFrame(tick,dp,party,alive,kills){
    if(tick%3!==0&&kills.length!==36)return;
    if(!tick)for(const u of party)units[u.id].range=u.idle;
    frames.push([tick/30,dp,kills.length,null,alive.filter(e=>!e.done).map(e=>[e.serial,d.events[e.i].id,+e.x.toFixed(2),+e.y.toFixed(2),Math.ceil(e.hp)]),
      party.map(a=>tick<a.at?null:[1,1,a.on?1:0,0])]);
  }});
  ensure(z.ok&&z.kills===g.summary.total,'逐帧检查失败');
  for(const unit of units)unit.job='SNIPER';
  const hits=z.trace.flatMap(h=>{
    const f=frames.findLast(r=>r[0]<=h.at-.001);
    const src=units.find(t=>t.name===h.src),dst=f?.[4].find(t=>t[0]===h.id);
    if(!src||!dst)return [];
    return [[h.at,src.cell.charCodeAt(0)-65,Number(src.cell.slice(1))-1,dst[2],dst[3],h.skill?'skill':'normal']];
  });
  const actions=g.summary.actions.map(o=>({...o,kills:frames.findLast(t=>t[0]<=o.at)?.[2]??0}));
  const captions=d.noModules?[
    ['22 费放蓝毒','上路第二名宿主刚从 A3 出来。蓝毒站在活性源石上方。',['A3','F4']],
    ['上路新兵刚出门','场上只有蓝毒，能天使放她右边隔一格，保证祝福目标唯一。',['A3','H4']],
    ['中路流浪者刚露头','能天使放好再放白金。上路那名新兵此时走到 B3。',['A5','B3']],
    ['中路组长转到蓝毒右边','约 14/36。从中路向上的组长走到蓝毒右邻 G4 时开。',['G4']],
    ['两名组长同时走到 B 列','约 29/36。左边上、中两路同时出组长，技能已就绪就开。',['B3','B5']]
  ]:[
    ['20 费放白金','上路第一名宿主走到 C3 附近。',['C3']],
    ['中路敌人到 G4 附近','部署前留足指定费用，最后一轮过载对这一步敏感。',['G4']],
    ['上路敌人经过 G3','能天使在场后再放蓝毒。之后无需额外操作。',['G3']]
  ];
  const isExample=g.id.startsWith('example-h62-')&&g.revision===1;
  // Derive visual landmarks from this exact run. Kill counts alone often
  // remain constant long enough to miss the narrow firing window.
  function landmark(action){
    const frame=frames.findLast(f=>f[0]<=action.at);
    const here=frame?.[4]??[];
    const tile=([,,x,y])=>String.fromCharCode(65+Math.round(x))+(Math.round(y)+1);
    const tags=here.filter(t=>enemies[t[1]]?.name==='狂暴宿主组长');
    const pair=tags.filter(t=>t[2]<=2.5&&[2,4].includes(Math.round(t[3])));
    if(action.action==='skill'&&pair.length===2&&Math.abs(pair[0][3]-pair[1][3])>1){
      const cells=pair.map(tile);
      return ['左边两路组长并排','看 '+cells.join(' 和 ')+'，两只狂暴宿主组长同时走到标记附近，蓝毒亮起就开。',cells];
    }
    const near=tags.find(t=>Math.round(t[2])===6&&Math.round(t[3])===3);
    if(near&&action.action==='skill'&&action.cell==='F4')return ['组长走到蓝毒右邻','看 G4，中路的狂暴宿主组长向上拐到蓝毒右边时开启二技能。',['G4']];
    const focus=(action.action==='skill'?tags:here).findLast(t=>t[2]>=0&&t[2]<=10.5);
    if(!focus)return null;
    const cell=tile(focus),unit=enemies[focus[1]]?.name??'敌人';
    const desc=unit+'接近 '+cell;
    return [desc,action.action==='deploy'?desc+'，核对费用再部署。':desc+'，技能就绪后开启。',[cell]];
  }
  const annotations=actions.map((o,i)=>{
    const spec=isExample?captions[i]:landmark(o),land=o.action==='deploy';
    return {kind:land?'费用':'看走位',trigger:land?'攒到 '+o.dp+' 费再下':spec?.[0]??'技能就绪，核对击杀数',
      detail:spec?.[1]??'按站位图和当前进度操作。',key:land?o.dp+' 费':o.kills+'/36',target:land?'落地前':'参考击杀',
      focus:spec?.[2]??[o.cell],caution:land?'三人站在同一排，先按指定顺序摆放。':'击杀数可能持续多秒，优先看走位和技能图标。'};
  });
  return {id:g.id,revision:g.revision,code:d.code,title:g.title,name:d.name,rev:g.rev,model:d.model,grid,units,frames,actions,
    hits,total:z.kills,time:frames.at(-1)[0],enemies,annotations,eligible:true,kills:z.kills,leaks:0,down:[],warnings:[],
    highlights:[{at:d.noModules?220:235,label:d.noModules?'双门同时告急':'第五轮过载'}],contacts:[],
    note:d.noModules?'三人都卸模组。只有蓝毒二技能需要手动开启。':'指定三级模组，三次部署后不要额外操作。',modelRisk:'同排无伤是模型结论，实战中请看投掷手是否出手。'};
}
function snakeSeries(db,g){
  const d=dataH8(db,g.rev),tm=layoutH(d,g.plan,g.request),z=runH(d,tm,{trace:true,capture:true});
  ensure(z.eligible&&z.kills===39&&z.evacuated===12,'未通过平民保护复核');
  const frames=z.frames.map(f=>[f.t,f.dp,f.k,f.boss?[...f.boss.slice(0,4),['重生中','第一阶段',f.boss[5]?'第二阶段 · 无敌':'第二阶段','第二轮火雨'][f.boss[4]]]:null,
    [...f.mob.map(([n,x,y,tag,h])=>[n,tag,x,y,h]),...f.civ.map(([n,x,y,h])=>[n,'civil',x,y,h])],f.team.map(t=>t?[t[0],t[1],Number(t[2]!==0),t[4]]:null),f.balls,f.safe]);
  const actions=z.actions.map(({kind,...a})=>({...a,action:kind}));
  const enemies=Object.fromEntries(Object.values(d.enemies).map(o=>[o.kind,{name:o.name,max:o.maxHp??o.hp}]));
  const anchors={first:'黑蛇第一条血归零',second:'黑蛇第二条血归零',return:'黑蛇重新起身',open:'无敌结束',boss:'黑蛇出场'};
  const annotations=actions.map((a,i)=>{
    const cell=a.cell,land=['deploy','redeploy'].includes(a.action),f=frames.findLast(r=>r[0]<=a.at);
    const edge=a.after&&anchors[a.after],timed=edge?Number(a.delta):null;
    const fee=land?a.dp:a.action==='retreat'?a.dp-a.refund:f?.[1];
    let head=land?'费用到 '+fee+' 再下':a.action==='retreat'?'撤退前约 '+fee+' 费':fee<99?'约 '+fee+' 费，确认技能亮起':'核对技能状态与黑蛇阶段';
    let detail=land?'按图中地块和箭头部署。':'对照亮起的技能、击杀数和敌人位置。';
    if(a.action==='redeploy')detail='从 '+a.from+' 转到 '+cell+'，确认再部署冷却已经结束。';
    if(edge){
      head=edge+(timed?'后约 '+timed+' 秒':'');
      if(['first','second'].includes(a.after)&&timed>=5&&timed<7){head='第'+(a.after==='first'?'一':'二')+'轮第一列火球进场';detail='左侧出现火球时关注 '+cell+'，按本步提示开技。'}
      else detail='此步锚定首领阶段。参考画面与技能图标，绝对时间会随伤害变化。';
    }
    if(a.action==='stop')head='结束当前技能';
    return {kind:edge?'阶段信号':'费用与击杀',trigger:head,detail,key:fee<99?fee+' 费':a.kills+'/39',target:fee<99?'操作前':'已清敌人',
      focus:[a.cell],caution:'敌人数与平民撤离分开统计。此轴含精确时序，无法完全省去相对读秒。'};
  });
  const highlights=[{at:z.phases.first,label:'第一轮火雨'},{at:z.phases.second,label:'第二轮火雨'}];
  return {id:g.id,revision:g.revision,code:d.code,name:d.name,title:g.title,rev:g.rev,model:d.model,grid:d.grid,
    hits:z.hits,units:g.steps.map(u=>({...u,job:Object.values(d.pool).find(p=>p.name===u.name)?.job})),actions,frames,bossName:'不死的黑蛇',total:z.total,time:z.time,enemies,annotations,phases:z.phases,
    eligible:true,kills:z.kills,leaks:z.leaks,down:[],warnings:[],highlights,contacts:[],
    note:'研究样例。注意战场右侧的平民，时间随黑蛇阶段变化。',modelRisk:'当前模拟不代表实战无随机依赖。未通过选题时只用于研究。'};
}
export function rehearsal(db,args){
  const g=getRecord(args.id,args.revision);
  ensure(validStamp(g)&&g.kind==='simulation','这条记录没有有效模拟');
  ensure(!args.potential||g.stageId===FIRE&&!g.request.freeSearch,'暂只支持星火行动三人潜能重算');
  let data;
  if(g.stageId===FIRE||g.stageId===PATRIOT_ID)data=recordSeries(db,g,args.potential);
  else if(g.stageId===FROST&&g.model===FROST_MODEL)data=frostSeries(db,g);
  else if(g.stageId===H8)data=snakeSeries(db,g);
  else data=commonSeries(db,g);
  const card=viewRecord(db,g);
  if(g.context?.estimates?.length)data.estimateText=g.context.estimateText??'依赖未确认的练度。';
  if(scopeId()&&g.context?.basis==='personal'){
    const live=new Map(readBox(scopeId()).operators.map(t=>[t.name,t]));
    const notes=[];
    for(const u of g.steps){
      const row=live.get(u.name);
      if(!row){notes.push(u.name+' 不在当前档案中');continue}
      if(row.shownSkill&&u.skill&&row.shownSkill!==u.skill)notes.push(u.name+' 从 S'+row.shownSkill+' 换成 S'+u.skill+(u.skillName?'「'+u.skillName+'」':''));
      if(row.shownModule&&row.shownModule!=='none'&&u.gear==='none')notes.push(u.name+' 卸下模组');
      if(u.gear&&u.gear!=='none'&&row.shownModule&&row.shownModule!==u.gear[0])notes.push(u.name+' 装备 '+u.gear);
      if(row.level!==u.level||row.elite!==u.elite||row.potential!==(u.potential??1)||
        row.skillLevel!=null&&u.skill&&u.skillLevel!==row.skillLevel+(row.mastery[u.skill-1]??0)||
        row.trust!=null&&u.favor!=null&&Math.min(row.trust,100)!==Math.min(u.favor,100)||
        u.gear&&u.gear!=='none'&&(!row.modules[u.gear[0]]||row.modules[u.gear[0]]!==+u.gear[1]))notes.push(u.name+' 的练度已变，请复算');
    }
    if(notes.length)data.prepare=[...new Set(notes)];
  }
  return {...data,stageId:g.stageId,status:{freshness:card.freshness.state,playtest:args.potential?'unverified':card.playtest,changed:!!args.potential},approval:args.potential?null:g.digest};
}
