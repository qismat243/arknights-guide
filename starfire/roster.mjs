// H7-4 numerical sandbox. The engine is shared with the original trial, but
// membership, loadouts, deployments and actions all come from this request.
import {reader} from '../catalog/db.mjs';
import {ensure} from '../catalog/source.mjs';
import {FIRE,fireData} from './data.mjs';
import {PATRIOT_ID,fastPatriotData} from '../patriot/data.mjs';
import {rulesFor} from '../styles/rules.js';

export const OPEN_FIRE='H7-4/formation-1',OPEN_PATRIOT='7-18/formation-1';
export const abyssal=Object.freeze({歌蕾蒂娅:1,乌尔比安:2,归溟幽灵鲨:3,斯卡蒂:1,幽灵鲨:1,安哲拉:1});
// One explicitly implemented loadout per operator. Unsupported skills are
// never silently mapped to a normal attack.
export const attachments=Object.freeze({
  玛恩纳:[3,'liberator'],煌:[2,'extend'],银灰:[3,'sweep'],史尔特尔:[2,'arts'],
  耀骑士临光:[1,'radiant'],塞雷娅:[1,'guardian'],临光:[1,'guardian'],古米:[1,'guardian'],
  山:[2,'stance'],星熊:[2,'reflect'],泥岩:[2,'shield'],蛇屠箱:[1,'buff'],角峰:[1,'buff'],
  白面鸮:[1,'medic'],闪灵:[1,'medic'],夜莺:[1,'medic'],调香师:[1,'medic'],赫默:[1,'medic'],苏苏洛:[1,'medic'],
  艾雅法拉:[2,'ignite'],能天使:[1,'burst'],白金:[1,'buff'],杰西卡:[1,'burst'],流星:[1,'armor'],
  凛冬:[1,'charge'],德克萨斯:[1,'charge'],讯使:[1,'charge'],推进之王:[1,'charge'],
  拉普兰德:[2,'wolf'],棘刺:[3,'thorns']
});
export const fireSkills=Object.freeze({...abyssal,...Object.fromEntries(Object.entries(attachments).map(([n,[k]])=>[n,k]))});
export const isHunter=n=>Object.hasOwn(abyssal,n);
export const randomMembers=new Set(['山','泥岩','星熊','古米','能天使','艾雅法拉']);
export const hunterGear={乌尔比安:'YX',歌蕾蒂娅:'X',归溟幽灵鲨:'Y',斯卡蒂:'Y',安哲拉:'X',幽灵鲨:'X'};
const sample={歌蕾蒂娅:4,乌尔比安:5,归溟幽灵鲨:4};
const bb=a=>Object.fromEntries((a??[]).map(b=>[b.key,b.value]));
const hot=new Map();
function operators(db,d){
  if(hot.has(d.manifest))return hot.get(d.manifest);
  const rd=reader(db,d.rev),chars=rd.table('character_table'),skills=rd.table('skill_table'),ranges=rd.table('range_table');
  const table=Object.fromEntries(Object.entries(chars).filter(([id,u])=>id.startsWith('char_')&&!u.isNotObtainable&&Object.hasOwn(fireSkills,u.name)).map(([id,u])=>[u.name,[id,u]]));
  const pool={},fields={...d.ranges};
  for(const [name,[number,kit]] of Object.entries(attachments)){
    const entry=table[name];if(!entry)continue;
    const [id,unit]=entry,p=unit.phases[2],skillId=unit.skills[number-1]?.skillId;
    ensure(p&&skills[skillId]?.levels?.length===10,'星火行动技能或阶段已变 '+name);
    const skill=skills[skillId].levels.map(a=>({name:a.name,type:a.skillType,cost:a.spData.spCost,initial:a.spData.initSp,
      recovery:a.spData.spType,duration:a.duration,range:a.rangeId,params:bb(a.blackboard)}));
    const sp=skill.at(-1);
    const recovery=['burst','armor','wolf','thorns'].includes(kit)?'INCREASE_WHEN_ATTACK':kit==='shield'?'INCREASE_WHEN_TAKEN_DAMAGE':'INCREASE_WITH_TIME';
    const activation=kit==='reflect'?'PASSIVE':['buff','medic','liberator','stance','sweep','arts','thorns'].includes(kit)?'MANUAL':'AUTO';
    ensure(sp.type===activation&&(kit==='reflect'||sp.recovery===recovery),'星火行动技能机制已变 '+name);
    for(const k of new Set([p.rangeId,...skill.map(a=>a.range)].filter(Boolean))){
      ensure(ranges[k]?.grids?.length,'缺少攻击范围 '+k);fields[k]=ranges[k].grids;
    }
    if(kit==='arts')fields['2-2']=ranges['2-2'].grids;
    const tier=(t,rank)=>bb(t.candidates?.filter(a=>a&&a.requiredPotentialRank<=rank).at(-1)?.blackboard);
    pool[name]={id,name,number,kit,stars:+unit.rarity.slice(-1),position:unit.position,job:unit.profession,role:unit.subProfessionId,
      nation:unit.nationId,range:p.rangeId,limit:p.maxLevel,skillId,skill,trait:bb(unit.trait?.candidates?.at(-1)?.blackboard),
      talentsByPot:Array.from({length:6},(_,i)=>unit.talents.map(a=>tier(a,i))),
      stats:p.attributesKeyFrames.map(x=>x.data),trust:unit.favorKeyFrames.at(-1).data,modules:{},
      potentials:unit.potentialRanks.map(t=>(t.buff?.attributes?.attributeModifiers??[]).map(a=>[a.attributeType,a.value])),
      random:randomMembers.has(name)};
  }
  if(hot.size>=3)hot.delete(hot.keys().next().value);
  hot.set(d.manifest,{pool,fields});
  return {pool,fields};
}
export function openScene(db,ref,id=FIRE){
  ensure(id===FIRE||id===PATRIOT_ID,'首领战 ID 不符');
  const templates=fireData(db,ref),{pool,fields}=operators(db,templates);
  const normal=id===PATRIOT_ID,d=normal?fastPatriotData(db,ref):templates;
  ensure(templates.rev===d.rev,'首领和干员表版本不一致');
  return {...d,pool:{...templates.pool,...pool},model:normal?OPEN_PATRIOT:OPEN_FIRE,ranges:fields};
}
export function sceneForFire(db,ref,q){return q?.freeSearch?openScene(db,ref,q.stage==='7-18'?PATRIOT_ID:FIRE):fireData(db,ref)}
export function freeRoster({book,owned,local,q,included,train,permit,skips}){
  const rules=rulesFor(q);
  ensure(!q.bench?.length&&!q.requireMove&&!q.minRedeploys&&!q.core&&!q.devices&&!q.maxDevices&&!q.fireSignal&&
    [undefined,'idle','solo','starfire'].includes(q.challenge),'自由编队支持选人、站位、开技与撤退。暂不支持后备、装置、单核和再部署。');
  ensure(!q.faction||q.faction==='abyssal','目前可限定深海猎人');
  ensure(q.elite==null||q.elite===2,'此首领战模型暂限精二干员');
  q.freeSearch=true;
  q.maxOperators=Math.min(q.maxOperators??9,rules.limit,rules.slots,rules.cells,rules.maxActions,9);
  if(q.strict||rules.ids.includes('idle'))q.strict=true;
  for(const [name,skill]of Object.entries(fireSkills)){
    const op=book.byName.get(name);
    const bad=reason=>skips.push({name,reason});
    if(!permit(op))continue;
    const x=local?owned.get(op.id):null;
    if(local&&!x)continue;
    if(q.faction&&!isHunter(name)||q.groundOnly&&['MEDIC','SNIPER','CASTER'].includes(op.job)||
      rules.ids.includes('no_medic')&&op.job==='MEDIC') {bad('与职业、阵营或地面限制冲突');continue}
    if(rules.ids.includes('no_rng')&&randomMembers.has(name)){bad('有随机天赋或技能');continue}
    if((q.strict||rules.ids.includes('no_manual'))&&name==='玛恩纳'){bad('不开技能无法主动攻击');continue}
    const s=q.training?.[name]??{};
    const level=x?x.level:Math.min(s.level??q.level??90,op.levels[2]),potential=x?x.potential:s.potential??sample[name]??1;
    const skillLevel=x?x.skillLevel===7?7+(x.mastery[skill-1]??0):x.skillLevel:s.skillLevel??q.skillLevel??10;
    if((x?.elite??s.elite??2)!==2||level>(q.level??90)){bad('需要精二且等级不能超过上限');continue}
    if(x&&x.trust==null||x&&x.trust>0&&x.trust<100){bad('需要确认信赖已满 100% 或为 0%');continue}
    if(!skillLevel||skillLevel>(q.skillLevel??10)||s.skill&&s.skill!==skill){bad('需要 S'+skill+' 的有效练度');continue}
    const trust=x?x.trust>=100:s.trust??q.trust??true;
    let gear='none';
    if(!q.noModules&&trust&&level>=(op.stars===6?60:50)){
      const letters=hunterGear[name]??'';
      const pick=x?[...letters].filter(k=>x.modules?.[k]).sort((a,b)=>x.modules[b]-x.modules[a])[0]:letters[0];
      if(pick)gear=pick+(x?x.modules[pick]:3);
    }
    if(s.module&&s.module!==gear){
      if(s.module==='none'||!q.noModules&&trust&&hunterGear[name]?.includes(s.module[0])&&/^[XY][1-3]$/.test(s.module))gear=s.module;
      else{bad('模组与限制冲突');continue}
    }
    if(q.allowManualEquipped===false&&['MANUAL'].includes(s.type??(isHunter(name)?['歌蕾蒂娅','乌尔比安'].includes(name)?'AUTO':'MANUAL':
      ['buff','medic','liberator','stance','sweep','arts','thorns'].includes(attachments[name][1])?'MANUAL':'AUTO'))){bad('该技能为手动触发');continue}
    included.push(name);
    train[name]={level,elite:2,skill,skillLevel,trust,potential,module:gear};
  }
  q.training=train;
  q.elite=2;q.level??=90;q.skillLevel??=10;
}
