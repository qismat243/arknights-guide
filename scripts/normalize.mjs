// Normalise a single, immutable CN snapshot. Never combine releases.
import assert from 'node:assert/strict';
const fields = (o, keys) => Object.fromEntries(keys.split(' ').filter(k => k in o).map(k => [k,o[k]]));
const varMap = xs => Object.fromEntries((xs ?? []).map(x => [x.key,x.value]));
const phaseNo = cond => Number((cond?.phase ?? 'PHASE_0').split('_').at(-1));
const valid = n=> Number.isFinite(n) && n>=0;

export function hero(id, entry, table) {
  const phases = entry.phases.map((p,phase) => ({
    phase, maxLevel:p.maxLevel, rangeId:p.rangeId,
    attributes:p.attributesKeyFrames.map(({level,data})=>({level,...fields(data,
      'maxHp atk def magicResistance cost respawnTime blockCnt attackSpeed baseAttackTime tauntLevel')}))
  }));
  const skills = entry.skills.map(s=>{
    const key = s.skillId, levels=table[key]?.levels;
    assert(levels?.length,'技能表缺少 '+key);
    return {id:key, name:levels[0].name, type:levels[0].skillType, phase:phaseNo(s.unlockCond),
      levels:levels.slice(0,7).map(l=>({
        sp:l.spData.spCost, initial:l.spData.initSp, recovery:l.spData.spType,
        charges:l.spData.maxChargeTime, duration:l.duration, range:l.rangeId, params:varMap(l.blackboard)
      }))};
  });
  const talents = (entry.talents ?? []).map(t=> (t?.candidates??[]).filter(q=>q&&!q.requiredPotentialRank).map(q=>({
    name:q.name,phase:phaseNo(q.unlockCondition),level:q.unlockCondition.level,params:varMap(q.blackboard)
  })));
  return {id,name:entry.name,rarity:Number(entry.rarity.replace('TIER_','')),position:entry.position,
    profession:entry.profession,subProfession:entry.subProfessionId,phases,skills,talents};
}

// m_defined=false means "inherit", including on level-specific zero-valued fields.
export function enemyRecord(row) {
  const all = [...row.Value].sort((a,b)=>a.level-b.level);
  const base = all.find(e=>e.level===0)?.enemyData;
  assert(base,'缺少敌人基础等级 '+row.Key);
  const get = (a,b)=>a?.m_defined ? a.m_value : b?.m_defined ? b.m_value : undefined;
  return {id:row.Key,levels:all.map(({level,enemyData:e})=>{
    const attrs={};
    for (const k of ['maxHp','atk','def','magicResistance','moveSpeed','baseAttackTime','attackSpeed','tauntLevel','blockVolume']) {
      attrs[k]=get(e.attributes?.[k],base.attributes?.[k]);
    }
    const obj={level,attributes:attrs,skills:(e.skills??base.skills??[]).map(s=>s.prefabKey)};
    for (const k of ['name','motion','applyWay','rangeRadius','lifePointReduce','levelType']) obj[k]=get(e[k],base[k]);
    return obj;
  })};
}

export function normalLevel(stages,code) {
  const found=Object.entries(stages).filter(([id,s])=>s.code===code && s.difficulty==='NORMAL' && !!s.levelId && !id.includes('#'));
  assert.equal(found.length,1,'普通关卡编号不存在或有歧义 '+code);
  const [id,s]=found[0];
  const file='levels/'+s.levelId.toLowerCase().replace(/\.json$/,'')+'.json';
  assert(/^levels\/[a-z0-9_\-/]+\.json$/.test(file),'关卡路径异常 '+file);
  return {id,s,file};
}

