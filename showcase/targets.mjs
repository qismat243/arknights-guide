import {rows,version,revStats,reader} from '../catalog/db.mjs';
import {cap,previewMap,oneStage} from '../catalog/query.mjs';
import {ensure} from '../catalog/source.mjs';
import {topicPolicy} from './entry.mjs';

// A stage is keyed by its id, version AND environment. Ranking a map from
// public data does not certify that a simulator is available for it.
const cache=new Map();
export function targetIndex(db,ref){
  const rev=version(db,ref),fingerprint=revStats(db,rev).digest;
  const k=rev+':'+fingerprint;
  if(cache.has(k))return cache.get(k);
  const bosses=new Map(rows(db,"SELECT id,name FROM entities WHERE rev=? AND kind='enemy' AND json_extract(brief,'$.levelType')='BOSS'",rev).map(x=>[x.id,x.name]));
  const src=rows(db,`SELECT s.id,s.mode,s.topic,s.group_id,s.code,s.name,s.level,s.hash,s.difficulty,s.kind,s.environment,m.summary
    FROM stages s JOIN maps m ON m.hash=s.hash WHERE s.rev=? AND s.kind='battle'`,rev);
  const index=new Map();
  for(const s of src){
    const m=JSON.parse(s.summary),names=[...new Set(m.enemies.map(x=>bosses.get(x)).filter(Boolean))];
    const boss=names.length>0;
    const hard=s.mode==='hard'||s.mode==='crisis'||s.environment==='TOUGH'||s.difficulty==='SIX_STAR'||
      s.mode==='activity'&&/-(?:EX|S)-/i.test(s.code)||s.difficulty==='FOUR_STAR'&&s.mode==='activity'&&boss;
    const story=['main','hard','activity','crisis'].includes(s.mode);
    const type=hard&&boss?'高难首领':hard?'高难作战':boss?'首领战':'普通关';
    const title=s.mode==='hard'?'绝境作战':s.environment==='TOUGH'?'磨难':s.difficulty==='FOUR_STAR'?'突袭':
      s.mode==='main'?'主线':s.mode==='activity'?'活动':s.mode==='crisis'?'危机合约':'其他';
    const prior=topicPolicy(s.id);
    index.set(s.id,{stageId:s.id,stage:s.code,name:s.name,mode:s.mode,topic:s.topic,environment:s.environment,difficulty:s.difficulty,
      type,title,hard,boss,bosses:names,eligible:story&&(boss||hard),score:!story?0:hard&&boss?4:hard?3:boss?2:0,
      adapted:cap(s)==='approximate',battle:['approximate','compile'].includes(cap(s,m)),nominal:m.nominalTargets,waves:m.waveCount,flags:m.flags,comparison:prior.comparison,source:prior.source});
  }
  if(cache.size>2)cache.clear();cache.set(k,index);
  return index;
}
export function challengeTargets(db,args={}){
  const ref=version(db,args.ref),index=targetIndex(db,ref),query=args.query?.toLowerCase().trim();
  const list=[...index.values()].filter(v=>v.eligible&&(args.adapted==null||args.adapted===v.adapted)&&
    (!args.mode||args.mode===v.mode)&&(!args.bossOnly||v.boss)&&(!args.hardOnly||v.hard)&&
    (!query||[v.stageId,v.stage,v.name,v.topic,v.title,v.type,...v.bosses].join(' ').toLowerCase().includes(query)));
  list.sort((a,b)=>b.score-a.score||Number(b.adapted)-Number(a.adapted)||Number(b.mode==='hard')-Number(a.mode==='hard')||
    b.stage.localeCompare(a.stage,'en',{numeric:true})||a.stageId.localeCompare(b.stageId));
  const offset=args.offset??0,limit=args.limit??24;
  const items=list.slice(offset,offset+limit);
  return {rev:ref,offset,total:list.length,adapted:list.filter(o=>o.adapted).length,items,
    note:'按关卡出怪记录和敌人表中的 BOSS 字段选题。区分作战环境和复刻。选择关卡后按当前数据检查机制并搜索。'};
}
export function stageSketch(db,stage,rev){
  const s=oneStage(db,{stage,ref:rev}),l=reader(db,s.rev).level(s.level);
  ensure(l?.mapData,'地图缺失');
  const map=previewMap(l),h=map.symbols.length;
  const paths=[];
  const names=new Map(rows(db,"SELECT id,name FROM entities WHERE rev=? AND kind='enemy' AND json_extract(brief,'$.levelType')='BOSS'",s.rev).map(x=>[x.id,x.name]));
  for(const w of l.waves??[])for(const f of w.fragments??[])for(const a of f.actions??[]){
    if(!names.has(a.key)||paths.some(o=>o.id===a.key)||!['SPAWN',0].includes(a.actionType))continue;
    const r=l.routes?.[a.routeIndex];if(!r)continue;
    const xy=p=>[p.col,h-1-p.row];
    const pts=[xy(r.startPosition)];let waits=[];
    for(const cp of r.checkpoints??[]){
      if(['MOVE','APPEAR_AT_POS'].includes(cp.type))pts.push(xy(cp.position));
      if(cp.type==='WAIT_FOR_SECONDS'&&cp.time)waits.push({pos:pts.at(-1),seconds:cp.time});
    }
    pts.push(xy(r.endPosition));
    paths.push({id:a.key,name:names.get(a.key),points:pts,waits});
  }
  return {grid:map.symbols,markers:map.markers.filter(o=>!o.hidden),special:map.special.filter(o=>['tile_infection','tile_hole','tile_fence','tile_fence_bound','tile_telin','tile_telout'].includes(o.tile)),bossPaths:paths,
    pathNote:'标记按表内检查点排列，连线只表示顺序。实际行走由战斗模型给出。'};
}
