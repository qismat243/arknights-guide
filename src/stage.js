// Origin at bottom left in the source. Printed columns run A..Z, rows start at the top.
export const arrows={E:'→',N:'↑',S:'↓',W:'←'};
export const directions={E:'向右',N:'向上',S:'向下',W:'向左'};
export const label=(s,p)=>String.fromCharCode(65+p.col)+(s.grid.length-p.row);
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
  const flight=(s.id==='act56side_01'||s.id==='act47side_01')&&r?.motionMode==='FLY';
  ensure(r?.motionMode==='WALK'||flight,'当前关卡出现未适配行进方式');
  ensure(![r.spawnOffset,r.spawnRandomRange].some(x=>x&&(x.x||x.y) && !(x===r.spawnRandomRange&&Math.abs(x.x)<=0.3&&Math.abs(x.y)<=0.3)),'尚未处理出生偏移');
  const path=[{...r.startPosition}], waits={};
  function append(end){
    if(!flight){path.push(...walk(s,path.at(-1),end).slice(1));return;}
    const a=path.at(-1);
    ensure((end.row===a.row||end.col===a.col)&&tileAt(s,end.row,end.col),'仅支持横向或纵向的直线飞行段');
    const dx=Math.sign(end.col-a.col),dy=Math.sign(end.row-a.row);
    for(let i=1;i<=Math.abs(end.col-a.col)+Math.abs(end.row-a.row);i++)path.push({row:a.row+dy*i,col:a.col+dx*i});
  }
  for (const cp of r.checkpoints){
    if(cp.type==='MOVE'){
      ensure(!cp.randomizeReachOffset&&!cp.reachDistance&&Math.abs(cp.reachOffset?.x??0)<=.5&&Math.abs(cp.reachOffset?.y??0)<=.5,'尚未处理随机或超出地块的路线偏移');
      append(cp.position);
      if(cp.reachOffset?.x||cp.reachOffset?.y){
        const point=path.at(-1);
        point.dx=cp.reachOffset.x;point.dy=cp.reachOffset.y;
      }
    }else if(cp.type==='WAIT_FOR_SECONDS'){
      waits[path.length-1]=(waits[path.length-1]??0)+cp.time;
    }else throw Error('尚未处理路线命令 '+cp.type);
  }
  append(r.endPosition);
  ensure(path.length>1,'空路线');
  const nodes=path.map(p=>({...p,id:cellId(s,p.row,p.col)}));
  if(nodes.some(p=>p.dx||p.dy)){
    let remaining=0;
    for(let i=nodes.length-1;i>=0;i--){
      const v=nodes[i],w=nodes[i+1];
      v.x=v.col+(v.dx??0);v.y=v.row+(v.dy??0);
      if(w){
        v.distance=Math.hypot(w.x-v.x,w.y-v.y);
        ensure(v.distance>1e-4,'路线段长度为零');
        remaining+=v.distance;
      }
      v.remaining=remaining;
    }
  }
  return {path:nodes,waits};
}

