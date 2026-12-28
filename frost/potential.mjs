// Apply potential to the selected three-operator challenge. The same CN
// version supplies the base stats, module overrides and talent thresholds.
import {reader} from '../catalog/db.mjs';
import {ensure,contentId} from '../catalog/source.mjs';
import {dataFrost} from './data.mjs';
import {runFrost,compileFrost} from './engine.mjs';
import {frameCheck} from './frame-check.mjs';
import {preset,ordered} from './checks.mjs';

const values=o=>Object.fromEntries((o?.blackboard??[]).map(x=>[x.key,x.value]));
const atTier=(o,tier)=>o?.candidates?.findLast(c=>(c.requiredPotentialRank??0)<tier);
export function potentialTable(db,d){
  const source=reader(db,d.rev),chars=source.table('character_table'),eq=source.table('battle_equip_table');
  const result={};
  for(const k of ordered){
    const one=d.pool[k],o=chars[one.id],mods=eq[one.mod].phases.at(-1).parts;
    ensure(o.potentialRanks.length===5,'潜能数量变化');
    result[k]=Array.from({length:6},(_,rank)=>{
      const unit=structuredClone(one);unit.potential=rank+1;
      for(const t of o.potentialRanks.slice(0,rank)){
        for(const a of t.buff?.attributes?.attributeModifiers??[]){
          ensure(a.formulaItem==='ADDITION'&&['COST','ATK','RESPAWN_TIME'].includes(a.attributeType),'潜能属性未适配');
          if(a.attributeType==='COST')unit.cost+=a.value;
          if(a.attributeType==='ATK')unit.atk+=a.value;
        }
      }
      unit.parts=mods.map(p=>values(atTier(p.addOrOverrideTalentDataBundle,rank+1)??atTier(p.overrideTraitDataBundle,rank+1)));
      unit.talents=o.talents.map(t=>values(atTier(t,rank+1)));
      if(k==='E')unit.speed+=unit.parts[1].attack_speed-one.parts[1].attack_speed;
      ensure(Number.isFinite(unit.atk)&&Number.isFinite(unit.speed)&&unit.cost>0,'潜能数据错误');
      return unit;
    });
  }
  return result;
}
export function tierScene(d,table,tiers){
  const pool={...d.pool};
  for(const code of ordered){
    const level=tiers[code]??1;
    ensure(Number.isInteger(level)&&level>=1&&level<=6,'潜能超限');
    pool[code]=table[code][level-1];
  }
  const {digest,...base}=d;
  const body={...base,pool};
  return {...body,digest:contentId(body)};
}
// Rebuild intrinsic stats directly from character_table. B (skill 2) and
// b (skill 1) are the same operator and share one potential selection.
export function classicTable(db,d){
  const raw=reader(db,d.rev).table('character_table');
  const buffed=potentialTable(db,d);
  const table={};
  for(const k of ordered){
    const ref=d.pool[k],op=raw[ref.id],stat=op.phases.at(-1).attributesKeyFrames.at(-1).data,trust=op.favorKeyFrames.at(-1).data;
    table[k]=buffed[k].map(o=>{
      const t=o.talents[0];
      const unit={...o,mod:null,gear:'none',atk:stat.atk+trust.atk+(o.atk-ref.atk),speed:stat.attackSpeed+(k==='E'?t.attack_speed:0)};
      unit.parts=k==='P'?[{},t]:k==='E'?[{attack_speed:0},{...t,def_penetrate_fixed:0,max_stack_cnt:0,duration:5}]:[{},{attack_speed:0},t];
      ensure(unit.atk>0&&unit.speed>0&&stat.cost===ref.cost,'无模组基础面板发生变化');
      return unit;
    });
  }
  return table;
}
export function classicScene(d,table,tiers={}){
  const {digest,...body}=tierScene(d,table,tiers);
  const b=body.pool.b,B=d.pool.B;
  ensure(b.id===B.id&&B.skill===2&&B.params['attack@times']===2&&B.params.atk===.5&&B.manual&&B.sp===40&&B.duration===30,
    '毒液散射数据已变化');
  body.pool.B={...B,atk:b.atk,cost:b.cost,speed:b.speed,talents:b.talents,parts:b.parts,potential:b.potential,mod:null,gear:'none'};
  body.noModules=true;
  return {...body,digest:contentId(body)};
}
export const wantsClassic=req=>req.noModules===true||req.noModules==null&&
  (['蓝毒','能天使','白金'].every(n=>req.training?.[n]?.module==='none')||
    (req.prefer==='show'||req.objective==='show')&&!req.strict&&req.allowManualEquipped!==false&&
    req.challenge!=='idle'&&!req.styles?.some(t=>['idle','摆完挂机','no_manual','禁手动技能','布阵后挂机','after_setup'].includes(t))&&(req.maxActions??999)>=5&&
    !Object.values(req.training??{}).some(t=>t.module!=null&&t.module!=='none')&&req.training?.蓝毒?.skill!==1);
