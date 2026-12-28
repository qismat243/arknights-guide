// Public reference projection. No player state, solver scores or account IDs.
// The index is revision-specific, and the default set contains *all* records.
import {reader,version,row,rows,revStats,jobNames,modeNames} from './db.mjs';
import {clean} from './indexer.mjs';
import {entityTypes,cap,getStage,entityDetail,coordinate,oneStage} from './query.mjs';
import {ensure} from './source.mjs';
import {supplements} from './reference.mjs';

const list=x=>Array.isArray(x)?x.filter(Boolean):[];
const distinct=a=>[...new Set(a.filter(Boolean))];
const modeOf=o=>o.difficulty==='NORMAL'&&o.mode==='hard'?'绝境':o.difficulty==='FOUR_STAR'?'突袭':o.difficulty==='SIX_STAR'?'险地':o.environment==='EASY'?'剧情体验':o.environment==='TOUGH'?'磨难':o.environment==='NORMAL'?'标准':o.kind==='story'?'剧情':'普通';
const simplified=v=>String(v??'').normalize('NFKC').replace(/[—－–‐]/g,'-').toLowerCase().trim();
const compact=v=>simplified(v).replace(/[\s·_\-]/g,'');
export const sections=['stage',...entityTypes];
const cache=new Map();
export function resetCatalog(){cache.clear()}
function buildIndex(db,rev){
  const m=revStats(db,rev),extra=supplements(rev),stamp=m.digest+'-'+Number(!!extra);
  if(cache.has(stamp))return cache.get(stamp);
  const byKind=Object.fromEntries(sections.map(k=>[k,[]])),rd=reader(db,rev);
  const characters={...rd.table('character_table'),...rd.table('char_patch_table').patchChars};
  const equipment=rd.table('uniequip_table').equipDict;
  const skillOwners=new Map(),skills=rd.table('skill_table');
  const enemies=new Map(),events=new Map(),operator=new Map();
  const stageCounts=new Map();
  for(const o of rows(db,'SELECT group_id,count(*) n FROM stages WHERE rev=? GROUP BY group_id',rev))stageCounts.set(o.group_id,o.n);
  for(const [id,o]of Object.entries(characters))if(id.startsWith('char_')){
    for(const t of list(o.skills)){
      if(!skillOwners.has(t.skillId))skillOwners.set(t.skillId,[]);
      skillOwners.get(t.skillId).push({id,name:o.name,job:jobNames[o.profession]});
    }
  }
  function put(kind,item,terms=[],rank=0){
    const index=[item.id,item.code,item.name,item.topic,item.sub,...terms].filter(Boolean).join(' ');
    byKind[kind].push({item,text:simplified(index),fused:compact(index),rank});
  }
  for(const rec of rows(db,'SELECT * FROM entities WHERE rev=?',rev)){
    const {id,name,kind,category,owner,rarity}=rec,v=JSON.parse(rec.brief);
    let item={id,name,kind,category,owner,rarity},terms=[rec.tags,owner],rank=0;
    if(kind==='operator'){
      const o=characters[id],mn=extra?.teams??{};
      const factions=distinct([o.nationId,o.groupId,o.teamId].flatMap(key=>[mn[key],key]));
      item={...item,job:v.job,branch:v.branch,sub:[v.job,v.branch].filter(Boolean).join(' / '),alias:o.appellation};
      terms.push(o.displayNumber,...factions,...list(o.skills).map(s=>skills[s.skillId]?.levels?.[0]?.name),...list(v.modules).map(mid=>equipment[mid]?.uniEquipName));
      rank=category==='special'?-50:rarity;
      operator.set(id,item);
    }else if(kind==='enemy'){
      item.sub=({BOSS:'首领',ELITE:'精英',NORMAL:'普通'})[v.levelType]??'敌人';item.levelType=v.levelType;item.code=v.index;
      enemies.set(id,item);rank=v.levelType==='BOSS'?3:v.levelType==='ELITE'?2:1;
    }else if(kind==='skill'){
      const owners=skillOwners.get(id)??[];
      item.sub=owners.length?owners[0].name+(owners.length>1?' 等 '+owners.length+' 人':''):v.levels+' 级数据';
      terms.push(...owners.flatMap(o=>[o.name,o.id,o.job]));rank=owners.length?2:0;
    }else if(kind==='module'){
      const meta=equipment[id];item.owner=meta?.tmplId??owner;
      item.sub=[v.ownerName??characters[item.owner]?.name,[meta?.typeName1,meta?.typeName2].join('-')].filter(Boolean).join(' / ');
    }else if(kind==='event'){
      const n=stageCounts.get(id)??0;item.sub=n?n+' 条关卡':'活动资料';rank=v.start??0;item.start=v.start;events.set(id,item);
    }else item.sub=v.topic??(kind==='tile'?'地形':'');
    put(kind,item,terms,rank);
  }
  const stages=rows(db,'SELECT s.id,s.code,s.name,s.mode,s.zone,s.group_id,s.topic,s.kind,s.hash,s.environment,s.difficulty,s.level,s.details,m.summary FROM stages s LEFT JOIN maps m ON m.hash=s.hash WHERE s.rev=?',rev);
  const counts=new Map();
  for(const s of stages){
    const note=JSON.parse(s.details),meta=s.summary?JSON.parse(s.summary):null;
    const foes=list(meta?.enemies).map(k=>enemies.get(k)).filter(Boolean);
    const bosses=foes.filter(e=>e.levelType==='BOSS');
    const level=modeOf(s),mode=modeNames[s.mode]??s.mode;
    const item={kind:'stage',id:s.id,name:s.name,code:s.code,mode:s.mode,topic:s.topic,group:s.group_id,level,zone:s.zone,
      difficulty:s.difficulty,environment:s.environment,sub:s.topic||mode,modeName:mode,category:s.kind,
      map:!!meta?.shape,support:cap(s,meta),boss:bosses.length>0||!!note.bossMark,bosses:distinct(bosses.map(x=>x.name))};
    const terms=[mode,s.zone,s.level,s.group_id,level,s.environment,...foes.map(o=>o.name),...foes.map(o=>o.id)];
    const rank=s.mode==='activity'&&s.code?10000000000+(events.get(s.group_id)?.start??0):s.mode==='hard'?7:s.mode==='main'?6:2;
    counts.set(s.mode,1+(counts.get(s.mode)??0));
    put('stage',item,terms,rank);
  }
  const cmp=new Intl.Collator('zh-CN',{numeric:true});
  for(const [k,arr]of Object.entries(byKind))arr.sort((x,y)=>y.rank-x.rank||
    (k==='stage'?cmp.compare(x.item.group,y.item.group)||cmp.compare(x.item.code,y.item.code)||Number(x.item.difficulty!=='NORMAL')-Number(y.item.difficulty!=='NORMAL')||Number(x.item.environment==='EASY')-Number(y.item.environment==='EASY'):0)||
    cmp.compare(x.item.name,y.item.name)||cmp.compare(x.item.id,y.item.id));
  const summary={rev,date:m.source_date,dataVersion:m.data_version,extra:!!extra,totals:Object.fromEntries(sections.map(k=>[k,byKind[k].length])),
    modes:[...counts].map(([id,count])=>({id,name:modeNames[id],count})),jobs:jobNames,
    stageMaps:m.stats.levelFiles,available:m.stats.obtainable,forms:m.stats.form,special:m.stats.special,
    searchable:byKind.stage.filter(t=>['approximate','compile'].includes(t.item.support)).length,
    supported:byKind.stage.filter(t=>t.item.support==='approximate').length};
  const result={byKind,skillOwners,operator,summary};
  if(cache.size>=2)cache.clear();cache.set(stamp,result);
  return result;
}
export function findReference(db,opts={}){
  const rev=version(db,opts.ref),data=buildIndex(db,rev),kind=opts.kind??'stage';
  ensure(sections.includes(kind),'未找到资料分类');
  const limit=opts.limit??36,offset=opts.offset??0;
  ensure(Number.isInteger(limit)&&limit>=1&&limit<=100&&Number.isInteger(offset)&&offset>=0,'分页参数无效');
  const filter=simplified(opts.query??''),words=filter.split(/\s+/).filter(Boolean);
  const result=[];
  for(const o of data.byKind[kind]){
    const p=o.item;
    if(opts.battle&&!(kind==='stage'&&['compile','approximate'].includes(p.support)))continue;
    if(opts.mode&&opts.mode!==p.mode||opts.group&&opts.group!==p.group||opts.job&&opts.job!==p.owner||opts.category&&opts.category!==p.category||opts.rarity&&opts.rarity!==p.rarity)continue;
    if(opts.level&&p.level!==opts.level||opts.boss&& !p.boss||opts.map!=null&&p.map!==opts.map||opts.support&&p.support!==opts.support||opts.levelType&&opts.levelType!==p.levelType)continue;
    if(!words.every(w=>{
      if(kind==='stage'&&/^(?:[a-z]{0,4}\d+|[a-z]+)-(?:[a-z]+-)?\d+$/i.test(w))return simplified(p.code)===w||simplified(p.id)===w;
      return o.text.includes(w)||w.length>=2&&compact(w).length>1&&o.fused.includes(compact(w));
    }))continue;
    const match=filter?[p.id,p.code,p.name,p.alias].findIndex(v=>v&&(simplified(v)===filter||compact(filter).length>1&&compact(v)===compact(filter))):-1;
    const score=match===0?0:match>0?1:filter&&[p.code,p.name].some(t=>simplified(t).startsWith(filter))?2:3;
    result.push({p,score});
  }
  if(filter)result.sort((x,y)=>x.score-y.score);
  return {...data.summary,kind,total:result.length,limit,offset,items:result.slice(offset,offset+limit).map(o=>o.p)};
}

