// Compile a fresh stage from one CN database release. Only mechanics,
// not stage names or guide records, decide what can be simulated.
import {reader,version,revStats} from './db.mjs';
import {ensure} from './source.mjs';
import {buildType,passType} from './indexer.mjs';
import {resolveEnemy} from './enemy.mjs';
import {tileAt,prepareStage} from '../src/stage.js';
import {hero} from '../scripts/normalize.mjs';
import {profiles,extraProfiles} from '../src/roster.js';
import {applyPersonalStats} from '../crew/stats.mjs';

export const DYNAMIC='cn-wave/1';
const items=x=>Array.isArray(x)?x.filter(Boolean):[];
const asMap=b=>Object.fromEntries(items(b).map(a=>[a.key,a.valueStr??a.value]));
const basic=new Set([1000,1001,1002,1003,1004,1005,1006,1007,1008,1009,1010,1011,1012,1013,1014,1015,1016,1017,1018,1019,
  1020,1023,1024,1025,1026,1027,1028,1029,1030,1031,1032,1033,1034,1035,1036,1037,1038,1039,
  1041,1042,1043,1044,1045,1046,1047,1051,1052,1053,1054,1055,1056,1057,1061,1062,1063,1071,1077,1078,1079,1086,1087,1093,1140,1500]);
const artDamage=new Set([1011,1018,1023,1031,1036,1038,1041,1051,1068,1074,1086,1168]);
const safeTiles=new Set(['tile_floor','tile_start','tile_end','tile_forbidden','tile_road','tile_wall','tile_flystart',
  'tile_telin','tile_telout','tile_empty','tile_hole','tile_fence','tile_fence_bound','tile_infection','tile_healing','tile_corrosion','tile_defup','tile_grass']);