// Use the actual E2 attack curve and skill row. No borrowing levels or
// masteries from the library seed. Only the no-module trio is parameterized.
function adaptClassic(db,scene,training={}){
  const {digest,...d}=scene;
  const src=reader(db,d.rev),chars=src.table('character_table'),skills=src.table('skill_table');
  for(const key of 'BEP'){
    const o=d.pool[key],t=training[o.name]??{},level=t.level??o.level,sl=t.skillLevel??o.sl;
    if(level===o.level&&sl===o.sl)continue;
    const phase=chars[o.id].phases[2],frames=phase.attributesKeyFrames;
    ensure(Number.isInteger(level)&&level>0&&level<=phase.maxLevel&&frames.length===2&&frames[0].level===1&&frames[1].level===phase.maxLevel,'精二等级或属性表不符 '+o.name);
    ensure(Number.isInteger(sl)&&sl>=7&&sl<=10,'无模组速射手支持 7 级至专三 '+o.name);
    const [a,b]=frames.map(f=>f.data),atk=o.atk+Math.round(a.atk+(b.atk-a.atk)*(level-1)/(phase.maxLevel-1))-b.atk;
    const all=skills[o.skillId].levels,s=all[sl-1],params=values(s),sp=s.spData.spCost,initial=s.spData.initSp;
    ensure(s.rangeId===all.at(-1).rangeId&&s.skillType===all.at(-1).skillType&&s.spData.spType===all.at(-1).spData.spType&&
      Object.keys(params).sort().join()===Object.keys(o.params).sort().join()&&sp>0&&initial<=sp,'技能机制有变化 '+o.name);
    d.pool[key]={...o,level,sl,atk,initial,sp,duration:s.duration,delay:sp-initial,cycle:s.duration+sp,params};
    // The grid uses b for the same operator's geometry, not Blue Poison's S1.
    if(key==='B')d.pool.b={...d.pool.b,level,atk};
  }
  return {...d,digest:contentId(d)};
}
export function sceneForTrio(db,ref,request={}){
  const d=dataFrost(db,ref);
  const tiers=Object.fromEntries([...ordered].map(c=>[c,request.training?.[d.pool[c].name]?.potential??1]));
  if(wantsClassic(request))return adaptClassic(db,classicScene(d,classicTable(db,d),tiers),request.training);
  if(Object.values(tiers).every(v=>v===1))return d;
  return tierScene(d,potentialTable(db,d),tiers);
}
export function testPotentials(db,d){
  const table=potentialTable(db,d);
  const cases=[],risks=[];
  for(let P=1;P<=6;P++)for(let E=1;E<=6;E++)for(let b=1;b<=6;b++){
    const scene=tierScene(d,table,{P,E,b}),fees=[];
    let used=0;
    for(const o of preset){fees.push(d.initial+o.at-used);used+=scene.pool[o.code].cost;}
    const event=runFrost(compileFrost(scene,{roster:ordered}),preset),frame=frameCheck(scene,preset);
    const a={tiers:[P,E,b],fees,event:event.kills,frame:frame.kills,exposed:frame.caught.length,
      ok:event.ok&&frame.ok,margin:event.margin};
    cases.push(a);
    if(!a.ok)risks.push(a);
  }
  const summarize=k=>table[k].map(o=>({potential:o.potential,cost:o.cost,atk:o.atk,speed:o.speed,
    ...(k==='E'?{blessing:o.talents[1].atk}:k==='b'?{poison:o.parts[2].poison_damage}:{maxScale:o.parts[1]['attack@max_atk_scale']})}));
  return {order:[...ordered].map(k=>d.pool[k].name),plan:preset.map(o=>o.at),total:cases.length,pass:cases.length-risks.length,
    modelOnly:true,feeRanges:preset.map((_,i)=>[Math.min(...cases.map(c=>c.fees[i])),Math.max(...cases.map(c=>c.fees[i]))]),
    stats:Object.fromEntries([...ordered].map(k=>[d.pool[k].name,summarize(k)])),
    risk:risks,nominal:cases[0],max:cases.at(-1),leastMargin:Math.min(...cases.map(c=>c.margin))};
}
