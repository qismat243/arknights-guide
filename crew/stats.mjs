// Apply account attributes only to this transient, single-revision runtime.
// Legacy example snapshots keep their original assumptions.
import {reader} from '../catalog/db.mjs';
import {ensure} from '../catalog/source.mjs';
const statKeys={COST:'cost',ATK:'atk',MAX_HP:'maxHp',DEF:'def',RESPAWN_TIME:'respawnTime',ATTACK_SPEED:'attackSpeed',MAGIC_RESISTANCE:'magicResistance'};
const params=lst=>Object.fromEntries((lst??[]).map(q=>[q.key,q.value]));
export function applyPersonalStats(db,rev,data,levels){
  const r=reader(db,rev),people=r.table('character_table'),skills=r.table('skill_table'),trust=r.table('favor_table').favorFrames;
  for(const [name,t] of Object.entries(levels)){
    if(t.potential==null&&t.favor==null&&t.mastery==null)continue;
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
    for(const p of unit.phases)for(const frame of p.attributes)for(const [k,v] of Object.entries(plus))frame[k]=(frame[k]??0)+v;
    unit.talents=(raw.talents??[]).map(tier=>(tier?.candidates??[]).filter(a=>a&&(a.requiredPotentialRank??0)<=rank)
      .map(a=>({name:a.name,phase:+a.unlockCondition.phase.slice(-1),level:a.unlockCondition.level,rank:a.requiredPotentialRank??0,params:params(a.blackboard)}))
      .sort((a,b)=>a.phase-b.phase||a.level-b.level||a.rank-b.rank));
    if(t.mastery>0){
      const first=unit.skills[0],levels=skills[first?.id]?.levels;
      ensure(levels?.length>=7+t.mastery,'专精数据不完整 '+name);
      for(const l of levels.slice(7,7+t.mastery))first.levels.push({sp:l.spData.spCost,initial:l.spData.initSp,recovery:l.spData.spType,
        charges:l.spData.maxChargeTime,duration:l.duration,range:l.rangeId,params:params(l.blackboard)});
    }
    unit.profileStats={potential:t.potential,favor:t.favor,mastery:t.mastery};
  }
  return data;
}