// Fragment times are relative to the previous fragment's end, never to stage start.
// Optionally include approximate scheduling frame overhead and preview entries.
export function timeline(s,framed=true){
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
      ensure(!a.blockFragment && !a.hiddenGroup && !a.randomSpawnGroupKey &&
        (!a.randomType||a.randomType==='ALWAYS') && (!a.refreshType||a.refreshType==='ALWAYS'),'随机或分支出怪尚未建模');
      const at=frames(f.preDelay+a.preDelay);
      if(a.actionType==='SPAWN'){
        ensure(a.count>0&&Number.isInteger(a.count)&&a.interval>=0&&Number.isFinite(a.interval)&&Number.isInteger(a.routeIndex)&&s.routes[a.routeIndex],'出怪数量、间隔或路线无效');
        if(a.autoPreviewRoute)queue.push({at:at-90},{at:at-81});
        if(a.autoDisplayEnemyInfo)queue.push({at});
        for(let j=0;j<a.count;j++)queue.push({at:at+frames(a.interval*j),id:a.key,route:a.routeIndex});
      }else if(a.actionType==='PREVIEW_CURSOR')queue.push({at},{at:at+9});
      else if(['STORY','DISPLAY_ENEMY_INFO'].includes(a.actionType))queue.push({at});
      else throw Error('尚未处理波次动作 '+a.actionType);
    }
    let cursor=start,prev=0;
    for (const entry of queue.sort((a,b)=>a.at-b.at)){
      cursor+=Math.max(0,entry.at-prev);
      if(entry.id)events.push({time:cursor/30,id:entry.id,route:entry.route,fragment});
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
const knownEnemies=new Set(['enemy_1007_slime_2','enemy_1027_mob','enemy_1028_mocock','enemy_1002_nsabr',
  'enemy_1007_slime','enemy_1006_shield','enemy_1027_mob_2','enemy_1003_ncbow','enemy_1033_handax',
  'enemy_1029_shdsbr_2','enemy_1035_haxe','enemy_1140_merhd','enemy_1046_agent','enemy_1086_ltsodr','enemy_1052_noramr',
  'enemy_1029_shdsbr','enemy_1030_wteeth','enemy_1000_gopro','enemy_1000_gopro_2',
  'enemy_1014_rogue','enemy_1018_aoemag','enemy_1011_wizard','enemy_1013_airdrp','enemy_1003_ncbow_2',
  'enemy_1000_gopro_3','enemy_1010_demon','enemy_1011_wizard_2','enemy_1039_breakr','enemy_1037_lunsbr',
  'enemy_1038_lunmag','enemy_1033_handax_2','enemy_1028_mocock_2','enemy_1093_ccsbr','enemy_1055_ganman',
  'enemy_1051_norwiz','enemy_1077_sotihd','enemy_1078_sotisc','enemy_1079_sotisp','enemy_1077_sotihd_2',
  'enemy_1078_sotisc_2','enemy_1079_sotisp_2']);
const artsEnemies=new Set(['enemy_1086_ltsodr','enemy_1018_aoemag','enemy_1011_wizard','enemy_1011_wizard_2','enemy_1038_lunmag','enemy_1051_norwiz']);
export function prepareStage(db,code) {
  const s=db.stages.find(s=>s.code===code);
  ensure(s,'未下载关卡 '+code);
  ensure(s.difficulty==='NORMAL','仅支持普通难度');
  ensure(adaptedStages[s.id]===s.code,'仅导入了 '+code+' 的数据，尚未适配模拟规则');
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
    const flying=!!(paper||soda||bomb||sky&&r.id==='enemy_1005_yokai_2');
    ensure(r.useDb&&!r.overwrittenData&&(knownEnemies.has(r.id)||flying||post),'敌人或属性覆盖未适配 '+r.id);
    const e=db.enemies.find(t=>t.id===r.id)?.levels.find(t=>t.level===r.level);
    ensure(e&&e.motion===(flying?'FLY':'WALK')&&(paper?e.skills.join()==='Deathrattle':!e.skills.length) && e.lifePointReduce===1 && e.attributes.maxHp>0 &&
      e.attributes.moveSpeed>0 && e.attributes.attackSpeed>0 && e.attributes.baseAttackTime>0 &&
      [e.attributes.atk,e.attributes.def,e.attributes.magicResistance].every(Number.isFinite),'敌人数据缺失或未适配 '+r.id);
    ensure((['MELEE','RANGED'].includes(e.applyWay)||paper&&e.applyWay==='NONE')&&
      (e.applyWay!=='RANGED'||e.rangeRadius>0),'无法解释敌人攻击范围 '+r.id);
    refs.set(r.id,{id:r.id,name:e.name,...e.attributes,lifePointReduce:e.lifePointReduce,radius:e.applyWay==='RANGED'?e.rangeRadius:0,
      flying,soda,bomb,doze:paper?5:0,refund:post?1:0,arts:artsEnemies.has(r.id),
      cross:r.id==='enemy_1018_aoemag',blockArmor:r.id==='enemy_1093_ccsbr'?130:0});
  }
  const events=timeline(s),raw=timeline(s,false);
  const paths={},counts={}, routeUse={};
  for(const [i,a] of events.entries()){
    const e=refs.get(a.id); ensure(e,'出怪模板缺失 '+a.id);
    paths[a.route]??=buildRoute(s,s.routes[a.route]);
    ensure((s.routes[a.route].motionMode==='FLY')===e.flying,'敌人与行进方式不匹配');
    counts[e.name]=(counts[e.name]??0)+1;
    routeUse[a.route]=(routeUse[a.route]??0)+1;
    Object.assign(a,{enemy:e,rawTime:raw[i].time,path:paths[a.route].path,waits:paths[a.route].waits});
  }
  return {s,events,paths,counts,routeUse,total:events.length,ranges:db.ranges};
}
