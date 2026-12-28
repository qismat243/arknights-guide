// Numbers and routes for hard_08-04, always from one validated CN revision.
import {readFileSync} from 'node:fs';
import {oneStage,stageEnemies,previewMap} from '../catalog/query.mjs';
import {ensure,contentId} from '../catalog/source.mjs';
import {reader,revStats,version} from '../catalog/db.mjs';
export const H8='hard_08-04', H8_MODEL='H8-4/1.2';
export const specs={
  T:['char_4247_oxi',3,null],L:['char_4133_logos',3,'002'],H:['char_1044_hsgma2',3,'002'],
  E:['char_1016_agoat2',1,'003'],U:['char_4145_ulpia',2,'003'],G:['char_474_glady',1,'002'],
  X:['char_1028_texas2',2,'002']
};
const bb=ls=>Object.fromEntries((ls??[]).map(x=>[x.key,x.valueStr??x.value]));
function snapshotUnit(ch,sk,mods,equip,ranges,code,choice){
  const [id,base,prefix]=specs[code],number=choice??base,o=ch[id],phase=o.phases[2],s=o.skills[number-1];
  const gearId=prefix?'uniequip_'+prefix+'_'+id.split('_').at(-1):null;
  const gear=gearId&&mods[gearId],description=gearId&&equip.equipDict[gearId];
  const last=t=>t?.candidates?.filter(x=>x&&!x.requiredPotentialRank).at(-1);
  ensure(!gearId||(description?.charId===id&&gear?.phases?.length===3),'模组变更 '+o.name);
  const talent=o.talents.map(t=>bb(last(t)?.blackboard));
  const pick=p=>Object.fromEntries(['atk','def','maxHp','magicResistance','cost','blockCnt','baseAttackTime','attackSpeed','respawnTime'].map(k=>[k,p[k]??0]));
  const stats=phase.attributesKeyFrames.map(p=>({level:p.level,...pick(p.data)}));
  const skills=sk[s.skillId].levels.map(a=>({name:a.name,cost:a.spData.spCost,initial:a.spData.initSp,kind:a.skillType,
    duration:a.duration,recovery:a.spData.spType,range:a.rangeId,params:bb(a.blackboard)}));
  const baseRange=phase.rangeId;const codeRange=skills.at(-1).range??baseRange;
  const mod=gear?.phases.at(-1);
  const parts=mod?.parts.map(p=>bb(last(p.addOrOverrideTalentDataBundle)?.blackboard??last(p.overrideTraitDataBundle)?.blackboard))??[];
  ensure(skills.length===10&&ranges[baseRange]&&ranges[codeRange]&&(code==='X'?skills.at(-1).kind==='PASSIVE':
    skills.at(-1).recovery==='INCREASE_WITH_TIME'),'技能或射程变动 '+o.name);
  return {id,name:o.name,code,job:o.profession,position:o.position,stars:+o.rarity.at(-1),number,limit:phase.maxLevel,
    trust:pick(o.favorKeyFrames.at(-1).data),stats,talent,skillId:s.skillId,skills,baseRange,codeRange,gearId,
    gear:gearId?description.typeName2+'3':'none',gearName:description?.uniEquipName??'',bonus:bb(mod?.attributeBlackboard),parts};
}
const convert=p=>({x:p.col,y:7-p.row});
function readRoute(r){
  const points=[{...convert(r.startPosition),wait:0}];
  ensure(!r.spawnOffset.x&&!r.spawnOffset.y&&!r.spawnRandomRange.x&&!r.spawnRandomRange.y,'出现出生偏移');
  for(const p of r.checkpoints??[]){
    ensure(!p.randomizeReachOffset&&!p.reachOffset?.x&&!p.reachOffset?.y&&!p.reachDistance,'出现路线偏移');
    if(p.type==='WAIT_FOR_SECONDS')points.at(-1).wait+=p.time;
    else if(p.type==='MOVE')points.push({...convert(p.position),wait:0});
    else throw Error('未知路径节点 '+p.type);
  }
  points.push({...convert(r.endPosition),wait:0});
  let left=0;
  for(let i=points.length-2;i>=0;i--){
    const a=points[i],b=points[i+1];
    ensure(a.x===b.x||a.y===b.y,'出现非常规转角');
    a.length=Math.abs(b.x-a.x)+Math.abs(b.y-a.y);a.left=left+=a.length;
  }
  return points;
}
function unfold(w){
  const spawns=[];
  let raw=w.preDelay,framed=Math.round(raw*30);
  for(const f of w.fragments){
    const queue=[];
    for(const a of f.actions){
      ensure(!a.blockFragment&&!a.hiddenGroup&&!a.dontBlockWave&&!a.randomSpawnGroupKey&&a.randomType==='ALWAYS'&&a.refreshType==='ALWAYS'&&a.managedByScheduler!==false,'分支出怪变更');
      const start=Math.round((f.preDelay+a.preDelay)*30);
      if(a.actionType==='SPAWN'){
        if(a.autoPreviewRoute)queue.push({at:start-90},{at:start-81});
        if(a.autoDisplayEnemyInfo)queue.push({at:start});
        for(let j=0;j<a.count;j++)queue.push({at:start+Math.round(30*j*a.interval),key:a.key,route:a.routeIndex,civil:!!a.isUnharmfulAndAlwaysCountAsKilled});
      }else{
        ensure(['PLAY_OPERA','DISPLAY_ENEMY_INFO'].includes(a.actionType),'未适配波次动作');
        queue.push({at:start});
      }
    }
    queue.sort((a,b)=>a.at-b.at);
    for(const [index,a] of queue.entries()){
      if(a.key)spawns.push({key:a.key,route:a.route,civil:a.civil,time:(framed+a.at+index)/30,raw:raw+a.at/30});
    }
    framed+=queue.at(-1).at+queue.length+1;
    raw+=queue.at(-1).at/30;
  }
  return {spawns,finish:framed/30,rawFinish:raw};
}
export function extractH8(db,ref){
  const rev=version(db,ref),stage=oneStage(db,{stage:H8,ref:rev}),rd=reader(db,rev);
  ensure(stage.code==='H8-4'&&stage.difficulty==='NORMAL'&&stage.mode==='hard','关卡 ID 或环境变更');
  const l=rd.level(stage.level),map=previewMap(l),waves=l.waves.map(unfold);
  const names={enemy_1515_bsnake:'boss',enemy_3001_upeopl:'civil',enemy_1107_uoffcr_2:'guard',
    enemy_1108_uterer_2:'hound',enemy_1112_emppnt_2:'drone',enemy_1110_uamord_2:'caster'};
  const enemies={};
  for(const e of stageEnemies(db,{stage:H8,ref:rev,limit:50}).items){
    const t=e.data,kind=names[e.id];
    ensure(kind&&(!e.hasOverrides||kind==='boss')&&(!t.skills?.length||kind==='boss'),'敌人配置变化 '+e.id);
    enemies[e.id]={...t.attributes,id:e.id,kind,name:t.name,radius:t.rangeRadius??0,level:e.level,fly:t.motion==='FLY',
      skills:Object.fromEntries((t.skills??[]).map(s=>[s.prefabKey,{initial:s.initCooldown,cooldown:s.cooldown,...bb(s.blackboard)}]))};
  }
  ensure(l.waves.length===3&&waves.map(w=>w.spawns.length).join()==='43,4,4'&&l.waves.every(w=>w.postDelay===0&&w.maxTimeWaitingForNextWave===-1)&&
    map.symbols.length===8&&map.symbols[0].length===15&&l.options.moveMultiplier===.5,'H8-4 关卡规则变化');
  const routes={};
  let serial=0;
  for(const w of waves)for(const a of w.spawns){
    a.id=++serial;a.kind=enemies[a.key].kind;
    ensure(a.civil===(a.kind==='civil'),'计数类型变更');routes[a.route]??=readRoute(l.routes[a.route]);
  }
  const ch=rd.table('character_table'),sk=rd.table('skill_table'),mods=rd.table('battle_equip_table'),equip=rd.table('uniequip_table'),r=rd.table('range_table');
  const pool=Object.fromEntries(Object.keys(specs).map(k=>[k,snapshotUnit(ch,sk,mods,equip,r,k)]));
  const alt=snapshotUnit(ch,sk,mods,equip,r,'E',3);
  ensure(alt.skills.at(-1).params.talent_scale===5&&alt.skills.at(-1).duration===50&&alt.skills.at(-1).kind==='MANUAL','火山回响变更');
  pool.E.extra={number:3,skills:alt.skills,skillId:alt.skillId,codeRange:alt.codeRange};
  const ranges=Object.fromEntries([...new Set(Object.values(pool).flatMap(o=>[o.baseRange,o.codeRange]))].map(k=>[k,r[k].grids]));
  const obj=Object.fromEntries(l.predefines.tokenInsts.map(p=>[p.alias,convert(p.position)]));
  const flames=l.branches.bsnake_flame.phases.map(p=>p.actions.map(a=>obj[a.key]));
  const stone=ch.trap_021_flame.phases[0].attributesKeyFrames[0].data;
  const fire=sk.sktok_flame.levels[1],fireSpec={hp:stone.maxHp,def:stone.def,res:stone.magicResistance,charge:fire.spData.spCost,damage:bb(fire.blackboard).damage};
  const rules=rd.get('buff_table.json'),q=rd.get('battle/ep_breakbuff_table.json');
  const burn=rules.ep_break_fire_enemy,dark=rules.ep_break_dark_enemy;
  const element={heat:bb(burn.blackboard).ep_fire_damage,duration:q.FIRE.enemyElementBreakDuration,
    resist:burn.attributes.attributeModifiers.find(o=>o.attributeType==='MAGIC_RESISTANCE').value,necro:bb(dark.blackboard)};
  ensure(element.heat===7000&&element.duration===10&&element.necro.damage===800,'敌方损伤爆发规则变化');
  const boss=enemies.enemy_1515_bsnake;
  ensure(boss.maxHp===60000&&boss.atk===1000&&boss.skills.ScreenAttack.trig_cnt===10&&flames.length===7&&
    pool.T.skills.at(-1).params.normal_half_width===2&&pool.L.skills.at(-1).params.projectile_move_scale===.05&&
    Object.keys(l.branches).length===1&&!l.globalBuffs?.length&&!l.runes?.length,'关卡或技能参数变化');
  const st=revStats(db,rev);
  const data={model:H8_MODEL,rev,manifest:st.digest,date:st.data_version,stageId:H8,code:stage.code,name:stage.name,level:stage.level,
    grid:map.symbols,options:l.options,waves,routes,enemies,pool,ranges,flames,fireSpec,element};
  const normalized=JSON.parse(JSON.stringify(data));return {...normalized,digest:contentId(normalized)};
}
export function dataH8(db,rev){
  try{
    const d=JSON.parse(readFileSync(new URL('snapshot.json',import.meta.url),'utf8'));
    const {digest,...body}=d;
    if(rev===d.rev&&d.model===H8_MODEL&&d.stageId===H8&&contentId(body)===digest&&revStats(db,rev).digest===d.manifest)return d;
  }catch{}
  return extractH8(db,rev);
}
