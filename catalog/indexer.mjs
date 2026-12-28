import {contentId,ensure,levelFile,parse} from './source.mjs';
import {modeNames,jobNames,modeOf,reader,row,rows,run} from './db.mjs';
const entries=x=>Object.entries(x??{}), values=x=>Object.values(x??{}),list=x=>Array.isArray(x)?x.filter(Boolean):[];
export const clean=x=>String(x??'').replace(/<(?:[@$][^>]*|\/|[a-zA-Z]+=[^>]*)>/g,'').replace(/\\n/g,'\n').trim();
// Older archived maps encode the same tile fields as integer enums.
export const buildType=t=>typeof t==='number'?['NONE','MELEE','RANGED','ALL'][t]??'UNKNOWN':t;
export const passType=t=>typeof t==='number'?['NONE','WALK_ONLY','FLY_ONLY','ALL'][t]??'UNKNOWN':t;
const any=x=>x&&typeof x==='object'&&Object.keys(x).length>0;
const short=x=>clean(x).replace(/\s+/g,' ').slice(0,200);
const unique=xs=>[...new Set(xs.filter(Boolean))];
const keyFor=x=>typeof x==='string'?x.toLowerCase().replace(/^levels\//,'').replace(/\.json$/,''):null;
const pathFor=id=>'levels/'+id+'.json';
const trimFields=(x,ks)=>Object.fromEntries(ks.map(k=>[k,x[k]]).filter(([,v])=>v!==undefined&&v!==null&&v!==''));
export function summarize(l){
  const rows=list(l.mapData?.map),tiles=l.mapData?.tiles??[];
  const shape=rows.length&&rows[0].length?{rows:rows.length,cols:rows[0].length}:null;
  const cells=rows.flatMap(r=>r.map(i=>tiles[i]));
  const types=unique(cells.map(x=>x?.tileKey));
  const ground=cells.filter(t=>['MELEE','ALL'].includes(buildType(t?.buildableType))).length;
  const high=cells.filter(t=>['RANGED','ALL'].includes(buildType(t?.buildableType))).length;
  const waves=list(l.waves),acts=waves.flatMap(w=>list(w.fragments).flatMap(f=>list(f.actions)));
  const spawns=acts.filter(a=>a.actionType==='SPAWN'||a.actionType===0);
  const countSpawns=actions=>actions.reduce((a,b)=>a+(Number.isInteger(b.count)?b.count:0),0);
  const offsets=used=>used.some(r=>r&&list(r.checkpoints).some(p=>p.reachOffset?.x||p.reachOffset?.y||p.reachDistance||p.randomizeReachOffset));
  const refs=list(l.enemyDbRefs),keys=unique(spawns.map(a=>a.key));
  const missing=keys.filter(k=>!refs.some(r=>r.id===k));
  const special=types.filter(k=>!['tile_road','tile_floor','tile_forbidden','tile_wall','tile_start','tile_flystart','tile_end'].includes(k));
  const used=unique(spawns.map(a=>String(a.routeIndex))).map(k=>l.routes?.[k]);
  const missingRoutes=spawns.filter(a=>!l.routes?.[a.routeIndex]).length;
  const flags={
    no_grid:!shape, no_spawn:!spawns.length, numeric_enums:acts.some(x=>typeof x.actionType==='number'),
    no_route:!!missingRoutes, nonstandard_grid:cells.some(x=>!x)||!!(rows.length&&rows.some(r=>r.length!==rows[0].length)),
    flying:used.some(r=>r?.motionMode==='FLY'||r?.motionMode===1),
    random:spawns.some(a=>a.randomSpawnGroupKey||a.hiddenGroup||(a.randomType&&a.randomType!=='ALWAYS')),
    multiwave:waves.length>1, conditional:acts.some(a=>a.blockFragment||a.dontBlockWave||a.managedByScheduler===false),
    branches:any(l.branches), enemy_overrides:refs.some(r=>!!r.overwrittenData||!r.useDb),
    missing_ref:missing.length>0,predefined:['tokenInsts','characterInsts','tokenCards','characterCards'].some(k=>any(l.predefines?.[k])),
    terrain:special.length>0||any(l.mapData?.effects)||any(l.tilesDisallowToLocate)||any(l.mapData?.blockEdges),
    runes:list(l.runes).some(r=>r.difficultyMask!=='FOUR_STAR')||any(l.globalBuffs),
    extra_actions:acts.some(a=>!['SPAWN','PREVIEW_CURSOR','DISPLAY_ENEMY_INFO','STORY',0,1].includes(a.actionType)),
    position_offsets:offsets(used)||used.some(r=>r&&(r.spawnOffset?.x||r.spawnOffset?.y||r.spawnRandomRange?.x||r.spawnRandomRange?.y)),
    extra_motion:used.some(r=>list(r?.checkpoints).some(x=>!['MOVE','WAIT_FOR_SECONDS',0,1].includes(x.type)))
  };
  return {shape,ground,high,terrains:special,routeCount:used.filter(Boolean).length,waveCount:waves.length,
    nominalSpawns:countSpawns(spawns),nonTargets:countSpawns(spawns.filter(a=>a.isUnharmfulAndAlwaysCountAsKilled)),
    nominalTargets:countSpawns(spawns.filter(a=>!a.isUnharmfulAndAlwaysCountAsKilled)),
    enemies:keys,missing,flags:entries(flags).filter(([,x])=>x).map(([k])=>k),
    ...trimFields(l.options??{},['initialCost','maxCost','characterLimit','maxLifePoint','costIncreaseTime','moveMultiplier'])};
}

// Index all kinds even when the simulation cannot handle them. File keys and
// stage IDs deliberately remain distinct: multiple environments often share a map.
export function indexRelease(db,rev,manifest){
  const rd=reader(db,rev),table=rd.table;
  const hashes=new Map(manifest.files.map(f=>[f.path,f.sha]));
  const entities=db.prepare('INSERT INTO entities VALUES(?,?,?,?,?,?,?,?,?,?)');
  const count={},errors=[],stageInsert=db.prepare('INSERT INTO stages VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const inc=k=>count[k]=(count[k]??0)+1;
  const entity=(kind,id,name,category,owner,rarity,tags,brief,body)=>{
    ensure(typeof id==='string'&&id,'实体 ID 为空 '+kind);
    entities.run(rev,kind,id,String(name??id),String(category??''),String(owner??''),rarity??null,
      unique(tags).join(' '),JSON.stringify(brief),contentId(body));
    inc(kind);
  };
  const act=table('activity_table'),zone=table('zone_table').zones,st=table('stage_table').stages;
  const tiles=table('stage_table').tileInfo??{};
  for(const [id,t] of entries(tiles))entity('tile',id,t.name,t.isFunctional?'functional':'other',null,null,[],{description:clean(t.description)},t);
  const heroes=table('character_table'),patch=table('char_patch_table').patchChars;
  const skills=table('skill_table'),ranges=table('range_table'),modules=table('uniequip_table'),combatMod=table('battle_equip_table');
  const enemies=rd.get('levels/enemydata/enemy_database.json').enemies;
  const hand=table('enemy_handbook_table').enemyData;
  const mapList=manifest.files.filter(f=>levelFile(f.path));
  ensure(mapList.length>0&&enemies.length>0&&Object.keys(heroes).length>0,'输入表意外为空');
  const allKeys=new Set(enemies.map(e=>e.Key));
  const validLevels=new Map(enemies.map(e=>[e.Key,new Set(e.Value.map(v=>v.level))]));
  const byHash=db.prepare('SELECT summary FROM maps WHERE hash=?');
  const newMap=db.prepare('INSERT INTO maps VALUES(?,?)');
  for(const f of mapList){
    let summary=byHash.get(f.sha)?.summary;
    if(!summary){
      const data=rd.level(f.path.slice(7,-5));
      for(const ref of list(data.enemyDbRefs))if(ref.useDb&&(!allKeys.has(ref.id)||!validLevels.get(ref.id).has(ref.level)))errors.push(f.path+' 失效敌人引用 '+ref.id);
      summary=JSON.stringify(summarize(data));newMap.run(f.sha,summary);
      rd.cache.delete(f.path);
    }
    const s=JSON.parse(summary);
    inc('levelFiles');if(s.shape)inc('withGrid');
    if(s.flags.includes('missing_ref'))inc('mapsWithUnresolvedSpawns');
    if(s.flags.includes('numeric_enums'))inc('mapsWithNumericEnums');
  }
  // Validate inherited maps against the new enemy database when that table changes.
  const parent=row(db,'SELECT hash FROM files WHERE rev<>? AND path=? ORDER BY rev LIMIT 1',rev,'levels/enemydata/enemy_database.json');
  if(parent&&parent.hash!==hashes.get('levels/enemydata/enemy_database.json')){
    for(const f of mapList){
      const d=rd.level(f.path.slice(7,-5));rd.cache.delete(f.path);
      for(const ref of list(d.enemyDbRefs))if(ref.useDb&&!validLevels.get(ref.id)?.has(ref.level))errors.push('敌人等级不存在 '+ref.id+' '+f.path);
    }
  }
  for(const [id,o] of entries({...heroes,...patch})){
    if(!id.startsWith('char_'))continue;
    const group=patch[id]?'form':o.isNotObtainable?'special':'obtainable';
    const job=jobNames[o.profession]??o.profession,branch=modules.subProfDict[o.subProfessionId]?.subProfessionName??o.subProfessionId;
    const refs=list(o.skills).map(x=>x.skillId);
    for(const key of refs)if(!skills[key])errors.push('技能缺失 '+id+' '+key);
    for(const phase of list(o.phases))if(phase.rangeId&&!ranges[phase.rangeId])errors.push('范围缺失 '+id+' '+phase.rangeId);
    const types=refs.map(k=>skills[k]?.levels?.[0]?.skillType);
    const mods=(modules.charEquip?.[id]??[]).filter(k=>!!combatMod[k]);
    entity('operator',id,o.name,group,o.profession,Number(o.rarity.replace('TIER_','')),
      [o.appellation,job,branch,o.subProfessionId,o.position,...types,...list(o.tagList)],
      {job,branch,position:o.position,skills:refs,types,modules:mods},
      [o,refs.map(k=>skills[k]),mods.map(k=>combatMod[k]),o.phases.map(p=>ranges[p.rangeId])]);inc(group);
  }
  for(const [id,o] of entries(skills)){
    const first=o.levels?.[0]??{};
    entity('skill',id,first.name,first.skillType,null,null,[first.spData?.spType],{levels:o.levels?.length??0},o);
  }
  for(const [id,o] of entries(modules.equipDict))if(combatMod[id]){
    entity('module',id,o.uniEquipName,o.typeName1,o.charId,null,[o.typeName2,heroes[o.charId]?.name],
      {ownerName:heroes[o.charId]?.name,levels:combatMod[id].phases?.length??0},[o,combatMod[id]]);
  }
  for(const e of enemies){
    const b=e.Value.find(x=>x.level===0)?.enemyData;
    ensure(b,'缺少敌人基础模板 '+e.Key);
    const meta=hand[e.Key],name=b.name.m_value;
    entity('enemy',e.Key,name,b.motion.m_value,b.applyWay.m_value,null,[meta?.name,meta?.enemyIndex,b.levelType.m_value],
      {levels:e.Value.map(x=>x.level),index:meta?.enemyIndex,levelType:b.levelType.m_value,skillKeys:list(b.skills).map(x=>x.prefabKey)},e);
  }
  for(const [id,o] of entries(act.basicInfo)){
    entity('event',id,o.name,o.displayType,o.type,null,[],{start:o.startTime,end:o.endTime,rewardEnd:o.rewardEndTime,hasStage:o.hasStage},o);
  }
  const ids=new Set(),linked=new Set();
  function add(id,o,source,opts={}){
    if(ids.has(id)){if(opts.optional)return;throw Error('关卡 ID 重复 '+id);}
    const level=keyFor(opts.level??o.levelId),hash=level?hashes.get(pathFor(level)):null;
    const zoneId=o.zoneId??'',zoneLabel=zone[zoneId];
    const group=opts.group??act.zoneToActivity?.[zoneId]??(level?.startsWith('activities/')?level.split('/')[1]:zoneId);
    const topic=opts.topic??act.basicInfo[group]?.name??[zoneLabel?.zoneNameFirst,zoneLabel?.zoneNameSecond].filter(Boolean).join(' · ');
    const mode=opts.mode??(level?modeOf(level):({MAIN:'main',ACTIVITY:'activity',SUB:'main',CAMPAIGN:'campaign',CLIMB_TOWER:'legion'}[o.stageType]??'other'));
    const kind=opts.kind??(o.isStoryOnly?'story':!level?'metadata':hash?'battle':'unresolved');
    const difficulty=String(o.difficulty??opts.difficulty??'NORMAL'),env=String(o.diffGroup??opts.environment??'NONE');
    const details={...trimFields(o,['bossMark','isBoss','isElite','apCost','maxSlot','canPractice','dangerLevel','charId',
      'linkedStageId','stageType','actionCost','maxDay','maxPlayTime','towerId','layerNum','zoneId','levelReplaceIds','mainStageId','hardStagedId']),
      description:clean(o.description??o.desc??o.stageDesc?.join?.(' ')),...opts.details};
    const code=String(o.code??opts.code??''),name=String(o.name??opts.name??'');
    const fp=contentId([id,code,name,difficulty,env,level,hash,details,group,topic]);
    stageInsert.run(rev,id,mode,topic,String(group),zoneId,code,name,difficulty,env,level??null,hash??null,kind,source,JSON.stringify(details),fp);
    inc('stageRecords');if(hash){inc('linkedRecords');linked.add(level);}
    if(kind==='unresolved')inc('unresolvedRecords');
    if(kind==='story')inc('storyRecords');
    ids.add(id);
  }
  const tower=table('climb_tower_table');
  for(const [id,o] of entries(st))add(id,o,'stage_table',o.stageType==='CLIMB_TOWER'?{mode:'legion',topic:tower.towers[o.zoneId]?.name}:{});
  count.stageTable=Object.keys(st).length;
  for(const [id,o] of entries(tower.levels))add(id,o,'climb_tower_table',{mode:'legion',topic:tower.towers[o.towerId]?.name,group:o.towerId,optional:true});
  for(const [charId,o] of entries(table('handbook_info_table').handbookStageData)){
    add(o.stageId,o,'handbook_info_table',{mode:'memory',group:charId,topic:heroes[charId]?.name??charId});
  }
  const rogues=table('roguelike_topic_table'),legacy=table('roguelike_table');
  for(const [id,o] of entries({...rogues.details,rogue_0:{stages:legacy.stages,...legacy.itemTable}})){
    const topic=rogues.topics[id]?.name??act.basicInfo.act12d6?.name??id;
    for(const [key,x] of entries(o.stages)){
      const spec={mode:'rogue',group:id,topic},source=id==='rogue_0'?'roguelike_table':'roguelike_topic_table';
      add(key,x,source,spec);
      for(const [j,level] of list(x.levelReplaceIds).entries()){
        add(key+'@'+keyFor(level),x,source,{...spec,level,kind:'replacement',details:{base:key,replaceIndex:j+1}});
      }
    }
    for(const [rid,x] of entries(o.items)){
      if(!['RELIC','BAND','ACTIVE_TOOL','FEATURE'].includes(x.type))continue;
      entity('rogueItem',id+':'+rid,x.name,x.type,id,null,[topic,rid],{topic,key:rid,description:short(x.description)},[x,o.relics?.[rid]]);
    }
  }
  for(const [id,g] of entries(table('sandbox_table').sandboxActTables)){
    for(const [key,o] of entries(g.stageDatas))add(key,o,'sandbox_table',{mode:'sandbox',group:id,topic:act.basicInfo[id]?.name??id});
  }
  const perm=table('sandbox_perm_table');
  for(const pairs of values(perm.detail))for(const [id,g] of entries(pairs)){
    const spec={mode:'sandbox',topic:perm.basicInfo[id]?.topicName??id,group:id};
    for(const [key,o] of entries(g.stageData)){
      const sub=list(g.storyStageData?.[key]?.subStageIdList),pool=g.exploreStageData?.[key]?.subStagePoolId;
      add(key,o,'sandbox_perm_table',{...spec,details:{sub,pool}});
    }
    for(const [key,o] of entries(g.subStageData)){
      const names=entries(g.storyStageData).filter(([,v])=>v.subStageIdList?.includes(key)).map(([p])=>p);
      add(key,o,'sandbox_perm_table',{...spec,name:names.length?g.stageData[names[0]]?.name:key,kind:'submap',details:{parents:names}});
    }
  }
  const seasons=table('crisis_v2_table').recalRuneData?.seasons??{};
  for(const [id,t] of entries(seasons))for(const [key,o] of entries(t.stages))add(key,o,'crisis_v2_table',{mode:'crisis',group:id,topic:t.seasonCode??id,code:key,details:{runeCount:Object.keys(o.runes??{}).length}});
  for(const [id,o] of entries(act.actFunData?.stages))add(id,o,'activity_table',{mode:'activity',optional:true});
  for(const [id,o] of entries(act.activity?.TYPE_ACT42D0?.act42d0?.stageInfoData))add(id,o,'activity_table',{mode:'activity',optional:true});
  count.mapsWithNamedRefs=linked.size;
  for(const f of mapList){
    const key=f.path.slice(7,-5);
    if(linked.has(key))continue;
    const group=key.split('/')[1],mode=modeOf(key);
    add('map:'+key,{levelId:key},'levels',{mode,group,topic:act.basicInfo[group]?.name??modeNames[mode],name:key.split('/').at(-1),kind:'map'});inc('mapOnly');
  }
  ensure(!errors.length,'数据关联检查失败 '+errors.slice(0,4).join('；'));
  ensure(linked.size===mapList.length,'关卡地图登记不完整');
  return count;
}
