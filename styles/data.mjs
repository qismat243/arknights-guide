import {reader,revStats,version} from '../catalog/db.mjs';
import {ensure,contentId} from '../catalog/source.mjs';
import {prepareStage,tileFits,rangeCells,label} from '../src/stage.js';
import {stageRuntime} from '../catalog/runtime.mjs';
export const STYLE_MODEL='challenge/1.0';
const roles=[
  ['char_144_red',2,'uniequip_002_red','drop'],
  ['char_243_waaifu',2,'uniequip_002_waaifu','drop'],
  ['char_1028_texas2',2,'uniequip_003_texas2','drop'],
  ['char_344_beewax',1,null,'phalanx'],['char_388_mint',1,null,'phalanx'],['char_426_billro',1,null,'phalanx']
];
const bb=xs=>Object.fromEntries((xs??[]).map(o=>[o.key,o.value]));
const current=t=>t?.candidates?.filter(a=>a&&!a.requiredPotentialRank).at(-1);
const loaded=new Map();
export function styleRoster(db,ref){
  const rev=version(db,ref),fingerprint=revStats(db,rev).digest;
  if(loaded.has(fingerprint))return loaded.get(fingerprint);
  const rd=reader(db,rev),ch=rd.table('character_table'),skills=rd.table('skill_table'),
    mods=rd.table('battle_equip_table'),desc=rd.table('uniequip_table').equipDict;
  const pool=roles.map(([id,num,gear,type])=>{
    const o=ch[id],ph=o.phases[2],stats=ph.attributesKeyFrames.at(-1).data,trust=o.favorKeyFrames.at(-1).data;
    const sid=o.skills[num-1].skillId,s=skills[sid].levels.at(-1),bonus=bb(s.blackboard);
    const mod=gear?mods[gear].phases.at(-1):null,attr=bb(mod?.attributeBlackboard),special=bb(current(mod?.parts[0].overrideTraitDataBundle)?.blackboard);
    const talent=bb(current(o.talents?.[0])?.blackboard);
    ensure((!gear||desc[gear].charId===id)&&s.skillType===(type==='drop'?'PASSIVE':'MANUAL')&&stats.attackSpeed===100,'专项技能或模组变更 '+o.name);
    const atk=stats.atk+trust.atk+(attr.atk??0);
    const phys=['红','槐琥'].includes(o.name);
    const scale=bonus.atk_scale??bonus['attack@atk_scale']??1;
    const mult=(bonus.atk??0)+(type==='drop'?(special.atk??0)+(phys?0:talent.atk):0);
    const power=Math.floor(atk*(1+mult)+1e-6)*scale;
    return {id,name:o.name,job:o.profession,position:o.position,type,stars:+o.rarity.slice(-1),elite:2,level:ph.maxLevel,skill:num,
      skillId:sid,skillName:s.name,skillType:s.skillType,sl:10,module:gear,gear:gear?desc[gear].typeName2+'3':'none',
      cost:stats.cost,cooldown:stats.respawnTime,atk,power,phys,
      // Conservative 18 s lock for Texas even if a module could shorten it.
      refund:special.withdraw_cost_recover_ratio??.5,range:s.rangeId??ph.rangeId,interval:stats.baseAttackTime,
      duration:s.duration,initial:s.spData.initSp,sp:s.spData.spCost,
      noBasicTrait:o.subProfessionId==='phalanx'&&o.description.includes('不攻击'),fast:o.subProfessionId==='executor'};
  });
  ensure(pool.slice(0,3).every(x=>x.cooldown===18&&x.position==='MELEE')&&pool.slice(3).every(x=>x.noBasicTrait&&x.duration===20),'专项干员分支数据变更');
  const data={rev,pool,digest:contentId(pool)};loaded.set(fingerprint,data);return data;
}
export function styleStage(db,s,q={}){
  const runtime=stageRuntime(db,s,q),ctx=prepareStage(runtime,s.code);
  return {ctx,runtime};
}
export function infoFor(c,pool){
  const {s,ranges,events}=c;
  const unsupported=s.dream||s.sky||events.some(o=>o.enemy.radius>0||o.enemy.flying||o.enemy.bomb||o.enemy.doze||o.path.some(p=>p.distance));
  if(unsupported)throw Error('落地技能和无A组专项仅适配纯近战、无额外地形伤害的标准路线');
  const pads=[];
  for(let row=0;row<s.grid.length;row++)for(let col=0;col<s.grid[0].length;col++){
    const loc={row,col};const cell=label(s,loc);
    const zones=new Map();
    for(const o of pool)if(tileFits(s,o,row,col)){
      const area=rangeCells(s,ranges[o.range],row,col,'E');
      zones.set(o.name,area);
    }
    if(zones.size)pads.push({...loc,cell,zones});
  }
  return {c,pool,pads};
}
