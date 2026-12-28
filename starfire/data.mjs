import {version,reader,revStats} from '../catalog/db.mjs';
import {contentId,ensure} from '../catalog/source.mjs';
import {oneStage,stageEnemies,previewMap} from '../catalog/query.mjs';
import {timeline,buildRoute,label} from '../src/stage.js';
import {levelRecord} from '../scripts/normalize.mjs';
import {hunterPool} from '../patriot/data.mjs';
import {fireRoute} from './routes.mjs';
import {readFileSync,existsSync} from 'node:fs';
export const FIRE='hard_07-04',FIRE_MODEL='H7-4/hunters-1';
const bb=xs=>Object.fromEntries((xs??[]).map(x=>[x.key,x.value]));
const tags={enemy_1077_sotihd:'dog',enemy_1078_sotisc:'soldier',enemy_1078_sotisc_2:'veteran',enemy_1079_sotisp_2:'sniper',
  enemy_1081_sotisd_2:'shield',enemy_1084_sotidm_2:'sarkaz',enemy_1083_sotiab_2:'leader',enemy_1506_patrt:'boss'};
export function extractFire(db,ref){
  const rev=version(db,ref),rd=reader(db,rev),row=oneStage(db,{ref:rev,stage:FIRE});
  const l=rd.level(row.level),src=rd.table('stage_table').stages[row.id],s=levelRecord({id:row.id,s:src},l,rd.table('zone_table').zones[src.zoneId]);
  ensure(row.code==='H7-4'&&s.waves.length===2&&s.waves.every(w=>w.maxTimeWaitingForNextWave===-1&&!w.postDelay)&&
    s.grid.length===9&&s.grid[0].length===13&&s.options.initialCost===10&&s.options.moveMultiplier===.5&&s.options.costIncreaseTime===1,
    '星火行动地图或波次已变化');
  ensure(!l.globalBuffs?.length&&!l.runes?.length&&!l.predefines?.tokenCards?.length&&!l.predefines?.characterInsts?.length&&
    s.devices.length===1&&s.devices[0].id==='trap_011_ore'&&label(s,s.devices[0])==='G8'&&
    Object.keys(l.branches??{}).every(n=>n==='frstar_frosts')&&
    l.waves.every(w=>w.fragments.every(f=>f.actions.every(a=>!a.dontBlockWave&&['SPAWN','PREVIEW_CURSOR'].includes(a.actionType)))),
    '星火行动新增机制需先核对');
  const merged=stageEnemies(db,{stage:FIRE,ref:rev,limit:100}).items;
  const dbFoes=rd.get('levels/enemydata/enemy_database.json').enemies;
  const enemies={};
  for(const e of merged){
    const o=e.data,tag=tags[e.id];
    ensure(tag&&o.motion==='WALK'&&e.usesDatabase&&(tag==='boss'||!o.skills?.length),'星火行动敌人已变化 '+e.id);
    // Level 1 and the local override specify deltas. Preserve lower level
    // skills by prefabKey and blackboard entries by key, including rage.
    const chain=dbFoes.find(t=>t.Key===e.id).Value.filter(t=>t.level<=e.level).sort((a,b)=>a.level-b.level);
    const buffs={},skills={};
    for(const v of [...chain.map(t=>t.enemyData),o]){
      Object.assign(buffs,bb(v.talentBlackboard));
      for(const u of v.skills??[])skills[u.prefabKey]={...skills[u.prefabKey],initial:u.initCooldown,cooldown:u.cooldown,...bb(u.blackboard)};
    }
    enemies[e.id]={id:e.id,tag,name:o.name,...o.attributes,radius:o.rangeRadius??0,life:o.lifePointReduce,buffs,skills};
  }
  const boss=enemies.enemy_1506_patrt;
  ensure(boss.maxHp===60000&&boss.atk===2000&&boss.buffs['reborn.duration']===30&&boss.skills['Immo[Rage]']?.atk_scale===.05&&
    boss.skills['throwspear[Rage]']?.cooldown===20&&boss.buffs['reborn.patrt_t_state_2[reborn_invincible].duration']===15&&
    enemies.enemy_1081_sotisd_2.moveSpeed===.4&&enemies.enemy_1081_sotisd_2.buffs['taunt.taunt_level']===1,'首领或盾卫参数变化');
  const routes={},alternates={axis:{},center:{},wide:{},flip:{}},waves=s.waves.map((w,i)=>{
    const a=timeline({...s,waves:[w]}),b=timeline({...s,waves:[w]},false);
    return a.map((x,k)=>{
      ensure(b[k].id===x.id&&b[k].route===x.route&&enemies[x.id],'出怪顺序变化');
      if(!routes[x.route]){
        const r=s.routes[x.route];
        routes[x.route]=fireRoute(s,r);
        alternates.axis[x.route]=buildRoute(s,r);
        alternates.center[x.route]=fireRoute(s,r,{offsets:false});
        alternates.wide[x.route]=fireRoute(s,r,{radius:.35});
        alternates.flip[x.route]=fireRoute(s,r,{flip:true});
      }
      return {wave:i+1,route:x.route,id:x.id,time:x.time,raw:b[k].time};
    });
  });
  ensure(waves[0].length===83&&waves[1].length===13&&waves[0][0].id===boss.id&&waves.flat().filter(x=>x.id===boss.id).length===1,'目标数变化');
  const rangeTable=rd.table('range_table'),trap=rd.table('skill_table').sktok_ore.levels[0];
  const shrine={...s.devices[0],interval:trap.spData.spCost,hit:bb(trap.blackboard).value,area:rangeTable[trap.rangeId].grids};
  const pool=hunterPool(db,rd);
  const ghost=pool.归溟幽灵鲨;
  const thirdId=rd.table('character_table')[ghost.id].skills[2].skillId;
  ghost.thirdId=thirdId;
  ghost.third=rd.table('skill_table')[thirdId].levels.map(v=>({name:v.name,type:v.skillType,cost:v.spData.spCost,initial:v.spData.initSp,
    recovery:v.spData.spType,params:bb(v.blackboard),duration:v.duration,range:v.rangeId}));
  ensure(ghost.third.at(-1).params['attack@hp_ratio']===.03&&pool.歌蕾蒂娅.skill.at(-1).range==='3-14','手动技能已改变');
  const ranges=Object.fromEntries([...new Set([...Object.values(pool).map(o=>o.range),'3-14'])].map(k=>[k,rangeTable[k].grids]));
  const obj={rev,model:FIRE_MODEL,manifest:revStats(db,rev).digest,stageId:row.id,code:row.code,name:row.name,config:s.options,
    grid:previewMap(l).symbols,shrine,enemies,waves,routes,alternates,pool,ranges,device:null};
  const clean=JSON.parse(JSON.stringify(obj));
  return {...clean,digest:contentId(clean)};
}
export function fireData(db,ref){
  const path=new URL('snapshot.json',import.meta.url),rev=version(db,ref);
  if(existsSync(path)){
    const value=JSON.parse(readFileSync(path,'utf8')),{digest,...body}=value;
    if(value.rev===rev&&value.manifest===revStats(db,rev).digest&&value.model===FIRE_MODEL&&contentId(body)===digest)return value;
  }
  return extractFire(db,rev);
}
