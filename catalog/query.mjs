import {row,rows,reader,version,asMode,modeNames,objBrief} from './db.mjs';
import {buildType,passType,clean} from './indexer.mjs';
import {ensure,contentId} from './source.mjs';
import {adaptedStages} from '../src/stage.js';
import {profiles} from '../src/roster.js';
import {enemyRecord} from '../scripts/normalize.mjs';

export const entityTypes=['operator','enemy','skill','module','event','rogueItem','tile'];
const items=v=>Array.isArray(v)?v.filter(Boolean):[];
const fieldList=(v,keys)=>Object.fromEntries(keys.split(' ').filter(k=>v?.[k]!=null).map(k=>[k,v[k]]));
const limit=(n=12)=>{ensure(Number.isInteger(n)&&n>=1&&n<=100,'limit 限 1–100');return n;};
const offset=(n=0)=>{ensure(Number.isInteger(n)&&n>=0,'offset 应为非负整数');return n;};
const opt=(o,k)=>Object.hasOwn(o,k)&&o[k]!==null&&o[k]!=='';
const simple=s=>typeof s==='string'&&s.trim().length>0&&s.length<=256;
export const supportedStages={...adaptedStages,'main_07-16':'7-18','hard_06-02':'H6-2','hard_07-04':'H7-4','hard_08-04':'H8-4'};
export const curated=Object.keys(supportedStages);
export const cap=s=>supportedStages[s.id]===s.code&&s.difficulty==='NORMAL'&&!!s.hash?'approximate':s.hash?'reference':s.kind==='story'?'story':'metadata';
const stageBrief=s=>({...objBrief(s),support:cap(s)});
export const rules={
  main:['difficulty','environment','ban','roster','level','autoSkills','maxOperators','maxLeaks','finishBy'],
  activity:['event','difficulty','environment','eventMechanics','devicePolicy','autoSkills','maxOperators','maxLeaks','finishBy'],
  rogue:['topic','squad','difficulty','floor','node','relics','hope','roster','emergency','ending','replacement'],
  sandbox:['topic','day','weather','base','resources','recipe','subStage','squad'],
  memory:['fixedRoster','requiredOperator','skill','stage'],
  legion:['tower','floor','tacticalEquipment','stackOrder','draw','rotation'],
  crisis:['season','contracts','risk','modifiers','roster'],campaign:['killTarget','dpSource','autoSkills','roster'],
  multi:['event','mode','partners','lanes'],autochess:['round','traits','economy','team']
};
export function modes(db,ref){
  const rev=version(db,ref);
  return rows(db,'SELECT mode,count(*) AS records,count(DISTINCT hash) AS distinctFiles FROM stages WHERE rev=? GROUP BY mode',rev)
    .map(x=>({...x,name:modeNames[x.mode],contexts:rules[x.mode]??rules.main,
      adapted:rows(db,'SELECT id,code FROM stages WHERE rev=? AND mode=? AND hash IS NOT NULL',rev,x.mode).filter(t=>supportedStages[t.id]===t.code)}));
}
function common(db,opts){
  const rev=version(db,opts.ref),terms=['rev=?'],args=[rev];
  const add=(k,v)=>{terms.push(k+'=?');args.push(v);};
  const mode=opts.mode&&asMode(opts.mode);
  if(opts.mode){ensure(mode&&Object.hasOwn(modeNames,mode),'未知玩法 '+opts.mode);add('mode',mode);}
  if(opts.difficulty)add('difficulty',opts.difficulty.toUpperCase());
  if(opts.environment)add('environment',opts.environment.toUpperCase());
  if(opts.group)add('group_id',opts.group);
  if(opts.topic){terms.push('instr(lower(topic),lower(?))>0');args.push(opts.topic);}
  if(opts.kind)add('kind',opts.kind);
  if(opts.hasMap!=null)terms.push(opts.hasMap?'hash IS NOT NULL':'hash IS NULL');
  if(opts.adapted!=null){
    const matching=curated.map(()=>'(id=? AND code=?)').join(' OR ');
    terms.push((opts.adapted?'':'NOT ')+"(hash IS NOT NULL AND difficulty='NORMAL' AND ("+matching+'))');
    for(const id of curated)args.push(id,supportedStages[id]);
  }
  return {rev,terms,args};
}
export function findStages(db,opts={}){
  const {rev,terms,args}=common(db,opts);
  const query=String(opts.query??'').trim();
  if(query){
    terms.push("instr(lower(id||' '||code||' '||name||' '||topic||' '||group_id||' '||ifnull(level,'')),lower(?))>0");
    args.push(query);
  }
  const sql=' FROM stages WHERE '+terms.join(' AND ');
  const total=row(db,'SELECT COUNT(*) AS n'+sql,...args).n;
  const priority=" CASE WHEN mode='activity' THEN 0 WHEN mode='main' THEN 1 ELSE 2 END,"+
    " CASE WHEN mode='activity' THEN (SELECT json_extract(e.brief,'$.start') FROM entities e WHERE e.rev=stages.rev AND e.kind='event' AND e.id=stages.group_id) END DESC,";
  const result=rows(db,"SELECT *"+sql+" ORDER BY CASE WHEN id=? COLLATE NOCASE THEN 0 WHEN ?<>'' AND (code=? COLLATE NOCASE OR name=?) THEN 1 ELSE 2 END,"+
    priority+"CASE WHEN difficulty='NORMAL' AND environment IN ('NORMAL','NONE') THEN 0 ELSE 1 END,CASE WHEN kind='battle' THEN 0 ELSE 1 END,id LIMIT ? OFFSET ?",...args,query,query,query,query,limit(opts.limit),offset(opts.offset));
  return {rev,total,offset:offset(opts.offset),items:result.map(stageBrief)};
}
export function oneStage(db,opts){
  const {stage}=opts;
  ensure(simple(stage),'缺少关卡唯一 ID、关卡代号或完整名称');
  const {terms,args}=common(db,opts);
  const sql=' FROM stages WHERE '+terms.join(' AND ');
  const found=row(db,'SELECT *'+sql+' AND id=? COLLATE NOCASE',...args,stage.trim());
  if(found)return found;
  let options=rows(db,'SELECT *'+sql+' AND (code=? COLLATE NOCASE OR name=? OR level=? COLLATE NOCASE) ORDER BY id',...args,stage.trim(),stage.trim(),stage.trim());
  if(!opts.difficulty&&!opts.environment&&options.length>1){
    const normalized=options.filter(o=>o.difficulty==='NORMAL'&&['NONE','NORMAL'].includes(o.environment));
    if(normalized.length===1&&options.every(o=>o.level===normalized[0].level))options=normalized;
  }
  if(!options.length)throw Error('未找到符合条件的关卡 '+stage);
  if(options.length>1){
    const err=Error('关卡有 '+options.length+' 个匹配项，请在 stage 填唯一 ID，如 '+options.slice(0,4).map(o=>o.id+'（'+o.topic+' '+o.name+'）').join('、'));
    err.code='AMBIGUOUS_STAGE';err.candidates=options.slice(0,16).map(stageBrief);throw err;
  }
  return options[0];
}
export function column(n){let s='';do{s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)-1;}while(n>=0);return s;}
export const coordinate=(p,h)=>Number.isInteger(p?.col)&&Number.isInteger(p?.row)?column(p.col)+(h-p.row):null;
export function decodeCell(cell){
  const m=String(cell).toUpperCase().match(/^([A-Z]{1,2})([1-9]\d?)$/);
  ensure(m,'格子用 A1、B5 等左上角坐标');
  return {col:[...m[1]].reduce((n,x)=>n*26+x.charCodeAt()-64,0)-1,screenRow:Number(m[2])-1};
}
export function previewMap(l){
  const grid=l?.mapData?.map??[],tiles=l?.mapData?.tiles??[];
  const markers=items(l.predefines?.tokenInsts).map(o=>({cell:coordinate(o.position,grid.length),id:o.inst?.characterKey,hidden:!!o.hidden}));
  const symbols=[],groups={ground:[],high:[],both:[],starts:[],ends:[]},special=[];
  const excludes=new Set(items(l.tilesDisallowToLocate).map(p=>coordinate(p,grid.length)));
  for(const [i,indices] of grid.entries()){
    let line='';
    for(const [j,index] of indices.entries()){
      const t=tiles[index],cell=column(j)+(i+1),k=t?.tileKey??'unknown';
      let c=({'MELEE':'m','RANGED':'h','ALL':'+'})[buildType(t?.buildableType)]??(passType(t?.passableMask)==='ALL'?'.':'#');
      if(excludes.has(cell)||markers.some(o=>!o.hidden&&o.cell===cell))c='!';
      if(['tile_start','tile_flystart'].includes(k)){c=k==='tile_flystart'?'F':'S';groups.starts.push(cell);}
      if(k==='tile_end'){c='E';groups.ends.push(cell);}
      if(!['tile_floor','tile_wall','tile_road','tile_forbidden','tile_start','tile_end','tile_flystart'].includes(k))
        special.push({cell,tile:k,params:items(t?.blackboard).map(b=>[b.key,b.valueStr??b.value])});
      if(c==='m')groups.ground.push(cell);if(c==='h')groups.high.push(cell);if(c==='+')groups.both.push(cell);
      line+=c;
    }
    symbols.push(line);
  }
  return {legend:'左上 A1。S 地面入口，F 空中入口，E 蓝门，m 近战，h 高台，+ 两用，. 仅通行，# 不可部署，! 预置或禁止。特殊地形见 special。',symbols,markers,special,...groups};
}
const branches=v=>items(v).length?items(v):Object.values(v??{}).filter(Boolean);
// Follow the level's explicit useDb switch. An undefined patch inherits,
// an explicit zero or false overrides, and a level-only enemy has no base.
function unwrap(o){
  if(o==null)return undefined;
  if(Array.isArray(o))return o;
  if(typeof o!=='object')return o;
  if('m_defined' in o)return o.m_defined?o.m_value:undefined;
  return Object.fromEntries(Object.entries(o).flatMap(([k,v])=>{
    const value=unwrap(v);
    return value===undefined?[]:[[k,value]];
  }));
}
function resolveEnemy(ref,table){
  let base={},patch={};
  if(ref.useDb){
    const entry=table.find(x=>x.Key===ref.id);
    ensure(entry,'缺少公用敌人 '+ref.id);
    const levels=entry.Value;
    ensure(levels.some(e=>e.level===ref.level),'缺少敌人等级 '+ref.id);
    base=unwrap(levels.find(e=>e.level===0)?.enemyData)??{};
    patch=unwrap(levels.find(e=>e.level===ref.level)?.enemyData)??{};
  }
  const local=unwrap(ref.overwrittenData)??{};
  return {id:ref.id,level:ref.level,usesDatabase:!!ref.useDb,hasOverrides:!!ref.overwrittenData,overrides:local,
    data:{...base,...patch,...local,attributes:{...base.attributes,...patch.attributes,...local.attributes}}};
}
export function stageEnemies(db,opts){
  const s=oneStage(db,opts);
  ensure(s.hash,'该关卡没有可读地图');
  const rd=reader(db,s.rev),l=rd.level(s.level);
  const refs=items(l.enemyDbRefs).filter(t=>!opts.id||opts.id===t.id);
  if(opts.id)ensure(refs.length,'本关没有该敌人引用 '+opts.id);
  const start=offset(opts.offset),end=start+limit(opts.limit??6),page=refs.slice(start,end);
  const table=page.some(t=>t.useDb)?rd.get('levels/enemydata/enemy_database.json').enemies:[];
  return {rev:s.rev,stageId:s.id,code:s.code,difficulty:s.difficulty,total:refs.length,offset:start,items:page.map(t=>resolveEnemy(t,table)),
    note:'按敌人基础条目、指定等级、本关覆盖的顺序合并。未执行难度词条、触发技能、动态增益或分支，引用也可能用于召唤而非直接出场。'};
}
export function mapSummary(db,s){return s.hash?JSON.parse(row(db,'SELECT summary FROM maps WHERE hash=?',s.hash).summary):null;}
export function getStage(db,opts){
  const s=oneStage(db,opts),summary=mapSummary(db,s);
  const out={rev:s.rev,...stageBrief(s),source:s.source,fingerprint:s.fp,details:JSON.parse(s.details),summary,
    constraints:rules[s.mode]??rules.main,
    verification:cap(s)==='approximate'?'可做近似模拟，未实测':s.kind==='unresolved'?'源表指向的地图缺失，禁止映射为同名普通关':s.hash?'仅供分析及保存攻略，未适配模拟':'此记录无单一地图'};
  if(s.id==='hard_06-02'&&cap(s)==='approximate'){
    out.verification='H6-2 开服三速射手同排忍宗专项，仅适配指定技能、模组和第四行，未实战。';
    out.constraints=['onlyClasses','styles','training','onlyCells','maxOperators','maxActions','maxTime','finishBy','no_rng'];
  }
  if(s.id==='hard_07-04'&&cap(s)==='approximate'){
    out.verification='H7-4 深海猎人专项，三地面、两次开技，复活与投枪分阶段计算。无后备。实战待验。';
    out.constraints=['training','onlyCells','styles','maxOperators','maxActions','maxTime','no_rng'];
  }
  if(s.id==='hard_08-04'&&cap(s)==='approximate'){
    out.verification='H8-4 黑蛇双阶段、平民无伤、撤退换位专项。触发能量聚合体的解不予通过，未实战';
    out.constraints=[...out.constraints,'skill','module','training','minRedeploys','maxRedeploys','requireMove','noRetreat','casts','retire','deployAfter'];
  }
  if(s.id==='main_07-16'&&cap(s)==='approximate'){
    out.verification='爱国者两阶段专项模拟 · 深海猎人编队，未实战';
    out.constraints=[...out.constraints,'skill','module','potential','bench','trust','devices'];
  }
  if(!s.hash)return out;
  const rd=reader(db,s.rev),l=rd.level(s.level),view=opts.view??'brief';
  ensure(['brief','map','waves','routes','mechanics','all'].includes(view),'未知视图');
  const segment=limit(opts.limit??30),off=offset(opts.offset);
  if(view==='map'||view==='all'){
    out.map=previewMap(l);
    out.map.terrain=summary.terrains.map(tile=>{
      const e=row(db,"SELECT * FROM entities WHERE rev=? AND kind='tile' AND id=?",s.rev,tile);
      return {tile,name:e?.name??tile,description:e?JSON.parse(e.brief).description:null};
    });
  }
  if(view==='waves'||view==='all'){
    const events=[];
    for(const [w,x] of (l.waves??[]).entries())for(const [i,f]of(x?.fragments??[]).entries())for(const a of items(f?.actions)){
      events.push({wave:w,fragment:i,waveDelay:x.preDelay,fragmentDelay:f.preDelay,...fieldList(a,'actionType key count preDelay interval routeIndex randomType hiddenGroup randomSpawnGroupKey blockFragment dontBlockWave isUnharmfulAndAlwaysCountAsKilled')});
    }
    out.waves={note:'各 preDelay 相对所属片段。仅名义出怪数，随机分组、分支、机关、召唤及脚本可能改变实战总数。',total:events.length,offset:off,items:events.slice(off,off+segment)};
  }
  if(view==='routes'||view==='all'){
    const h=l.mapData?.map?.length??0;
    const list=(l.routes??[]).map((r,i)=>r?{index:i,type:r.motionMode,start:coordinate(r.startPosition,h),end:coordinate(r.endPosition,h),
      points:items(r.checkpoints).map(p=>[p.type,p.type==='MOVE'||p.type===0||p.type==='APPEAR_AT_POS'?coordinate(p.position,h):p.time]),
      spawnOffset:r.spawnOffset,random:r.spawnRandomRange,diagonal:r.allowDiagonalMove}:{index:i,empty:true});
    out.routes={total:list.length,offset:off,items:list.slice(off,off+segment)};
  }
  if(view==='mechanics'||view==='all'){
    out.mechanics={runes:items(l.runes).map(t=>fieldList(t,'difficultyMask key blackboard')),branches:branches(l.branches).length,
      preplaced:items(l.predefines?.characterInsts).length,extraRoutes:l.extraRoutes?.length??0,
      enemies:items(l.enemyDbRefs).map(t=>({id:t.id,level:t.level,db:t.useDb,custom:!!t.overwrittenData})),
      caution:'词条必须按 difficultyMask 和当前难度选择。覆盖属性或分支未在摘要中执行。'};
  }
  out.enemies=(summary.enemies??[]).map(id=>{
    const match=items(l.enemyDbRefs).find(t=>t.id===id);
    const f=row(db,"SELECT name,brief FROM entities WHERE rev=? AND kind='enemy' AND id=?",s.rev,id);
    const name=match?.overwrittenData?.name;
    return {id,name:name?.m_defined?name.m_value:f?.name??null,level:match?.level,
      local:!match?.useDb,overridden:!!match?.overwrittenData,...(f&&match?.useDb?JSON.parse(f.brief):{})};
  });
  return out;
}
function entityBrief(x){
  return {kind:x.kind,id:x.id,name:x.name,category:x.category,owner:x.owner,rarity:x.rarity,
    ...JSON.parse(x.brief),...(x.kind==='operator'?{modeled:x.category==='obtainable'&&Object.hasOwn(profiles,x.name)}:{})};
}
export function findEntities(db,opts={}){
  const rev=version(db,opts.ref),kind=opts.kind??'operator';
  ensure(entityTypes.includes(kind),'未知资料类型 '+kind);
  const terms=['rev=?','kind=?'],args=[rev,kind];
  const query=String(opts.query??'').trim();
  if(query){terms.push("instr(lower(id||' '||name||' '||tags||' '||owner),lower(?))>0");args.push(query);}
  for(const k of ['category','owner','rarity'])if(opt(opts,k)){terms.push(k+'=?');args.push(opts[k]);}
  if(opts.modeled!=null){
    ensure(kind==='operator','仅干员可筛选 modeled');
    const names=Object.keys(profiles);
    terms.push((opts.modeled?'':'NOT ')+"(category='obtainable' AND name IN ("+names.map(()=>'?').join(',')+'))');args.push(...names);
  }
  const sql=' FROM entities WHERE '+terms.join(' AND ');
  const total=row(db,'SELECT count(*) AS n'+sql,...args).n;
  const order=kind==='event'?"json_extract(brief,'$.start') DESC,":'';
  const result=rows(db,'SELECT *'+sql+' ORDER BY CASE WHEN id=? COLLATE NOCASE OR name=? THEN 0 ELSE 1 END,'+order+'name,id LIMIT ? OFFSET ?',...args,query,query,limit(opts.limit),offset(opts.offset));
  return {rev,total,offset:offset(opts.offset),items:result.map(entityBrief)};
}
export function oneEntity(db,rev,kind,key){
  ensure(entityTypes.includes(kind)&&simple(key),'未知实体类型或名称');
  const found=rows(db,'SELECT * FROM entities WHERE rev=? AND kind=? AND (id=? COLLATE NOCASE OR name=?)',rev,kind,key,key);
  ensure(found.length,'未录入该资料 '+key);
  if(found.length!==1){const e=Error('同名资料，请指定唯一 ID '+found.slice(0,8).map(o=>o.id).join('、'));e.code='AMBIGUOUS_ENTITY';e.candidates=found.slice(0,12).map(entityBrief);throw e;}
  return found[0];
}
export function entityDetail(db,opts){
  const rev=version(db,opts.ref),k=opts.kind??'operator',x=oneEntity(db,rev,k,opts.id),rd=reader(db,rev),out={rev,...entityBrief(x),fingerprint:x.fp};
  if(k==='operator'){
    const o=x.category==='form'?rd.table('char_patch_table').patchChars[x.id]:rd.table('character_table')[x.id];
    out.phases=o.phases.map((p,i)=>({elite:i,max:p.maxLevel,range:p.rangeId,
      stats:p.attributesKeyFrames.map(a=>({level:a.level,...fieldList(a.data,'maxHp atk def magicResistance cost blockCnt baseAttackTime attackSpeed respawnTime')}))}));
    out.skills=o.skills.map(s=>{const first=rd.table('skill_table')[s.skillId]?.levels?.[0];return {id:s.skillId,name:first?.name,type:first?.skillType,unlock:s.unlockCond};});
    out.talents=items(o.talents).flatMap(t=>items(t?.candidates).filter(c=>!c.requiredPotentialRank).map(c=>({name:c.name,unlock:c.unlockCondition,text:clean(c.description)})));
    out.modules=out.modules.map(id=>({id,name:rd.table('uniequip_table').equipDict[id]?.uniEquipName}));
  }else if(k==='enemy'){
    const e=rd.get('levels/enemydata/enemy_database.json').enemies.find(o=>o.Key===x.id);
    const eb=e.Value.find(v=>v.level===0).enemyData;
    out.description=clean(eb.description?.m_value);out.levels=enemyRecord(e).levels;
    out.abilities={skills:eb.skills??[],talents:eb.talentBlackboard??[]};
  }else if(k==='skill'){
    const levels=rd.table('skill_table')[x.id].levels;
    out.levels=levels.map((o,i)=>({level:i+1,description:clean(o.description),...fieldList(o,'skillType duration rangeId spData blackboard')}));
  }else if(k==='module'){
    out.stats=rd.table('battle_equip_table')[x.id]?.phases;
  }else if(k==='rogueItem'){
    const detail=x.owner==='rogue_0'?rd.table('roguelike_table').itemTable:rd.table('roguelike_topic_table').details[x.owner];
    const rid=JSON.parse(x.brief).key;out.buffs=detail.relics?.[rid]?.buffs??[];
  }else if(k==='event'){
    out.stages=findStages(db,{ref:rev,group:x.id,limit:opts.limit,offset:opts.offset});
  }
  return out;
}
const deviceFingerprints=new Map();
export function dependencies(db,s,names=[]){
  const summary=mapSummary(db,s),refs=summary?.enemies??[];
  const stamps={['stage:'+s.id]:s.fp};
  if(s.id==='hard_08-04'){
    stamps['skill:sktok_flame']=oneEntity(db,s.rev,'skill','sktok_flame').fp;
    const ref='H8-4:'+row(db,"SELECT hash FROM files WHERE rev=? AND path='excel/character_table.json'",s.rev).hash;
    if(!deviceFingerprints.has(ref))deviceFingerprints.set(ref,contentId(reader(db,s.rev).table('character_table').trap_021_flame));
    stamps['devices:H8-4']=deviceFingerprints.get(ref);
  }
  if(s.id==='hard_07-04'){
    stamps['skill:sktok_ore']=oneEntity(db,s.rev,'skill','sktok_ore').fp;
    stamps['devices:H7-4']=contentId(reader(db,s.rev).table('character_table').trap_011_ore);
  }
  if(s.id==='main_07-16'){
    for(const k of ['sktok_ore','sktok_mine'])stamps['skill:'+k]=oneEntity(db,s.rev,'skill',k).fp;
    const ref=row(db,"SELECT hash FROM files WHERE rev=? AND path='excel/character_table.json'",s.rev).hash;
    if(!deviceFingerprints.has(ref)){
      const table=reader(db,s.rev).table('character_table');
      deviceFingerprints.set(ref,contentId([table.trap_011_ore,table.trap_012_mine]));
    }
    stamps['devices:7-18']=deviceFingerprints.get(ref);
  }
  for(const id of summary?.terrains??[])stamps['tile:'+id]=row(db,"SELECT fp FROM entities WHERE rev=? AND kind='tile' AND id=?",s.rev,id)?.fp??'custom';
  const inherited=s.hash?items(reader(db,s.rev).level(s.level).enemyDbRefs).filter(r=>r.useDb).map(r=>r.id):[];
  for(const id of new Set([...refs,...inherited])){
    stamps['enemy:'+id]=row(db,"SELECT fp FROM entities WHERE rev=? AND kind='enemy' AND id=?",s.rev,id)?.fp??'custom';
  }
  for(const id of new Set(names)){
    const e=oneEntity(db,s.rev,'operator',id);stamps['operator:'+e.id]=e.fp;
  }
  const env=rows(db,"SELECT path,hash FROM files WHERE rev=? AND (path LIKE 'battle/%' OR path='buff_table.json' OR path=?) ORDER BY path",s.rev,
    'levelscripts/formal/'+(s.level?.split('/').at(-1)??'')+'.json');
  // A dataVersion-only change occurs with ordinary CN releases and has no
  // combat meaning. Changes to any other constant still trigger review.
  const {dataVersion,...constants}=reader(db,s.rev).table('gamedata_const');
  stamps.rules=contentId([env,constants]);
  return {hash:contentId(stamps),stamps};
}
