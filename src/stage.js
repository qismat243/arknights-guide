// Origin at bottom left in the source. Printed columns run A..Z, rows start at the top.
export const arrows={E:'→',N:'↑',S:'↓',W:'←'};
export const directions={E:'向右',N:'向上',S:'向下',W:'向左'};
export function columnName(x){
  let out='';for(let n=x+1;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;
}
export const label=(s,p)=>columnName(p.col)+(s.grid.length-p.row);
export const tileAt=(s,r,c)=>s.tiles[s.grid[s.grid.length-1-r]?.[c]];
export const cellId=(s,r,c)=>r*s.grid[0].length+c;
export function tileFits(s,op,r,c){
  if(!Number.isInteger(r)||!Number.isInteger(c))return false;
  const t=tileAt(s,r,c);
  return !!t && t.playerSideMask==='ALL' && (t.buildableType==='ALL'||t.buildableType===op.position) && !s.devices.some(p=>p.row===r&&p.col===c);
}
export function rangeCells(s,grid,r,c,dir){
  const out=new Set();
  for(const {row:y,col:x} of grid){
    const [dr,dc]=({E:[y,x],W:[-y,-x],N:[x,-y],S:[-x,y]})[dir];
    if(tileAt(s,r+dr,c+dc))out.add(cellId(s,r+dr,c+dc));
  }
  return out;
}
function ensure(ok,msg){ if(!ok)throw new Error(msg); }
const pos=(a,b)=>a.row===b.row&&a.col===b.col;
function requireFloor(s,p) {
  ensure(Number.isInteger(p?.row)&&Number.isInteger(p.col)&&tileAt(s,p.row,p.col)?.passableMask==='ALL',
    '路线指向不可通行格 '+JSON.stringify(p));
}
// Shortest four-neighbour walk between mandatory nodes. No straight-line fallback through walls.
export function walk(s,start,goal){
  requireFloor(s,start);requireFloor(s,goal);
  const queue=[{...start,prev:-1}],seen=new Set([cellId(s,start.row,start.col)]);
  for(let i=0;i<queue.length;i++){
    const here=queue[i];
    if(pos(here,goal)){
      const path=[];
      for(let j=i;j>=0;j=queue[j].prev)path.push({row:queue[j].row,col:queue[j].col});
      return path.reverse();
    }
    for(const [dr,dc] of [[0,1],[0,-1],[-1,0],[1,0]]){
      const row=here.row+dr,col=here.col+dc, id=cellId(s,row,col);
      if(seen.has(id) || tileAt(s,row,col)?.passableMask!=='ALL')continue;
      queue.push({row,col,prev:i});seen.add(id);
    }
  }
  throw Error('无可通行路径 '+label(s,start)+' 到 '+label(s,goal));
}
export function buildRoute(s,r){
  const flight=r?.motionMode==='FLY';
  ensure(r?.motionMode==='WALK'||flight,'当前关卡出现未适配行进方式');
  ensure(![r.spawnOffset,r.spawnRandomRange].some(x=>x&&(x.x||x.y) && !(x===r.spawnRandomRange&&Math.abs(x.x)<=0.3&&Math.abs(x.y)<=0.3)),'尚未处理出生偏移');
  const path=[{...r.startPosition}], waits={},deadlines={},waveWaits={},portals={};
  let underground=null;
  function append(end){
    if(!flight){
      let base=s;
      if(r.hover)base={...s,tiles:s.tiles.map(t=>t?.tileKey==='tile_hole'?{...t,passableMask:'ALL'}:t)};
      path.push(...walk(base,path.at(-1),end).slice(1));return;
    }
    const a=path.at(-1);
    ensure(tileAt(s,end.row,end.col),'飞行目标超出地图');
    if(end.row!==a.row&&end.col!==a.col){
      const count=Math.ceil(Math.hypot(end.col-a.col,end.row-a.row));
      for(let i=1;i<=count;i++){
        const x=a.col+(end.col-a.col)*i/count,y=a.row+(end.row-a.row)*i/count;
        path.push({row:Math.round(y),col:Math.round(x),dx:x-Math.round(x),dy:y-Math.round(y)});
      }
      return;
    }
    const dx=Math.sign(end.col-a.col),dy=Math.sign(end.row-a.row);
    for(let i=1;i<=Math.abs(end.col-a.col)+Math.abs(end.row-a.row);i++)path.push({row:a.row+dy*i,col:a.col+dx*i});
  }
  for (const cp of r.checkpoints){
    if(s.dynamic&&cp.type==='DISAPPEAR'){
      underground??={delay:0};
    }else if(underground){
      if(cp.type==='WAIT_FOR_SECONDS')underground.delay+=cp.time;
      else if(cp.type==='WAIT_CURRENT_FRAGMENT_TIME')underground.fragment=cp.time;
      else if(cp.type==='WAIT_CURRENT_WAVE_TIME')underground.wave=cp.time;
      else if(cp.type==='APPEAR_AT_POS'){
        ensure(tileAt(s,cp.position.row,cp.position.col),'传送终点超出地图');
        portals[path.length-1]=underground;path.push({...cp.position});underground=null;
      }else throw Error('未知的传送动作 '+cp.type);
    }else if(s.dynamic&&cp.type==='WAIT_CURRENT_WAVE_TIME'){
      const k=path.length-1;
      ensure(Number.isFinite(cp.time)&&cp.time>=0,'波次等待条件无效');
      waveWaits[k]=cp.time;
    }else if(cp.type==='MOVE'){
      ensure(!cp.randomizeReachOffset&&!cp.reachDistance&&Math.abs(cp.reachOffset?.x??0)<=.5&&Math.abs(cp.reachOffset?.y??0)<=.5,'尚未处理随机或超出地块的路线偏移');
      append(cp.position);
      if(cp.reachOffset?.x||cp.reachOffset?.y){
        const point=path.at(-1);
        point.dx=cp.reachOffset.x;point.dy=cp.reachOffset.y;
      }
    }else if(cp.type==='WAIT_FOR_SECONDS'){
      waits[path.length-1]=(waits[path.length-1]??0)+cp.time;
    }else if(cp.type==='WAIT_CURRENT_FRAGMENT_TIME'){
      const k=path.length-1;
      ensure(Number.isFinite(cp.time)&&cp.time>=0&&(s.dynamic||!waits[k]&&deadlines[k]==null),'未支持的等待组合');
      deadlines[k]=Math.max(deadlines[k]??0,cp.time);
    }else throw Error('尚未处理路线命令 '+cp.type);
  }
  ensure(!underground,'传送路径缺少出口');
  append(r.endPosition);
  if(s.dynamic&&path.length===1){path[0].static=true;path.push({...path[0]});}
  ensure(path.length>1,'空路线');
  const nodes=path.map(p=>({...p,id:cellId(s,p.row,p.col)}));
  if(nodes.some(p=>p.dx||p.dy)||Object.keys(portals).length){
    let remaining=0;
    for(let i=nodes.length-1;i>=0;i--){
      const v=nodes[i],w=nodes[i+1];
      v.x=v.col+(v.dx??0);v.y=v.row+(v.dy??0);
      if(w){
        v.distance=portals[i]?1:Math.hypot(w.x-v.x,w.y-v.y);
        ensure(v.distance>1e-4,'路线段长度为零');
        remaining+=v.distance;
      }
      v.remaining=remaining;
    }
  }
  return {path:nodes,waits,...(Object.keys(deadlines).length?{deadlines}:{}),...(Object.keys(waveWaits).length?{waveWaits}:{}),...(Object.keys(portals).length?{portals}:{})};
}

// Fragment times are relative to the previous fragment's end, never to stage start.
// Optionally include approximate scheduling frame overhead and preview entries.
export function timeline(s,framed=true,includeFragmentStart=false){
  ensure(s.waves.length===1,'多波关卡尚未校准');
  const w=s.waves[0], events=[];
  ensure(Number.isFinite(w.preDelay)&&w.preDelay>=0,'波次时间异常');
  let start=Math.round(w.preDelay*30);
  const frames=x=>Math.round(x*30);
  for (const [fragment,f] of w.fragments.entries()){
    const queue=[];
    ensure(Number.isFinite(f.preDelay)&&f.preDelay>=0,'无效片段延迟');
    for(const a of f.actions){
      ensure(Number.isFinite(a.preDelay)&&a.preDelay>=0&&a.managedByScheduler!==false,'无效延迟或未支持的调度方式');
      const intro=s.id==='main_00-06'&&fragment===0&&a.actionType==='STORY'&&f.actions.length===1&&a.preDelay===0;
      ensure((!a.blockFragment||intro) && !a.hiddenGroup && !a.randomSpawnGroupKey &&
        (!a.randomType||a.randomType==='ALWAYS') && (!a.refreshType||a.refreshType==='ALWAYS'),'随机或分支出怪尚未建模');
      const at=frames(f.preDelay+a.preDelay);
      if(a.actionType==='SPAWN'){
        ensure(a.count>0&&Number.isInteger(a.count)&&a.interval>=0&&Number.isFinite(a.interval)&&Number.isInteger(a.routeIndex)&&s.routes[a.routeIndex],'出怪数量、间隔或路线无效');
        if(a.autoPreviewRoute)queue.push({at:at-90},{at:at-81});
        if(a.autoDisplayEnemyInfo)queue.push({at});
        for(let j=0;j<a.count;j++)queue.push({at:at+frames(a.interval*j),id:a.key,route:a.routeIndex,...(s.dynamic?{dontBlock:!!a.dontBlockWave}:{})});
      }else if(a.actionType==='PREVIEW_CURSOR')queue.push({at},{at:at+9});
      else if(['STORY','DISPLAY_ENEMY_INFO'].includes(a.actionType))queue.push({at});
      else throw Error('尚未处理波次动作 '+a.actionType);
    }
    let cursor=start,prev=0;
    for (const entry of queue.sort((a,b)=>a.at-b.at)){
      cursor+=Math.max(0,entry.at-prev);
      if(entry.id)events.push({time:cursor/30,id:entry.id,route:entry.route,fragment,...(includeFragmentStart?{fragmentStart:start/30+f.preDelay}:{}),...(s.dynamic?{dontBlock:entry.dontBlock}:{})});
      if(framed)cursor++;
      prev=entry.at;
    }
    start=cursor+(framed?1:0);
  }
  ensure(events.length>0,'没有有效出怪事件');
  return events;
}

export const adaptedStages={
  'main_00-08':'0-8','main_00-09':'0-9','main_01-01':'1-1','main_01-07':'1-7','main_01-09':'1-9',
  'main_01-10':'1-10','main_02-01':'2-1','main_02-02':'2-2','sub_02-01':'S2-1',
  'main_02-04':'2-4','main_02-06':'2-6','main_04-02':'4-2','main_05-01':'5-1','main_05-02':'5-2',
  'main_07-03':'7-4','main_07-04':'7-5',
  'sub_02-05':'S2-5','sub_02-06':'S2-6','sub_02-07':'S2-7','sub_02-10':'S2-10','sub_02-11':'S2-11',
  'act12d0_01':'RI-1','act5d0_01':'CB-1',
  'wk_armor_1':'SK-1','wk_armor_2':'SK-2','wk_armor_3':'SK-3',
  'act11d0_01':'TW-1','act18d0_01':'WD-1','act56side_01':'DS-1','act47side_01':'UR-1'
};
// Rules shared by a validated set of maps. Keep the original level id and
// the FOUR_STAR id distinct even when both load the exact same map file.
export const addedStages={
  "main_00-01": "0-1",
  "main_00-03": "0-3",
  "main_00-05": "0-5",
  "main_00-06": "0-6",
  "main_00-07": "0-7",
  "main_00-10": "0-10",
  "main_01-03": "1-3",
  "main_01-04": "1-4",
  "main_04-01": "4-1",
  "main_04-05": "4-5",
  "sub_02-02": "S2-2",
  "sub_02-12": "S2-12",
  "main_06-01": "6-1",
  "main_05-03": "5-3",
  "sub_05-1-1": "S5-1",
  "sub_05-1-2": "S5-2",
  "wk_melee_3": "CE-3",
  "a003_02": "OF-2",
  "act11d0_02": "TW-2"
};
Object.assign(adaptedStages,addedStages);
const noChallenge=new Set(['main_00-01','main_00-06']);
export const challengeStages=Object.fromEntries(Object.entries(adaptedStages)
  .filter(([id])=>id.startsWith('main_')&&!noChallenge.has(id))
  .map(([id,code])=>[id+'#f#',code]));
export const stageModelKeys={...adaptedStages,...challengeStages};
export function applyDifficulty(s,runes){
  ensure(s.difficulty==='FOUR_STAR'&&challengeStages[s.id]===s.code,'当前未支持此难度');
  const buffs={enemy:{},players:[],excluded:[]},parsed=new Set();
  for(const rune of runes){
    ensure(rune.difficultyMask==='FOUR_STAR'&&!parsed.has(rune.key),'无法映射突袭规则');
    parsed.add(rune.key);
    const all=rune.professionMask===1023,place=rune.buildableMask;
    const bb=Object.fromEntries(rune.blackboard.map(x=>[x.key,x.value]));
    const single=(key,allowed)=>{
      const v=bb[key];ensure(Object.keys(bb).length===1&&allowed.includes(v),'突袭参数变化 '+rune.key);return v;
    };
    const attrs=(allowed)=>ensure(Object.keys(bb).length>0&&Object.entries(bb).every(([k,v])=>allowed.includes(k)&&Number.isFinite(v)&&v>0&&v<=4),'未支持的突袭属性');
    const common=()=>ensure(all&&place==='ALL','目标范围变化');
    switch(rune.key){
      case 'gbuff_lifepoint':case 'global_lifepoint':
        common();s.options.maxLifePoint=single('value',[1]);break;
      case 'gbuff_placable_char_num':case 'global_placable_char_num_add':
        common();s.options.characterLimit+=single('value',[-4,-2]);break;
      case 'cbuff_cost_recovery':
        common();s.options.costIncreaseTime*=single('scale',[2]);break;
      case 'ebuff_attribute':case 'enemy_attribute_mul':
        common();attrs(['max_hp','def','atk','attack_speed','move_speed','map_hp']);
        // A historical entry on 5-2 has a misspelled neutral multiplier.
        if(bb.map_hp!=null)ensure(bb.map_hp===1,'无法解释 map_hp');
        Object.assign(buffs.enemy,bb);break;
      case 'ebuff_attack_radius':common();buffs.enemy.radius=single('range_scale',[2]);break;
      case 'cbuff_excluded':
        ensure(['TANK','CASTER','SUPPORT'].includes(rune.professionMask)&&place==='ALL'&&!rune.blackboard.length,'未知禁用职业');
        buffs.excluded.push(rune.professionMask);break;
      case 'cbuff_attribute':case 'cbuff_char_cost':case 'char_cost_mul':{
        ensure((all||rune.professionMask==='CASTER')&&['ALL','MELEE','RANGED'].includes(place),'未知干员词条');
        if(rune.key==='cbuff_attribute')attrs(['max_hp','atk','def']);
        else single('scale',[2,3]);
        buffs.players.push({job:all?null:rune.professionMask,place,...bb});break;
      }
      default:throw Error('尚未适配的突袭规则 '+rune.key);
    }
  }
  ensure(s.options.maxLifePoint===1&&s.options.characterLimit>=1&&Object.keys(buffs.enemy).length,'突袭数据不足');
  s.challengeRules=buffs;
  return s;
}
const knownEnemies=new Set(['enemy_1007_slime_3','enemy_1014_rogue_2','enemy_1012_dcross','enemy_1031_mrogue','enemy_1034_laxe','enemy_1087_ltwolf','enemy_1015_litamr','enemy_1038_lunmag_2','enemy_1039_breakr_2','enemy_1043_zomsbr','enemy_1043_zomsbr_2','enemy_1044_zomstr','enemy_1061_zomshd','enemy_1008_ghost','enemy_1007_slime_2','enemy_1027_mob','enemy_1028_mocock','enemy_1002_nsabr',
  'enemy_1007_slime','enemy_1006_shield','enemy_1027_mob_2','enemy_1003_ncbow','enemy_1033_handax',
  'enemy_1029_shdsbr_2','enemy_1035_haxe','enemy_1140_merhd','enemy_1046_agent','enemy_1086_ltsodr','enemy_1052_noramr',
  'enemy_1029_shdsbr','enemy_1030_wteeth','enemy_1000_gopro','enemy_1000_gopro_2',
  'enemy_1014_rogue','enemy_1018_aoemag','enemy_1011_wizard','enemy_1013_airdrp','enemy_1003_ncbow_2',
  'enemy_1000_gopro_3','enemy_1010_demon','enemy_1011_wizard_2','enemy_1039_breakr','enemy_1037_lunsbr',
  'enemy_1038_lunmag','enemy_1033_handax_2','enemy_1028_mocock_2','enemy_1093_ccsbr','enemy_1055_ganman',
  'enemy_1051_norwiz','enemy_1077_sotihd','enemy_1078_sotisc','enemy_1079_sotisp','enemy_1077_sotihd_2',
  'enemy_1078_sotisc_2','enemy_1079_sotisp_2']);
const artsEnemies=new Set(['enemy_1038_lunmag_2','enemy_1031_mrogue','enemy_1086_ltsodr','enemy_1018_aoemag','enemy_1011_wizard','enemy_1011_wizard_2','enemy_1038_lunmag','enemy_1051_norwiz']);
// Shared mechanics for maps read directly from the database. Keep the
// wave-relative clock independent of nominal times used by the layout heuristic.
function dynamicStage(db,s){
  const events=[],counts={},routeUse={},paths={},waves=[];
  let cursor=0,plain=0;
  for(const [wave,w]of s.waves.entries()){
    const one={...s,waves:[w]};
    const seq=timeline(one,true,true),raw=timeline(one,false,true);
    const from=events.length;
    for(const [i,e]of seq.entries()){
      const enemy=s.combatants[e.id];ensure(enemy,'找不到出怪模板 '+e.id);
      const r=s.routes[e.route];
      ensure(r,'路线缺失 '+e.route);
      const {path,waits,deadlines,waveWaits,portals}=paths[e.route]??=buildRoute(s,r);
      const a={...e,time:e.time+cursor,rawTime:raw[i].time+plain,wave,offset:e.time,rawOffset:raw[i].time,
        rawFragment:raw[i].fragmentStart,enemy,path,waits,deadlines,waveWaits,portals};
      events.push(a);counts[enemy.name]=(counts[enemy.name]??0)+1;
      routeUse[e.route]=(routeUse[e.route]??0)+1;
    }
    cursor+=seq.at(-1).time+w.postDelay;
    plain+=raw.at(-1).time+w.postDelay;
    waves.push({from,to:events.length,wait:w.wait,postDelay:w.postDelay});
  }
  ensure(events.length>0&&events.length<=1200,'出怪数量超出当前战斗范围');
  return {s,events,waves,counts,routeUse,paths,total:events.length,ranges:db.ranges};
}

export function prepareStage(db,code) {
  const s=db.stages.find(s=>s.code===code);
  ensure(s,'未下载关卡 '+code);
  if(s.dynamic)return dynamicStage(db,s);
  const scenario=challengeStages[s.id]===s.code;
  ensure(scenario?s.difficulty==='FOUR_STAR'&&s.challengeRules:s.difficulty==='NORMAL','关卡难度或附加条件不符');
  const baseId=scenario?s.id.slice(0,-3):s.id;
  const attr=s.challengeRules?.enemy??{};
  ensure(stageModelKeys[s.id]===s.code,'仅导入了 '+code+' 的数据，尚未适配模拟规则');
  const dream=s.id==='act56side_01'&&!!s.dream;
  const sky=s.id==='act47side_01'&&s.sky?.capacity===8;
  ensure((s.id!=='act47side_01'||sky)&&(s.id!=='act56side_01'||dream),'活动机制参数缺失');
  ensure(s.extra.every(k=>dream&&['customTile','runes'].includes(k)||sky&&k==='runes') && s.devices.every(p=>p.id==='trap_002_emp'),'存在未建模的地形、预置单位或关卡效果');
  ensure(s.options.costIncreaseTime>0&&s.options.moveMultiplier>0,'无法解释关卡倍率');
  const refs=new Map();
  for (const r of s.enemyRefs){
    if(dream&&r.id==='enemy_10252_dctmcn')continue; // unused communication device
    if(sky&&r.id==='enemy_10153_nsblon')continue; // friendly balloon, does not count
    const soda=sky&&r.id==='enemy_10146_nscola',bomb=sky&&r.id==='enemy_10147_nsbomb';
    const paper=dream&&r.id==='enemy_10243_dctppr',post=dream&&r.id==='enemy_10244_dctdog';
    const flying=!!(paper||soda||bomb||['enemy_1005_yokai','enemy_1005_yokai_2'].includes(r.id));
    const ghost=r.id==='enemy_1008_ghost';
    ensure(r.useDb&&!r.overwrittenData&&(knownEnemies.has(r.id)||flying||post),'敌人或属性覆盖未适配 '+r.id);
    const e=db.enemies.find(t=>t.id===r.id)?.levels.find(t=>t.level===r.level);
    ensure(e&&e.motion===(flying?'FLY':'WALK')&&(paper?e.skills.join()==='Deathrattle':!e.skills.length) && e.lifePointReduce===1 && e.attributes.maxHp>0 &&
      e.attributes.moveSpeed>0 && e.attributes.attackSpeed>0 && e.attributes.baseAttackTime>0 &&
      [e.attributes.atk,e.attributes.def,e.attributes.magicResistance].every(Number.isFinite),'敌人数据缺失或未适配 '+r.id);
    ensure((['MELEE','RANGED'].includes(e.applyWay)||(paper||ghost||r.id==='enemy_1005_yokai')&&e.applyWay==='NONE')&&
      (e.applyWay!=='RANGED'||e.rangeRadius>0),'无法解释敌人攻击范围 '+r.id);
    const a={...e.attributes};
    for(const [key,field]of [['atk','atk'],['def','def'],['max_hp','maxHp'],['move_speed','moveSpeed'],['attack_speed','attackSpeed']]){
      if(attr[key]!=null)a[field]*=attr[key];
    }
    if(r.patchedDef!=null){
      ensure(['main_00-01','main_00-03'].includes(baseId)&&r.id==='enemy_1002_nsabr'&&r.patchedDef===30,'关卡士兵覆盖变更');
      a.def=r.patchedDef*(attr.def??1);
    }
    refs.set(r.id,{id:r.id,name:e.name,...a,lifePointReduce:e.lifePointReduce,radius:e.applyWay==='RANGED'?e.rangeRadius*(attr.radius??1):0,
      ghost,regen:r.regen??0,twoTargets:r.id==='enemy_1038_lunmag_2',
      flying,soda,bomb,doze:paper?5:0,refund:post?1:0,arts:artsEnemies.has(r.id),
      cross:r.id==='enemy_1018_aoemag',blockArmor:r.id==='enemy_1093_ccsbr'?130:0});
  }
  const events=timeline(s,true,true),raw=timeline(s,false,true);
  const paths={},counts={}, routeUse={};
  for(const [i,a] of events.entries()){
    const e=refs.get(a.id); ensure(e,'出怪模板缺失 '+a.id);
    paths[a.route]??=buildRoute(s,s.routes[a.route]);
    ensure((s.routes[a.route].motionMode==='FLY')===e.flying,'敌人与行进方式不匹配');
    counts[e.name]=(counts[e.name]??0)+1;
    routeUse[a.route]=(routeUse[a.route]??0)+1;
    const path=paths[a.route];
    if(!e.flying&&baseId==='sub_02-12')ensure(path.path.every(p=>tileAt(s,p.row,p.col)?.tileKey!=='tile_hole'),'地面路线经过地穴');
    if(!e.flying&&baseId==='main_00-10')ensure(path.path.slice(1,-1).every(p=>tileAt(s,p.row,p.col)?.tileKey!=='tile_empty'),'外圈不可穿行');
    Object.assign(a,{enemy:e,rawTime:raw[i].time,rawFragment:raw[i].fragmentStart,path:path.path,waits:path.waits,deadlines:path.deadlines});
  }
  return {s,events,paths,counts,routeUse,total:events.length,ranges:db.ranges};
}
