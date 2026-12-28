// Numeric material for the ordinary 7-18 encounter, read from one immutable snapshot.
import {version,reader,revStats} from '../catalog/db.mjs';
import {ensure,contentId} from '../catalog/source.mjs';
import {oneStage,stageEnemies,previewMap} from '../catalog/query.mjs';
import {levelRecord} from '../scripts/normalize.mjs';
import {timeline,buildRoute,label} from '../src/stage.js';
import {readFileSync} from 'node:fs';

export function fastPatriotData(db,rev){
  try{
    const {manifest,data}=JSON.parse(readFileSync(new URL('snapshot.json',import.meta.url),'utf8'));
    const {digest,...payload}=data;
    if(data.rev===rev && data.stageId===PATRIOT_ID && data.model===PATRIOT_MODEL &&
       manifest===revStats(db,rev).digest && contentId(payload)===digest)return data;
  }catch{}
  return patriotData(db,rev);
}

export const PATRIOT_ID='main_07-16', PATRIOT_MODEL='7-18/1.1';
export const members={
  乌尔比安:['char_4145_ulpia',2,['002','003']],歌蕾蒂娅:['char_474_glady',2,['002']],
  斯卡蒂:['char_263_skadi',1,['002']],归溟幽灵鲨:['char_1023_ghost2',2,['003']],
  幽灵鲨:['char_143_ghost',1,['002']],安哲拉:['char_218_cuttle',1,['002']]
};
const bb=xs=>Object.fromEntries((xs??[]).map(x=>[x.key,x.valueStr??x.value]));
const last=(xs=[])=>xs?.filter(x=>x&&!x.requiredPotentialRank).at(-1);
export function hunterPool(db,rd){
  const chars=rd.table('character_table'),skills=rd.table('skill_table');
  const combat=rd.table('battle_equip_table'),catalog=rd.table('uniequip_table').equipDict;
  const pool={};
  for(const [name,[id,number,ms]] of Object.entries(members)){
    const op=chars[id],phase=op?.phases[2],skillId=op.skills[number-1].skillId;
    ensure(op.name===name&&phase&&op.groupId==='abyssal','干员资料不匹配 '+name);
    const talents=op.talents.map(t=>bb(last(t.candidates)?.blackboard));
    const potentials=op.potentialRanks.map(p=>(p.buff?.attributes?.attributeModifiers??[]).map(v=>[v.attributeType,v.value]));
    const advanced=op.talents.map(t=>bb(t.candidates?.at(-1)?.blackboard));
    const stringifySkill=key=>skills[key].levels.map(l=>({name:l.name,type:l.skillType,duration:l.duration,
      cost:l.spData.spCost,initial:l.spData.initSp,recovery:l.spData.spType,params:bb(l.blackboard),range:l.rangeId}));
    const skill=stringifySkill(skillId);
    const optional=name==='歌蕾蒂娅'?{firstId:op.skills[0].skillId,first:stringifySkill(op.skills[0].skillId)}:{};
    const modules={};
    for(const key of ms){
      const mod='uniequip_'+key+'_'+id.split('_').at(-1),m=catalog[mod];
      ensure(m.charId===id,'模组归属错误');
      const phases=combat[mod].phases.map(x=>({bonus:bb(x.attributeBlackboard),
        advanced:x.parts.map(p=>bb(p.addOrOverrideTalentDataBundle?.candidates?.at(-1)?.blackboard??p.overrideTraitDataBundle?.candidates?.[0]?.blackboard)),
        parts:x.parts.map(p=>
        bb(last(p.addOrOverrideTalentDataBundle?.candidates)?.blackboard??last(p.overrideTraitDataBundle?.candidates)?.blackboard))}));
      modules[m.typeName2]={id:mod,name:m.uniEquipName,type:m.typeName1+'-'+m.typeName2,phases};
    }
    const attrs=o=>Object.fromEntries(['maxHp','atk','def','magicResistance','cost','blockCnt','baseAttackTime','attackSpeed'].map(k=>[k,o[k]]));
    pool[name]={name,id,number,stars:Number(op.rarity.slice(-1)),position:op.position,job:op.profession,range:phase.rangeId,
      role:op.subProfessionId,limit:phase.maxLevel,stats:phase.attributesKeyFrames.map(t=>({level:t.level,...attrs(t.data)})),
      trust:attrs(op.favorKeyFrames.at(-1).data),talents,potentials,advanced,modules,skillId,skill,...optional};
  }
  return pool;
}
export function patriotData(db,ref){
  const rev=version(db,ref),rd=reader(db,rev);
  const row=oneStage(db,{ref:rev,stage:PATRIOT_ID});
  ensure(row.code==='7-18'&&row.difficulty==='NORMAL'&&row.level==='obt/main/level_main_07-16','只接受普通 7-18');
  const l=rd.level(row.level),source=rd.table('stage_table').stages[row.id];
  const s=levelRecord({id:row.id,s:source},l,rd.table('zone_table').zones[source.zoneId]);
  ensure(s.waves.length===2&&s.waves.every(w=>w.maxTimeWaitingForNextWave===-1&&!w.postDelay)&&
    s.extra.join()==='fixedCards'&&s.devices.length===1&&s.devices[0].id==='trap_011_ore'&&label(s,s.devices[0])==='G5'&&
    l.predefines.tokenCards.length===1&&l.predefines.tokenCards[0].inst.characterKey==='trap_012_mine',
    '7-18 波次、场地或预设装置已变化');
  const stats=stageEnemies(db,{ref:rev,stage:row.id,limit:100}).items;
  const enemies={};
  for(const e of stats){
    const d=e.data;
    ensure(e.level===0&&!e.hasOverrides&&d.motion==='WALK'&&e.usesDatabase,'7-18 敌人模板改变');
    const key=e.id;
    const tag=({enemy_1077_sotihd:'dog',enemy_1078_sotisc:'soldier',enemy_1079_sotisp:'sniper',enemy_1082_soticn:'mortar',
      enemy_1083_sotiab:'raider',enemy_1083_sotiab_2:'leader',enemy_1084_sotidm:'sarkaz',enemy_1506_patrt:'boss'})[key];
    ensure(tag&&(tag==='boss'||!d.skills?.length),'7-18 敌人未覆盖 '+key);
    enemies[key]={id:key,tag,name:d.name,...d.attributes,radius:d.rangeRadius??0,life:d.lifePointReduce,
      buffs:bb(d.talentBlackboard),skills:Object.fromEntries((d.skills??[]).map(k=>[k.prefabKey,{initial:k.initCooldown,cooldown:k.cooldown,...bb(k.blackboard)}]))};
  }
  const boss=enemies.enemy_1506_patrt;
  ensure(boss?.maxHp===45000&&boss.buffs['reborn.duration']===60&&boss.skills['throwspear[Rage]']?.cooldown===20,'爱国者规则变化');
  const ranges=rd.table('range_table');
  const altar=rd.table('skill_table').sktok_ore.levels[0];
  const shrine={...s.devices[0],interval:altar.spData.spCost,hit:bb(altar.blackboard).value,area:ranges[altar.rangeId].grids};
  const preset=l.predefines.tokenCards[0],trap=rd.table('character_table')[preset.inst.characterKey];
  const attrs=trap.phases[0].attributesKeyFrames[0].data,skill=rd.table('skill_table')[trap.skills[0].skillId].levels[0];
  const fx=bb(skill.blackboard);
  const device={name:trap.name,limit:preset.initialCnt,cost:attrs.cost,cooldown:attrs.respawnTime,
    charge:skill.spData.spCost-skill.spData.initSp,damage:fx.damage,factor:fx.damage_scale,seconds:fx.duration,radius:.55};
  ensure(trap.name==='干扰地雷'&&preset.mainSkillLvl===1&&device.limit===15&&device.charge===25&&device.cost===5&&
    device.cooldown===7&&device.factor===1.5&&device.seconds===15&&device.damage===2000&&skill.skillType==='AUTO','本关装置数值改变');
  const routes={},waves=s.waves.map((wave,k)=>{
    const timed=timeline({...s,waves:[wave]}),raw=timeline({...s,waves:[wave]},false);
    return timed.map((e,i)=>{
      ensure(raw[i].id===e.id&&raw[i].route===e.route&&enemies[e.id],'生成顺序不一致');
      routes[e.route]??=buildRoute(s,s.routes[e.route]);
      return {wave:k+1,route:e.route,id:e.id,time:e.time,raw:raw[i].time};
    });
  });
  ensure(waves[0].length===19&&waves[1].length===26&&waves[0][0].id===boss.id&&
    waves[0].at(-1).raw===113.3&&waves[1].at(-1).raw===114,'7-18 目标或时间已变化');
  const pool=hunterPool(db,rd);
  const gridRanges=Object.fromEntries([...new Set(Object.values(pool).flatMap(u=>[u.range,...u.skill.map(x=>x.range)]).filter(Boolean))].map(k=>[k,ranges[k].grids]));
  const data={rev,model:PATRIOT_MODEL,date:revStats(db,rev).data_version,stageId:row.id,code:row.code,name:row.name,
    config:s.options,grid:previewMap(l).symbols,shrine,enemies,waves,routes,pool,ranges:gridRanges,device};
  return {...data,digest:contentId(data)};
}
