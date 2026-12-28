// Restricted numerical model for a full-run class challenge. Only H6-2,
// high tiles, no blocking, no taking damage, no summons, no external buffs.
import {readFileSync} from 'node:fs';
import {reader,version,revStats} from '../catalog/db.mjs';
import {ensure,contentId} from '../catalog/source.mjs';
import {oneStage,stageEnemies} from '../catalog/query.mjs';
import {timeline} from '../src/stage.js';

export const FROST='hard_06-02',FROST_MODEL='H6-2/ranged-1';
const specs=[
  ['J','char_235_jesica',1,'002'],['C','char_190_clour',2,'002'],
  ['T','char_4062_totter',2,'002'],['t','char_4062_totter',1,'002'],
  ['B','char_129_bluep',2,'002'],['b','char_129_bluep',1,'002'],['P','char_204_platnm',2,'002'],
  ['A','char_218_cuttle',1,'002'],['G','char_456_ash',1,'002'],
  ['F','char_430_fartth',2,'002'],['R','char_197_poca',2,'003'],
  ['E','char_103_angel',3,'003'],['e','char_103_angel',2,'003'],
  ['H','char_4055_bgsnow',3,'002']
];
const bb=xs=>Object.fromEntries((xs??[]).map(x=>[x.key,x.value]));
const active=t=>t?.candidates?.filter(z=>!z.requiredPotentialRank).at(-1);
const coords=p=>[p.col,7-p.row];
const cellOf=([x,y])=>String.fromCharCode(x+65)+(y+1);
function openPool(rd){
  const chars=rd.table('character_table'),skills=rd.table('skill_table'),ranges=rd.table('range_table');
  const eq=rd.table('uniequip_table').equipDict,mods=rd.table('battle_equip_table'),pool={};
  for(const [code,id,number,tag] of specs){
    const c=chars[id],p=c.phases.at(-1),st=p.attributesKeyFrames.at(-1).data,tr=c.favorKeyFrames.at(-1).data;
    const sid=c.skills[number-1].skillId,s=skills[sid].levels.at(-1);
    const mod='uniequip_'+tag+'_'+id.split('_').at(-1),m=mods[mod].phases.at(-1),gear=eq[mod];
    const talents=c.talents.map(t=>bb(active(t).blackboard));
    const parts=m.parts.map(x=>bb(active(x.addOrOverrideTalentDataBundle)?.blackboard??active(x.overrideTraitDataBundle)?.blackboard));
    const stats=bb(m.attributeBlackboard),params=bb(s.blackboard);
    const speed=st.attackSpeed+(stats.attack_speed??0)+
      (['J','G','B','b'].includes(code)?parts[1].attack_speed:0)+
      (code==='J'?parts[2].attack_speed:code==='A'?parts[1].attack_speed:code.toUpperCase()==='E'?parts[0].attack_speed+parts[1].attack_speed:0);
    const boost=code==='G'?parts.at(-1).sp:0;
    const initial=s.spData.initSp+boost,cost=st.cost+(code==='G'?parts.at(-1).runtime_cost:0);
    const rate=code==='C'?1+parts.at(-1).sp_recovery_per_sec:1;
    const range=k=>ranges[k].grids.map(v=>[v.col,v.row]);
    ensure(c.profession==='SNIPER'&&c.position==='RANGED'&&gear.charId===id&&m.equipLevel===3&&cost>=0&&speed>0,'干员或模组变化 '+c.name);
    ensure(!Object.keys(params).some(k=>/prob|chance|random/.test(k)),'未知概率技能 '+s.name);
    pool[code]={id,name:c.name,code,job:c.profession,branch:c.subProfessionId,stars:+c.rarity.at(-1),elite:2,level:p.maxLevel,trust:true,potential:1,
      gear:gear.typeName2+'3',mod,skill:number,skillId:sid,skillName:s.name,sl:10,manual:s.skillType==='MANUAL',
      cost,atk:st.atk+tr.atk+(stats.atk??0),interval:st.baseAttackTime,speed,initial,sp:s.spData.spCost,
      duration:s.duration,delay:(s.spData.spCost-initial)/rate,cycle:s.duration+s.spData.spCost/rate,
      normal:range(p.rangeId),extended:range(s.rangeId??p.rangeId),talents,parts,params};
  }
  ensure(pool.R.parts[2].init_atk===.15&&pool.E.params['attack@times']===5&&pool.B.params['attack@times']===2&&
    pool.b.sp===2&&pool.b.params.atk_scale===2&&pool.J.sp===3&&pool.t.sp===3&&pool.P.sp===50&&pool.G.params['attack@times']===2,'专用技能已变化');
  return pool;
}

