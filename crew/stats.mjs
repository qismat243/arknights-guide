// Apply account attributes only to this transient, single-revision runtime.
// Legacy example snapshots keep their original assumptions.
import {fieldSkill} from '../src/roster.js';
import {reader} from '../catalog/db.mjs';
import {ensure} from '../catalog/source.mjs';
const statKeys={COST:'cost',ATK:'atk',MAX_HP:'maxHp',DEF:'def',RESPAWN_TIME:'respawnTime',ATTACK_SPEED:'attackSpeed',MAGIC_RESISTANCE:'magicResistance'};
const params=lst=>Object.fromEntries((lst??[]).map(q=>[q.key,q.value]));
// X branches whose trait and talent effects are implemented in battle-sim.
export const fieldModules=new Set(['乌尔比安','煌','纯烬艾雅法拉']);
function equipField(r,unit,raw,t,plus){
  const info=r.table('uniequip_table'),rank=t.potential-1,tier=Number(t.module[1]);
  const id=info.charEquip[unit.id]?.find(k=>info.equipDict[k]?.typeName2==='X');
  const spec=info.equipDict[id],stage=r.table('battle_equip_table')[id]?.phases?.[tier-1];
  ensure(fieldModules.has(unit.name)&&/^X[123]$/.test(t.module)&&spec?.charId===unit.id&&stage?.equipLevel===tier&&
    t.elite===2&&t.level>=spec.unlockLevel&&t.favor>=[0,0,50,100][tier],'模组未解锁或尚未适配 '+unit.name);
  for(const a of stage.attributeBlackboard){
    const key=statKeys[a.key.toUpperCase()];
    ensure(['maxHp','atk'].includes(key)&&Number.isFinite(a.value),'未知模组属性 '+unit.name);
    plus[key]=(plus[key]??0)+a.value;
  }
  const active=data=>data?.candidates?.filter(a=>a&&(a.requiredPotentialRank??0)<=rank&&a.unlockCondition.level<=t.level)
    .sort((a,b)=>a.requiredPotentialRank-b.requiredPotentialRank).at(-1);
  for(const part of stage.parts){
    const trait=active(part.overrideTraitDataBundle),talent=active(part.addOrOverrideTalentDataBundle);
    if(trait)unit.trait=params(trait.blackboard);
    if(talent){
      ensure(raw.talents[talent.talentIndex]&&unit.talents[talent.talentIndex].some(x=>x.name===talent.name),'模组天赋变化 '+unit.name);
      unit.talents[talent.talentIndex].push({name:talent.name,phase:2,level:talent.unlockCondition.level,rank,params:params(talent.blackboard)});
    }
    ensure(trait||talent,'模组效果缺失 '+unit.name);
  }
  const key=({煌:'atk_scale',乌尔比安:'heal_scale',纯烬艾雅法拉:'ep_heal_ratio'})[unit.name];
  ensure(unit.trait?.[key]>0,'模组特性变化 '+unit.name);
}
export function applyPersonalStats(db,rev,data,levels,fieldKits=false){
  const r=reader(db,rev),people=r.table('character_table'),skills=r.table('skill_table'),trust=r.table('favor_table').favorFrames;
  for(const [name,t] of Object.entries(levels)){
    if(t.potential==null&&t.favor==null&&t.mastery==null&&t.module==null)continue;
    const unit=data.operators.find(o=>o.name===name),raw=people[unit?.id];
    ensure(raw&&Number.isInteger(t.potential)&&t.potential>=1&&t.potential<=6,'潜能无法还原 '+name);
    ensure(Number.isInteger(t.favor)&&t.favor>=0&&t.favor<=200&&Number.isInteger(t.mastery)&&t.mastery>=0&&t.mastery<=3,'信赖或专精无效 '+name);
    ensure(t.mastery===0||t.elite===2&&t.skillLevel===7,'技能未达到专精条件 '+name);
    const rank=t.potential-1;
    const plus={};
    for(const p of raw.potentialRanks.slice(0,rank)){
      for(const a of p.buff?.attributes?.attributeModifiers??[]){
        const k=statKeys[a.attributeType];ensure(k&&a.formulaItem==='ADDITION','尚未建模该潜能加成 '+name);
        plus[k]=(plus[k]??0)+a.value;
      }
    }
    const phase=trust.find(v=>v.data.percent===t.favor)?.data.battlePhase;
    const last=raw.favorKeyFrames?.at(-1);
    ensure(Number.isFinite(phase),'信赖档位缺失');
    if(last?.level)for(const k of Object.values(statKeys)){
      const bonus=last.data[k]??0;
      if(bonus)plus[k]=(plus[k]??0)+Math.round(bonus*Math.min(phase/last.level,1));
    }
    unit.talents=(raw.talents??[]).map(tier=>(tier?.candidates??[]).filter(a=>a&&(a.requiredPotentialRank??0)<=rank)
      .map(a=>({name:a.name,phase:+a.unlockCondition.phase.slice(-1),level:a.unlockCondition.level,rank:a.requiredPotentialRank??0,params:params(a.blackboard)}))
      .sort((a,b)=>a.phase-b.phase||a.level-b.level||a.rank-b.rank));
    if(t.module!=null){
      ensure(fieldKits&&typeof t.module==='string','该求解版本未启用模组');
      equipField(r,unit,raw,t,plus);
    }
    for(const p of unit.phases)for(const frame of p.attributes)for(const [k,v] of Object.entries(plus))frame[k]=(frame[k]??0)+v;
    if(t.mastery>0){
      const first=unit.skills[(fieldKits?fieldSkill(name,t.elite):1)-1],levels=skills[first?.id]?.levels;
      ensure(levels?.length>=7+t.mastery,'专精数据不完整 '+name);
      for(const l of levels.slice(7,7+t.mastery))first.levels.push({sp:l.spData.spCost,initial:l.spData.initSp,recovery:l.spData.spType,
        charges:l.spData.maxChargeTime,duration:l.duration,range:l.rangeId,params:params(l.blackboard)});
    }
    unit.profileStats={potential:t.potential,favor:t.favor,mastery:t.mastery,...(t.module?{module:t.module}:{})};
  }
  return data;
}