export function levelRecord({id,s},d,zone) {
  const grid=d.mapData.map;
  const tiles=d.mapData.tiles.map(t=>fields(t,'tileKey heightType buildableType passableMask playerSideMask'));
  const options=fields(d.options,'characterLimit initialCost maxCost costIncreaseTime maxLifePoint moveMultiplier');
  const routes=d.routes.map((r,routeIndex)=>r&&({
    routeIndex,...fields(r,'motionMode startPosition endPosition allowDiagonalMove spawnOffset spawnRandomRange'),
    checkpoints:(r.checkpoints??[]).map(p=>fields(p,'type position time reachOffset reachDistance randomizeReachOffset'))
  }));
  const waves=d.waves.map(w=>({
    ...fields(w,'preDelay postDelay maxTimeWaitingForNextWave'),
    fragments:w.fragments.map(f=>({preDelay:f.preDelay,actions:f.actions.map(a=>fields(a,
      'actionType key count preDelay interval routeIndex blockFragment autoPreviewRoute autoDisplayEnemyInfo randomType refreshType hiddenGroup randomSpawnGroupKey dontBlockWave managedByScheduler'))}))
  }));
  const enemyRefs=d.enemyDbRefs.map(r=>fields(r,'useDb id level overwrittenData'));
  const devices=(d.predefines?.tokenInsts??[]).map(t=>({id:t.inst.characterKey,...t.position}));
  const normalRunes=(d.runes??[]).filter(r=>r.difficultyMask!=='FOUR_STAR');
  const extra=Object.entries({runes:normalRunes.length,branches:d.branches && Object.keys(d.branches).length,
    globalBuffs:d.globalBuffs?.length,preplaced:d.predefines?.characterInsts?.length,
    fixedCards:d.predefines?.characterCards?.length||d.predefines?.tokenCards?.length,
    restricted:d.tilesDisallowToLocate?.length,blockedEdges:d.mapData.blockEdges?.length,excluded:d.excludeCharIdList?.length,
    terrainEffects:d.mapData.effects?.length,customTile:d.mapData.tiles.some(t=>t.effects?.length||t.blackboard?.length)
  }).filter(([,v])=>v).map(([k])=>k);
  const mechanics={};
  if(id!=='act47side_01'&&id!=='main_02-10'){
    const uncounted=d.waves.flatMap(w=>w.fragments.flatMap(f=>f.actions)).some(a=>a.actionType==='SPAWN'&&a.isUnharmfulAndAlwaysCountAsKilled);
    assert(!uncounted,'发现未建模的不计数对象 '+id);
  }
  if(id==='act56side_01'){
    const env=normalRunes[0]?.blackboard??[];
    const r=env.find(b=>b.key==='key')?.valueStr;
    const platforms=d.mapData.tiles.filter(x=>['tile_act56side_dream_wall','tile_act56side_dream_road'].includes(x.tileKey));
    assert(r==='env_056_act56side_dreamkeeper_manager_iter2'&&normalRunes.length===1&&
      platforms.length===2&&d.mapData.tiles.filter(t=>t.blackboard?.length).length===2&&
      platforms.every(x=>varMap(x.blackboard).interval===4&&varMap(x.blackboard).dreamer_periodic_sp===1&&varMap(x.blackboard).sp_recovery_per_sec===0.5)&&
      varMap(env).sp_depletion_per_sec===-.5&&varMap(env).disable_sp_burst===1,'DS-1 梦境参数已变化');
    mechanics.dream={rate:0.5,period:4,bonus:1};
  }
  if(id==='act47side_01'){
    const balloons=[],spawns=d.waves.flatMap(w=>w.fragments.flatMap(f=>f.actions)).filter(a=>a.actionType==='SPAWN');
    assert(normalRunes.length===1&&normalRunes[0].key==='env_system_new'&&
      normalRunes[0].blackboard?.find(x=>x.key==='key')?.valueStr==='env_038_act47side','UR-1 环境已变');
    assert(d.waves.length===1&&d.waves[0].fragments.length===1&&d.waves[0].preDelay===0&&d.waves[0].fragments[0].preDelay===0);
    for(const a of spawns){
      const friend=a.key==='enemy_10153_nsblon';
      assert(friend===!!a.isUnharmfulAndAlwaysCountAsKilled,'UR-1 不计数对象已变');
      if(!friend)continue;
      const r=d.routes[a.routeIndex];
      assert(a.count===1&&a.preDelay===0&&r.motionMode==='FLY'&&r.checkpoints[0]?.type==='WAIT_FOR_SECONDS'&&r.checkpoints[0].time>=600);
      const p=r.startPosition;
      assert(d.mapData.tiles[grid[grid.length-1-p.row][p.col]].tileKey==='tile_balloon_fbd');
      balloons.push({...p});
    }
    assert(balloons.length===8&&new Set(balloons.map(p=>p.col)).size===8&&balloons.every(p=>p.row===1&&p.col>=1&&p.col<=8),'UR-1 气球位置已变');
    const air=new Set();
    for(const [i,r] of grid.entries())for(const [col,index] of r.entries())if(['tile_balloon','tile_balloon_fbd'].includes(tiles[index].tileKey))air.add((grid.length-i-1)+','+col);
    const todo=[balloons[0]];
    while(todo.length){
      const {row,col}=todo.pop();
      if(!air.delete(row+','+col))continue;
      todo.push({row:row+1,col},{row:row-1,col},{row,col:col+1},{row,col:col-1});
    }
    assert(!air.size&&options.characterLimit<=balloons.length,'UR-1 出现分离区块或可超载，需另建浮力模型');
    mechanics.sky={balloons,capacity:balloons.length};
    for(const w of waves)for(const f of w.fragments)f.actions=f.actions.filter(a=>a.key!=='enemy_10153_nsblon');
  }
  return {id,code:s.code,name:s.name,levelId:s.levelId,zoneId:s.zoneId,zoneName:zone.zoneNameSecond,difficulty:s.difficulty,...mechanics,
    apCost:s.apCost,options,grid,tiles,routes,waves,enemyRefs,devices,extra};
}