// With this map's unit-cost ground cells the reverse shortest-path field is
// equivalent to a FIFO search. Generate from each checkpoint in U,R,D,L order.
export function frostPath(grid,route,turn='normal'){
  const start=coords(route.startPosition),points=[{x:start[0],y:start[1],wait:0}];
  function step(goal){
    const pending=[goal],next=new Map([[goal.join(),null]]);
    const order=turn==='other'?[[0,1],[-1,0],[0,-1],[1,0]]:[[0,-1],[1,0],[0,1],[-1,0]];
    for(const [x,y] of pending)for(const [dx,dy] of order){
      const a=[x+dx,y+dy],key=a.join();
      if(!'.!SB-'.includes(grid[a[1]]?.[a[0]]??'#')||next.has(key))continue;
      next.set(key,[x,y]);pending.push(a);
    }
    let here=[points.at(-1).x,points.at(-1).y];
    ensure(next.has(here.join()),'路线不可达');
    while((here=next.get(here.join())))points.push({x:here[0],y:here[1],wait:0});
  }
  for(const a of route.checkpoints??[]){
    ensure(!a.randomizeReachOffset&&!a.reachDistance&&!a.reachOffset?.x&&!a.reachOffset?.y,'未知偏移');
    if(a.type==='WAIT_FOR_SECONDS')points.at(-1).wait+=a.time;
    else{ensure(a.type==='MOVE','未知移动类型');step(coords(a.position));}
  }
  step(coords(route.endPosition));return points;
}

export function extractFrost(db,ref){
  const rev=version(db,ref),rd=reader(db,rev),s=oneStage(db,{stage:FROST,ref:rev});
  const l=rd.level(s.level),objects=stageEnemies(db,{stage:FROST,ref:rev,limit:100}).items;
  ensure(s.code==='H6-2'&&l.waves.length===1&&l.options.costIncreaseTime===1&&l.options.moveMultiplier===.5&&
    !Object.keys(l.branches??{}).length&&!l.runes?.length&&!l.globalBuffs?.length&&!l.mapData.blockEdges?.length&&
    !Object.values(l.predefines??{}).some(a=>a?.length)&&!l.tilesDisallowToLocate?.length,'地图或分支已变化');
  const types={tile_forbidden:'#',tile_wall:'h',tile_road:'.',tile_floor:'-',tile_start:'S',tile_end:'B',tile_infection:'!'};
  const grid=l.mapData.map.map(row=>row.map(id=>{
    const tile=l.mapData.tiles[id],v=types[tile.tileKey];
    ensure(v&&(v!=='h'||tile.buildableType==='RANGED'&&tile.playerSideMask==='ALL')&&
      ('.!SB-'.includes(v)===(tile.passableMask==='ALL')),'地块已变化');
    return v;
  }).join(''));
  ensure(grid.length===8&&grid.every(r=>r.length===12)&&grid[4][5]==='!'&&grid.join('').split('!').length===2,'地形变化');
  const ore=bb(l.mapData.tiles.find(t=>t.tileKey==='tile_infection').blackboard);
  const foes={};
  for(const o of objects){
    const a=o.data,v=a.attributes,dot=bb(a.talentBlackboard)['periodic_damage.damage']??0;
    ensure(!o.hasOverrides&&o.usesDatabase&&a.motion==='WALK'&&!a.skills?.length&&v.massLevel<=2&&
      (a.applyWay==='MELEE'||o.id==='enemy_1063_rageth'&&a.rangeRadius===2.6)&&a.lifePointReduce===1,'敌方数据变化 '+o.id);
    foes[o.id]={name:a.name,hp:v.maxHp,armor:v.def,res:v.magicResistance,speed:v.moveSpeed*l.options.moveMultiplier,
      weight:v.massLevel,regen:v.hpRecoveryPerSec??0,dot,radius:a.rangeRadius??0};
  }
  const raw=timeline(l,false),routes={},events=timeline(l).map((e,i)=>{
    const r=l.routes[e.route];
    ensure(foes[e.id]&&raw[i].id===e.id&&r.motionMode==='WALK'&&![r.spawnOffset,r.spawnRandomRange].some(v=>v?.x||v?.y),'刷新方式变化');
    routes[e.route]??={main:frostPath(grid,r),other:frostPath(grid,r,'other')};
    return {...e,raw:raw[i].time,serial:i+1,origin:cellOf(coords(r.startPosition)),destination:cellOf(coords(r.endPosition))};
  });
  ensure(events.length===36&&events.filter(e=>foes[e.id].radius).length===4&&ore.damage===180,'H6-2 特殊规则变化');
  const scene={model:FROST_MODEL,stageId:s.id,code:s.code,name:s.name,level:s.level,rev,manifest:revStats(db,rev).digest,
    grid,ore,initial:l.options.initialCost,cap:l.options.characterLimit,events,routes,foes,pool:openPool(rd)};
  const clean=JSON.parse(JSON.stringify(scene));
  return {...clean,digest:contentId(clean)};
}
export function dataFrost(db,ref){
  const rev=version(db,ref);
  try{
    const cached=JSON.parse(readFileSync(new URL('snapshot.json',import.meta.url)));
    const {digest,...rest}=cached;
    if(rest.stageId===FROST&&rest.model===FROST_MODEL&&rest.rev===rev&&rest.manifest===revStats(db,rev).digest&&
        contentId(rest)===digest)return cached;
  }catch{}
  return extractFrost(db,rev);
}