const round=n=>Math.round((n+Number.EPSILON)*1e4)/1e4;
export function describe(text,bb){
  const values=new Map(list(bb).map(t=>[String(t.key).toLowerCase(),t]));
  return clean(text).replace(/\{(-?)([^:{}]+)(?::([^}]*))?\}/g,(token,neg,name,fmt='')=>{
    const item=values.get(name.toLowerCase());if(!item)return token;
    if(item.valueStr!=null)return item.valueStr;
    if(typeof item.value!=='number')return token;
    return round((neg?-1:1)*item.value*(fmt.includes('%')?100:1))+(fmt.includes('%')?'%':'');
  });
}
const liteStats=t=>Object.fromEntries(Object.entries(t??{}).filter(([k,v])=>typeof v==='number'&&v!==0&&!['blockVolume','maxDeckStackCnt'].includes(k)));
function context(db,rev){
  const rd=reader(db,rev),extra=supplements(rev);
  const items=extra?.items??{};
  const mats=xs=>list(xs).map(t=>({id:t.id,name:items[t.id]??(t.type==='CHAR'?rd.table('character_table')[t.id]?.name:null)??t.id,count:t.count??null,type:t.type,dropType:t.dropType,frequency:t.occPercent}));
  const range=key=>key?rd.table('range_table')[key]?.grids?.map(t=>[t.col,t.row])??[]:[];
  return {rd,extra,mats,range};
}
function skillInfo(ctx,id){
  const raw=ctx.rd.table('skill_table')[id];if(!raw)return null;
  const levels=list(raw.levels).map((z,i)=>({level:i+1,description:describe(z.description,z.blackboard),
    type:z.skillType,spType:z.spData?.spType,initial:z.spData?.initSp,cost:z.spData?.spCost,charge:z.spData?.maxChargeTime,
    duration:z.duration,range:ctx.range(z.rangeId),params:list(z.blackboard).map(o=>[o.key,o.valueStr??o.value])}));
  return {id,name:raw.levels?.[0]?.name??id,levels};
}
function equipment(ctx,id){
  const r=ctx.rd,t=r.table('uniequip_table'),e=t.equipDict[id],c=r.table('battle_equip_table')[id];
  if(!e||!c)return null;
  const phases=list(c.phases).map(k=>({
    level:k.equipLevel,stats:list(k.attributeBlackboard).map(o=>[o.key,o.valueStr??o.value]),
    effects:list(k.parts).flatMap(part=>{
      const data=[...list(part.overrideTraitDataBundle?.candidates),...list(part.addOrOverrideTalentDataBundle?.candidates)];
      return data.map(x=>({title:x.name,rank:1+(x.requiredPotentialRank??0),text:describe(x.upgradeDescription??x.additionalDescription??x.overrideDescripton??x.description,x.blackboard),params:list(x.blackboard).map(t=>[t.key,t.valueStr??t.value])}));
    }),mats:ctx.mats(e.itemCost?.[k.equipLevel])
  }));
  return {id,name:e.uniEquipName,owner:e.tmplId??e.charId,label:[e.typeName1,e.typeName2].filter(Boolean).join('-'),branch:e.typeName2,level:e.unlockLevel,
    elite:Number(e.unlockEvolvePhase?.at(-1)??2),tasks:list(e.missionList).map(key=>clean(t.missionList?.[key]?.desc)).filter(Boolean),phases};
}
function operatorDetail(db,item,ctx){
  const {id,rev}=item,{rd,range,extra,mats}=ctx;
  const o=item.category==='form'?rd.table('char_patch_table').patchChars[id]:rd.table('character_table')[id];
  const preliminary=rd.table('gamedata_const').evolveGoldCost?.[item.rarity-1]??[];
  const cost=(i,data)=>[...(i&&preliminary[i-1]>0?[{id:'4001',name:'龙门币',count:preliminary[i-1]}]:[]),...mats(data)];
  const phases=item.phases.map((z,i)=>({...z,tiles:range(z.range),cost:cost(i,o.phases?.[i]?.evolveCost)}));
  const skills=o.skills.map((z,i)=>({...skillInfo(ctx,z.skillId),unlock:z.unlockCond,slot:i+1,
    mastery:list(z.levelUpCostCond).map(t=>({hours:t.lvlUpTime/3600,cost:mats(t.levelUpCost)}))}));
  const talents=list(o.talents).flatMap(t=>list(t.candidates).map(c=>({name:c.name,unlock:c.unlockCondition,rank:1+(c.requiredPotentialRank??0),text:describe(c.description,c.blackboard)})));
  const modules=item.modules.map(m=>equipment(ctx,m.id)).filter(Boolean);
  const nameOf=id=>extra?.teams?.[id]??id;
  const keys=distinct([o.nationId,o.groupId,o.teamId].filter(k=>k&&k!=='none').map(nameOf));
  const story=rd.table('handbook_info_table').handbookStageData?.[id];
  const memory=story?.stageId?row(db,'SELECT id,code,name FROM stages WHERE rev=? AND id=?',rev,story.stageId):null;
  const basic=list(o.trait?.candidates);
  return {...item,phases,skills,talents,modules,alias:o.appellation,code:o.displayNumber,rangeDetails:basic.map(x=>({unlock:x.unlockCondition,text:describe(x.overrideDescripton??o.description,x.blackboard)})),
    traits:describe(o.description,basic[0]?.blackboard),tags:o.tagList??[],factions:keys,source:clean(o.itemObtainApproach),memory,
    baseSkills:list(extra?.base[id]).map(v=>({...v,text:clean(v.text)})),
    trust:liteStats(o.favorKeyFrames?.at(-1)?.data),potentials:list(o.potentialRanks).map((v,i)=>({tier:i+2,text:clean(v.description),attrs:list(v.buff?.attributes?.attributeModifiers).map(a=>[a.attributeType,a.value])})),
    commonCosts:list(o.allSkillLvlup).map((h,i)=>({level:i+2,cost:mats(h.lvlUpCost)}))};
}
function stageDetail(db,id,rev,ctx){
  const {rd,mats}=ctx,s=oneStage(db,{stage:id,ref:rev}),base=getStage(db,{stage:s.id,ref:rev,view:'all',limit:100}),table=rd.table('stage_table'),data=table.stages[s.id];
  const item=id=>{const r=row(db,'SELECT id,name,code,environment,difficulty,kind,hash,mode FROM stages WHERE rev=? AND id=?',rev,id);
    return r?{id:r.id,name:r.name,code:r.code,mode:modeOf(r),map:!!r.hash}:null};
  const related=new Set();
  if(s.code&&s.name)for(const r of rows(db,"SELECT id FROM stages WHERE rev=? AND code=? AND name=? AND zone=? AND id<>? AND source='stage_table'",rev,s.code,s.name,s.zone,s.id))related.add(r.id);
  const link=Object.values(table.diffGroupTable??{}).find(o=>Object.values(o).includes(s.id));
  if(link)for(const k of [link.easyId,link.normalId,link.toughId])if(k&&k!==s.id)related.add(k);
  const unlock=list(data?.unlockCondition).map(v=>({...item(v.stageId),key:v.stageId,condition:v.completeState}));
  const ref={...base,levelName:modeOf(s),unlock,alternatives:[...related].map(item).filter(Boolean),
    drops:mats(data?.stageDropInfo?.displayDetailRewards??data?.stageDropInfo?.displayRewards),sixStar:clean(data?.sixStarBaseDesc),
    practiceCost:data?.practiceTicketCost,refund:data?.apFailReturn,normalReference:link?.easyId===s.id?item(link.normalId):null};
  if(s.hash&&base.map){
    const l=rd.level(s.level),map=l.mapData;
    ref.tiles=(map?.tiles??[]).map(t=>({key:t?.tileKey,name:table.tileInfo?.[t?.tileKey]?.name??t?.tileKey,description:clean(table.tileInfo?.[t?.tileKey]?.description),
      blocked:t?.passableMask,build:t?.buildableType,level:t?.heightType}));
    ref.indices=map?.map??[];
    ref.mechanics.placements=[...list(l.predefines?.characterInsts),...list(l.predefines?.tokenInsts)].map(p=>({
      cell:coordinate(p.position,ref.indices.length),direction:p.direction,key:p.inst?.characterKey,hidden:!!p.hidden,
      name:rd.table('character_table')[p.inst?.characterKey]?.name??p.inst?.characterKey}));
    ref.bosses=list(base.enemies).filter(t=>t.levelType==='BOSS').map(o=>o.name);
  }
  return ref;
}
export function referenceDetail(db,opts={}){
  const rev=version(db,opts.ref),k=opts.kind??'stage',ctx=context(db,rev);
  ensure(sections.includes(k),'无效分类');
  if(k==='stage')return stageDetail(db,opts.id,rev,ctx);
  const o=entityDetail(db,{ref:rev,kind:k,id:opts.id,limit:100,offset:opts.offset??0});
  if(k==='operator')return operatorDetail(db,o,ctx);
  if(k==='module')return {...o,...equipment(ctx,o.id)};
  if(k==='skill')return {...o,...skillInfo(ctx,o.id),users:buildIndex(db,rev).skillOwners.get(o.id)??[]};
  if(k==='enemy'){
    const data=ctx.rd.table('enemy_handbook_table').enemyData?.[o.id];
    const skillTexts=list(data?.abilityList).map(t=>clean(t.text)).filter(Boolean);
    const stages=rows(db,"SELECT s.id,s.code,s.name,s.mode,s.topic,s.difficulty,s.environment FROM stages s JOIN maps m ON s.hash=m.hash WHERE s.rev=? AND instr(json_extract(m.summary,'$.enemies'),?)>0 ORDER BY s.code,s.id",rev,JSON.stringify(o.id));
    return {...o,description:clean(data?.description??o.description),skillTexts,stages:stages.map(s=>({...s,levelName:modeOf(s)}))};
  }
  return o;
}