export function validateSnapshot({operators,stages,enemies,ranges}) {
  assert(operators?.length && stages?.length && enemies?.length,'快照为空');
  const book=new Map(enemies.map(e=>[e.id,e.levels]));
  assert.equal(book.size,enemies.length);
  for (const [rows,key] of [[operators,'name'],[operators,'id'],[stages,'code']]) assert.equal(rows.length,new Set(rows.map(r=>r[key])).size,'发现重复 '+key);
  for(const o of operators){
    assert(o.rarity>=1&&o.rarity<=6&&o.phases.length,o.name);
    for(const p of o.phases){
      assert(ranges[p.rangeId]?.length,'缺少范围 '+p.rangeId+' '+o.name);
      assert(p.attributes.length>=1&&p.attributes.every(a=>a.maxHp>0&&valid(a.cost)&&valid(a.atk)&&valid(a.def)&&a.baseAttackTime>0&&a.attackSpeed>0&&valid(a.blockCnt)),o.name+' 面板异常');
    }
  }
  for(const s of stages){
    assert(s.grid.length&&s.grid.every(row=>row.length===s.grid[0].length&&row.every(k=>s.tiles[k])),'地图索引异常 '+s.code);
    assert(s.options.moveMultiplier>0 && s.options.characterLimit>0 && valid(s.options.initialCost) &&
      s.options.costIncreaseTime>0 && s.options.maxLifePoint>0 && s.options.maxCost>=s.options.initialCost,'关卡参数异常');
    assert(s.waves.length>0); let total=0;
    for(const w of s.waves) for(const f of w.fragments) for(const a of f.actions){
      if(a.actionType!=='SPAWN') continue;
      assert(Number.isInteger(a.count)&&a.count>0&&valid(a.preDelay)&&valid(a.interval),'出怪参数异常');
      assert(s.routes[a.routeIndex]?.startPosition,s.code+' 缺少路线 '+a.routeIndex);
      const r=s.enemyRefs.find(r=>r.id===a.key);
      assert(r,s.code+' 缺少敌人引用 '+a.key);
      const e=book.get(r.id)?.find(t=>t.level===r.level);
      assert(e?.attributes.maxHp>0 && e.attributes.moveSpeed>0 && e.lifePointReduce>0,s.code+' 缺少敌人模板或属性 '+a.key);
      total+=a.count;
    }
    assert(total>0);
  }
  return true;
}

export function buildSnapshot({src,levels,pool,codes}){
  const characters=Object.entries(src.characters).filter(([id,o])=>id.startsWith('char_')&&!o.isNotObtainable);
  const operators=pool.map(name=>{
    const found=characters.filter(([,o])=>o.name===name);
    assert.equal(found.length,1,'无法唯一识别干员 '+name);
    return hero(...found[0],src.skills);
  });
  const stages=codes.map(code=>{
    const level=normalLevel(src.stages.stages,code);
    return levelRecord(level,levels[code],src.zones.zones[level.s.zoneId]);
  });
  const ids=new Set(stages.flatMap(s=>s.enemyRefs.map(r=>r.id)));
  const enemies=src.enemies.enemies.filter(e=>ids.has(e.Key)).map(enemyRecord);
  const ranges=Object.fromEntries(Object.entries(src.ranges).map(([id,x])=>[id,x.grids]));
  const snap={operators,stages,enemies,ranges};
  validateSnapshot(snap);
  return snap;
}