const cpNumbers=['MOVE','WAIT_FOR_SECONDS','WAIT_FOR_PLAY_TIME','WAIT_CURRENT_FRAGMENT_TIME','WAIT_CURRENT_WAVE_TIME','DISAPPEAR','APPEAR_AT_POS','PATROL_MOVE'];
const family=new Set(['main','hard','activity','daily','promote']);
const book=new Map();
export function sceneBook(db,rev=version(db)){
  const stamp=revStats(db,rev).digest;
  if(book.has(stamp))return book.get(stamp);
  const rd=reader(db,rev);
  const raw=rd.get('levels/enemydata/enemy_database.json').enemies;
  const values=new Map(raw.map(o=>[o.Key,o]));
  const tileInfo=rd.table('stage_table').tileInfo;
  if(book.size>=2)book.delete(book.keys().next().value);
  const x={values,tileInfo};book.set(stamp,x);return x;
}
export function activeRunes(s,l){
  const what=s.difficulty;
  return items(l.runes).filter(r=>{
    const k=r.difficultyMask;
    return k==='ALL'||k===what||what==='NORMAL'&&k===1||what==='FOUR_STAR'&&k===2||k===3;
  });
}
function readRules(s,l,miss){
  const out={excluded:[],excludeIds:[],players:[],enemy:[],replace:{},groups:new Set(),hidden:{},forbidden:[]};
  const cfg=s.options;
  for(const r of activeRunes(s,l)){
    const a=asMap(r.blackboard),job=r.professionMask===1023?null:r.professionMask,place=buildType(r.buildableMask)??'ALL';
    const list=String(a.enemy??'').split('|').filter(Boolean),targets=String(a.char??'').split('|').filter(Boolean);
    const effect={job,place,ids:targets};
    const names=Object.keys(a);
    switch(r.key){
      case 'global_lifepoint':case 'gbuff_lifepoint':cfg.maxLifePoint=a.value;break;
      case 'global_placable_char_num_add':case 'gbuff_placable_char_num':cfg.characterLimit+=a.value;break;
      case 'global_initial_cost_add':cfg.initialCost+=a.value;break;
      case 'cbuff_cost_recovery':case 'global_cost_recovery_mul':cfg.costIncreaseTime*=a.scale;break;
      case 'level_hidden_group_enable':out.groups.add(a.key);break;
      case 'level_enemy_replace':out.replace[a.key]=a.value;break;
      case 'level_predefines_enable':Object.assign(out.hidden,a);break;
      case 'global_forbid_location':{
        const pairs=[...String(a.location).matchAll(/\((\d+),\s*(\d+)\)/g)];
        if(!pairs.length)miss('突袭禁用地块');
        for(const [,row,col]of pairs)out.forbidden.push({row:+row,col:+col});
        break;
      }
      case 'char_exclude':case 'cbuff_excluded':
        if(targets.length)out.excludeIds.push(...targets);
        else if(job&&typeof job==='string')out.excluded.push(job);
        else miss('职业禁令');
        break;
      case 'char_attribute_mul':case 'cbuff_attribute':
        if(names.some(k=>!['atk','def','max_hp','char','attack_speed'].includes(k)))miss('干员属性词条');
        out.players.push({...effect,...a});break;
      case 'char_respawntime_mul':out.players.push({...effect,respawn:a.scale});break;
      case 'cbuff_char_cost':case 'char_cost_mul':out.players.push({...effect,scale:a.scale});break;
      case 'char_blockcnt_add':out.players.push({...effect,block:a.value});break;
      case 'enemy_attackradius_mul':case 'ebuff_attack_radius':
        out.enemy.push({radius:a.scale??a.range_scale,ids:list});break;
      case 'enemy_attribute_add':case 'enemy_attribute_mul':case 'ebuff_attribute':
        if(names.some(k=>!['atk','def','max_hp','magic_resistance','move_speed','attack_speed','base_attack_time','enemy'].includes(k)))miss('敌人属性词条');
        out.enemy.push({ids:list,fields:a,add:r.key==='enemy_attribute_add'});break;
      case 'enemy_weight_add':break; // No forced movement in this model.
      case 'env_system_new':case 'env_gbuff_new':case 'env_gbuff_new_with_verify':miss('关卡环境效果');break;
      default:miss('未实现的环境或难度词条');break;
    }
  }
  if(s.difficulty==='FOUR_STAR'&&cfg.maxLifePoint!==1)miss('突袭附加条件');
  if(s.difficulty==='SIX_STAR'||l.optionalRunes?.length)miss('额外作战词条');
  if(items(l.globalBuffs).length)miss('全场增益');
  if(!family.has(s.mode))miss('特殊玩法的编队与局内加成');
  if(s.environment==='EASY')miss('剧情体验模式加成');
  if(out.players.some(x=>typeof x.job==='number'||!['ALL','RANGED','MELEE'].includes(x.place)))miss('职业或地形限定');
  return out;
}
function applyFoe(s,id,source,miss){
  const e=source.data,a={...e.attributes},nr=Number(id.split('_')[1]);
  const traits=asMap(e.talentBlackboard);
  const skill=items(e.skills).find(a=>['stuncombat','stunattack'].includes(a.prefabKey));
  const noAttack=e.applyWay==='NONE';
  const desc=e.description??'',name=e.name??id;
  if(!basic.has(nr)||items(e.skills).some(o=>o.prefabKey!==skill?.prefabKey)){
    miss((e.levelType==='BOSS'?'首领':'敌人')+'「'+name+'」的特殊机制');
  }
  let radius=['RANGED','ALL'].includes(e.applyWay)?e.rangeRadius??0:0;
  for(const r of s.challengeRules.enemy){
    if(r.ids.length&&!r.ids.includes(id))continue;
    if(r.radius!=null)radius*=r.radius;
    for(const [key,k]of [['atk','atk'],['def','def'],['max_hp','maxHp'],['magic_resistance','magicResistance'],['attack_speed','attackSpeed'],['move_speed','moveSpeed'],['base_attack_time','baseAttackTime']]){
      const v=r.fields?.[key];if(v==null)continue;
      a[k]=r.add?a[k]+v:a[k]*v;
    }
  }
  ensure(a.maxHp>0&&Number.isFinite(a.maxHp),'缺少敌人生命值 '+name);
  if((a.attackSpeed??0)<=0||!(a.baseAttackTime>0)){
    if(!noAttack&&a.atk>0)miss('敌人特殊攻击间隔');
    a.baseAttackTime=3;a.attackSpeed=100;
  }
  ensure(Number.isFinite(a.moveSpeed)&&a.moveSpeed>=0,'缺少敌人移动速度 '+name);
  if(a.moveSpeed===0)miss('静止作战目标');
  if(e.lifePointReduce===0||e.notCountInTotal)miss('非标准计数目标');
  if(!['RANGED','MELEE','ALL','NONE'].includes(e.applyWay))miss('特殊攻击类型');
  if(!['WALK','FLY'].includes(e.motion))miss('特殊移动方式');
  const flying=e.motion==='FLY'||/近地悬浮/.test(desc);
  return {id,name,level:source.level,tag:nr,levelType:e.levelType,maxHp:a.maxHp,atk:a.atk??0,def:a.def??0,magicResistance:a.magicResistance??0,
    attackSpeed:a.attackSpeed,baseAttackTime:a.baseAttackTime,moveSpeed:a.moveSpeed,lifePointReduce:e.lifePointReduce??1,radius,
    flying,noAttack,regen:a.hpRecoveryPerSec??0,blockArmor:nr===1093?traits['Def.def']??130:0,mass:a.massLevel,taunt:traits['taunt.taunt_level']??a.tauntLevel??0,
    ghost:[1008,1026,1053].includes(nr)||/无法被阻挡/.test(desc),hidden:[1009,1019,1023].includes(nr),
    twoTargets:nr===1038&&id.endsWith('_2'),cross:[1018,1036].includes(nr),splash:[1024,1082].includes(nr),rage:traits['atkup.atk'],
    skull:nr===1500,atHp:traits['atkup.hp_ratio']??.5,pierce:nr===1004?traits['defdown.def']:null,
    speedDown:traits['atkSpeedDown.attack_speed'],armorBuff:traits['defup.def'],auraRadius:traits['defup.range_radius'],
    stun:skill&&asMap(skill.blackboard).stun,stunEvery:skill?1+skill.spCost:null,
    drain:traits['periodic_damage.damage']??0,arts:artDamage.has(nr)||desc.includes('法术伤害')&&!basic.has(nr)};
}
function normalizeRoute(route,miss){
  ensure(route?.startPosition&&route.endPosition,'缺少出怪路径端点');
  const mode=route.motionMode,motionMode=mode===1?'FLY':mode===0?'WALK':mode;
  ensure(['WALK','FLY'].includes(motionMode),'无法解释该关的移动模式');
  const points=[];
  for(const a of items(route.checkpoints)){
    const type=typeof a.type==='number'?cpNumbers[a.type]:a.type;
    if(type==='PATROL_MOVE')miss('巡逻切换');
    if(!['PATROL_MOVE','MOVE','APPEAR_AT_POS','DISAPPEAR','WAIT_FOR_SECONDS','WAIT_CURRENT_WAVE_TIME','WAIT_CURRENT_FRAGMENT_TIME'].includes(type)){
      miss('特殊路线指令');continue;
    }
    if(a.randomizeReachOffset||a.reachDistance||Math.abs(a.reachOffset?.x??0)>.5||Math.abs(a.reachOffset?.y??0)>.5)miss('检查点随机或远距偏移');
    const limit=x=>Math.max(-.49,Math.min(.49,x??0));
    points.push({...a,type:type==='PATROL_MOVE'?'MOVE':type,reachDistance:0,randomizeReachOffset:false,
      reachOffset:{x:limit(a.reachOffset?.x),y:limit(a.reachOffset?.y)}});
  }
  if(route.spawnOffset?.x||route.spawnOffset?.y||Math.abs(route.spawnRandomRange?.x??0)>.3||Math.abs(route.spawnRandomRange?.y??0)>.3)miss('敌人出生位置偏移');
  return {motionMode,startPosition:route.startPosition,endPosition:route.endPosition,checkpoints:points};
}
const legacyActions=['SPAWN','PREVIEW_CURSOR','STORY','DIALOG','PLAY_BGM','DISPLAY_ENEMY_INFO','ACTIVATE_PREDEFINED'];
function schedule(s,l,miss){
  const groups=s.challengeRules.groups,seen=new Map(),used=new Set();
  const waves=[];
  let pad=0;
  for(const [index,wave]of items(l.waves).entries()){
    const fragments=items(wave.fragments).map(f=>{
      const actions=[];
      for(const a of items(f.actions)){
        const actionType=typeof a.actionType==='number'?legacyActions[a.actionType]:a.actionType;
        if(a.hiddenGroup&&!groups.has(a.hiddenGroup))continue;
        if(actionType==='SPAWN'){
          if(a.isUnharmfulAndAlwaysCountAsKilled){miss('友方或脚本目标');continue}
          if(a.managedByScheduler===false||a.blockFragment)miss('受条件控制的出怪');
          if(a.randomSpawnGroupKey||a.randomSpawnGroupPackKey||a.randomType&&a.randomType!=='ALWAYS'||a.refreshType&&a.refreshType!=='ALWAYS'){
            miss('随机分支出怪');
            const key=a.randomSpawnGroupKey||a.randomSpawnGroupPackKey;
            if(key){const name=index+'#'+key;if(seen.has(name))continue;seen.set(name,true)}
          }
          const id=s.challengeRules.replace[a.key]??a.key;
          const k=a.routeIndex;
          if(!s.routes[k])s.routes[k]=normalizeRoute(l.routes?.[k],miss);
          used.add(id);
          actions.push({key:id,routeIndex:k,count:a.count,actionType,preDelay:a.preDelay??0,interval:a.interval??0,
            autoPreviewRoute:a.autoPreviewRoute,autoDisplayEnemyInfo:a.autoDisplayEnemyInfo,dontBlockWave:!!a.dontBlockWave});
        }else if(['STORY','PREVIEW_CURSOR','DISPLAY_ENEMY_INFO','PLAY_BGM','DIALOG','EMPTY','PLAY_OPERA'].includes(actionType)){
          if(actionType==='PLAY_OPERA'||a.blockFragment&&actionType!=='STORY')miss('剧情触发时序');
          actions.push({actionType:actionType==='PREVIEW_CURSOR'?actionType:'DISPLAY_ENEMY_INFO',preDelay:a.preDelay??0});
        }else miss('中途机关或事件');
      }
      return {preDelay:f.preDelay??0,actions};
    });
    if(!fragments.some(f=>f.actions.some(a=>a.actionType==='SPAWN'))){
      pad+=Math.max(0,wave.preDelay??0)+Math.max(0,wave.postDelay??0);continue;
    }
    waves.push({index,preDelay:pad+(wave.preDelay??0),postDelay:Math.max(0,wave.postDelay??0),wait:wave.maxTimeWaitingForNextWave??-1,fragments});
    pad=0;
  }
  ensure(used.size>0,'没有可独立计算的敌人波次');
  s.waves=waves;
  return used;
}
function mapData(s,l,miss,tileInfo){
  const grid=l.mapData?.map;
  ensure(grid?.length&&grid[0]?.length&&grid.every(v=>v.length===grid[0].length),'地图缺少完整地块');
  ensure(grid[0].length<=52&&grid.length<=50,'地图宽高超出坐标范围');
  s.grid=grid;
  const allowed=new Set(grid.flat());
  s.tiles=l.mapData.tiles.map((t,i)=>{
    if(!t||!allowed.has(i))return null;
    const key=t.tileKey,params=asMap(t.blackboard);
    if(!safeTiles.has(key))miss('地形「'+(tileInfo?.[key]?.name||key)+'」');
    if(items(t.effects).length)miss('地块附加效果');
    let passableMask=passType(t.passableMask);
    if(passableMask==='WALK_ONLY')passableMask='ALL';
    if(key==='tile_hole'||key==='tile_fence'||key==='tile_fence_bound')passableMask='NONE';
    let ore=null;
    if(key==='tile_infection'){
      if([params.atk,params.attack_speed,params.duration,params.damage].every(Number.isFinite)&&Object.keys(params).length===4){
        ore=params;s.ore=true;
      }else miss('变体活性源石');
    }
    return {ore,tileKey:key,buildableType:buildType(t.buildableType),passableMask,playerSideMask:t.playerSideMask===0||t.playerSideMask==null?'ALL':t.playerSideMask,
      heal:key==='tile_healing'?params.HP_RECOVERY_PER_SEC_BY_MAX_HP_RATIO??0:0,
      defAdd:key==='tile_defup'?params.def??0:0,defScale:key==='tile_corrosion'?params.def??1:1,conceal:key==='tile_grass'};
  });
  if(items(l.mapData.effects).length||items(l.mapData.blockEdges).length)miss('地图通行限制');
  ensure(grid.every(row=>row.every(k=>s.tiles[k])),'地图索引不完整');
  const placed=[...items(l.predefines?.characterInsts),...items(l.predefines?.tokenInsts)];
  for(const obj of placed){
    const key=obj.inst?.characterKey;
    if(obj.hidden&&!s.challengeRules.hidden[obj.alias])continue;
    if(key!=='trap_002_emp')miss('预置干员或机关');
    if(obj.position)s.devices.push({id:key,...obj.position});
  }
  for(const t of [...items(l.tilesDisallowToLocate),...s.challengeRules.forbidden]){
    if(tileAt(s,t.row,t.col))s.devices.push({id:'blocked',...t});
    else miss('禁用地块越界');
  }
  if(items(l.predefines?.characterCards).length)miss('固定编队');
  if(s.mode==='hard'&&s.environment==='TOUGH'&&l.hardPredefines&&Object.values(l.hardPredefines).some(x=>x?.length))miss('特殊难度预置');
  if(Object.values(l.hardPredefines??{}).some(x=>x?.length)&&s.difficulty!=='NORMAL')miss('特殊难度预置');
  if(Object.keys(l.branches??{}).length)miss('事件分支或增援');
}
function simulateBook(s,raw,src,miss){
  const used=schedule(s,raw,miss),all=new Map(items(raw.enemyDbRefs).map(o=>[o.id,o]));
  for(const id of used){
    const ref=all.get(id);ensure(ref,'关卡缺少敌人数据 '+id);
    const resolved=resolveEnemy(ref,src.values);
    // Null inheritance fields in level deltas should not erase talents.
    const levels=src.values.get(id)?.Value??[],origin=ref.useDb?levels.find(x=>x.level===0)?.enemyData:null;
    const tier=ref.useDb?levels.find(x=>x.level===ref.level)?.enemyData:null;
    for(const k of ['talentBlackboard','skills']){
      const parts=[origin?.[k],tier?.[k],ref.overwrittenData?.[k]].filter(a=>Array.isArray(a)&&a.length);
      const keys=new Map();for(const part of parts)for(const row of part)if(row)keys.set(row.key??row.prefabKey,{...keys.get(row.key??row.prefabKey),...row});
      resolved.data[k]=[...keys.values()];
    }
    s.combatants[id]=applyFoe(s,id,resolved,miss);
  }
}
export function compileLevel(s0,raw,src){
  const reasons=new Set(),miss=message=>reasons.add(message);
  const s={id:s0.id,code:s0.code||s0.id,name:s0.name,source:s0.level,mode:s0.mode,topic:s0.topic,difficulty:s0.difficulty,environment:s0.environment,
    options:{...raw.options},devices:[],routes:{},combatants:{},dynamic:true};
  s.challengeRules=readRules(s,raw,miss);
  mapData(s,raw,miss,src.tileInfo);
  simulateBook(s,raw,src,miss);
  for(const id of items(raw.excludeCharIdList))s.challengeRules.excludeIds.push(id);
  const {initialCost,maxCost,costIncreaseTime,characterLimit,moveMultiplier}=s.options;
  ensure(characterLimit>=1&&maxCost>=initialCost&&initialCost>=0&&Number.isFinite(initialCost)&&costIncreaseTime>0&&moveMultiplier>0,'本关部署费用或人数由玩法接管');
  if(costIncreaseTime>=300)miss('非常规回费');
  if(s.options.maxPlayTime>0)miss('限时关卡');
  if(s.options.isTrainingLevel||s.options.isHardTrainingLevel)miss('教学限制');
  if(s.mode==='memory')miss('悖论模拟指定编队');
  s.challengeRules.groups=[...s.challengeRules.groups];
  for(const route of Object.values(s.routes)){
    if(route.motionMode!=='WALK')continue;
    const onHole=[route.startPosition,...route.checkpoints.filter(t=>t.type==='MOVE').map(t=>t.position),route.endPosition]
      .some(a=>tileAt(s,a.row,a.col)?.tileKey==='tile_hole');
    if(onHole){
      route.hover=true;
      if(!Object.values(s.combatants).some(a=>a.tag===1171))miss('地穴路径判定');
    }
  }
  const test=prepareStage({stages:[s],ranges:{}},s.code);
  for(const e of test.events){
    if(e.enemy.moveSpeed===0||e.path[0].static)miss('不移动的目标');
    if(e.enemy.flying!==(s.routes[e.route].motionMode==='FLY'))miss('特殊空地切换');
  }
  s.gaps=[...reasons];s.targets=test.total;
  return s;
}
export function compileStage(db,row){
  ensure(row?.hash&&row.level,'这条记录没有可读取的独立地图');
  return compileLevel(row,reader(db,row.rev).level(row.level),sceneBook(db,row.rev));
}
export function dynamicRuntime(db,row,req,entry=compileStage(db,row)){
  const rev=row.rev,cache=sceneBook(db,rev);
  // Never retain a reader tied to an SQLite handle from an earlier call.
  if(!cache.pool){
    const rd=reader(db,rev),chars=rd.table('character_table'),skills=rd.table('skill_table'),range=rd.table('range_table');
    cache.pool=Object.entries(chars).filter(([id,t])=>id.startsWith('char_')&&!t.isNotObtainable&&(Object.hasOwn(profiles,t.name)||Object.hasOwn(extraProfiles,t.name)))
      .map(([id,o])=>hero(id,o,skills));
    cache.ranges=Object.fromEntries(Object.entries(range).map(([k,v])=>[k,v.grids]));
  }
  const operators=structuredClone(cache.pool),ranges=cache.ranges;
  const snap={stages:[entry],ranges,operators,enemies:[],meta:{commit:rev,model:DYNAMIC,manifest:revStats(db,rev).digest}};
  if(req.training)applyPersonalStats(db,rev,snap,req.training,req.fieldKits);
  return snap;
}
