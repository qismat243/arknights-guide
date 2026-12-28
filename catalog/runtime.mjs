import {adaptedStages,prepareStage,challengeStages,stageModelKeys,applyDifficulty} from '../src/stage.js';
import {profiles,roster,extraProfiles} from '../src/roster.js';
import {hero,levelRecord,enemyRecord,validateSnapshot} from '../scripts/normalize.mjs';
import {reader,revStats,version,row,project,model} from './db.mjs';
import {ensure} from './source.mjs';
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {loadData} from '../src/load.js';
import {dynamicRuntime} from './compile.mjs';
import {applyPersonalStats} from '../crew/stats.mjs';

// The packaged subset is only an acceleration index. Fall back to the
// database for another revision, an extra name, or an invalid file.
export function stageRuntime(db,s,req){
  if(!Object.hasOwn(stageModelKeys,s.id)){
    const rowData=s.hash?s:row(db,'SELECT * FROM stages WHERE rev=? AND id=?',s.rev,s.id);
    return dynamicRuntime(db,rowData,req);
  }
  const rosterNames=[...new Set([...requestedNames(req),...req.extraRoster?Object.keys(extraProfiles):[]])];
  if(Object.values(req.training??{}).some(o=>o?.potential!=null||o?.favor!=null||o?.mastery!=null)){
    const data=makeRuntime(db,s.rev,[s.id],{rosterNames});
    return applyPersonalStats(db,s.rev,data,req.training,req.fieldKits);
  }
  try{
    const snapshot=loadData(), {meta}=snapshot;
    const stage=snapshot.stages.find(t=>t.id===s.id);
    if(stage && meta.commit===s.rev && meta.manifest===revStats(db,s.rev).digest &&
       rosterNames.every(n=>snapshot.operators.some(o=>o.name===n))){
      return {...snapshot,stages:[stage],meta:{...meta,stageCodes:[s.code]}};
    }
  }catch{}
  return makeRuntime(db,s.rev,[s.id],{rosterNames});
}

export function makeRuntime(db,ref,ids=Object.keys(adaptedStages),{keepExample=false,rosterNames=[]}={}){
  const rev=version(db,ref),rd=reader(db,rev),v=revStats(db,rev);
  const chars=rd.table('character_table'),sk=rd.table('skill_table'),en=rd.get('levels/enemydata/enemy_database.json').enemies;
  const pool=JSON.parse(readFileSync(join(project,'data','operator-pool.json'),'utf8')).names;
  const catalog=new Map();
  for(const [id,o] of Object.entries(chars)){
    if(!id.startsWith('char_')||o.isNotObtainable)continue;
    const entries=catalog.get(o.name)??[];
    entries.push([id,o]);catalog.set(o.name,entries);
  }
  const names=[...new Set([...pool,...Object.keys(profiles),...rosterNames.filter(n=>catalog.has(n))])];
  const operators=names.map(name=>{
    const matches=catalog.get(name)??[];
    ensure(matches.length===1,'无法唯一匹配干员 '+name);return hero(...matches[0],sk);
  });
  const stages=[],needed=new Set(),table=rd.table('stage_table').stages,zones=rd.table('zone_table').zones;
  const selected=keepExample?[...ids,'main_02-10']:ids;
  for(const id of selected){
    const s=table[id];
    const high=Object.hasOwn(challengeStages,id);
    ensure(s?.levelId&&s.difficulty===(high?'FOUR_STAR':'NORMAL')&&(s.code===stageModelKeys[id]||keepExample&&id==='main_02-10'),'未适配关卡 '+id);
    const level=rd.level(s.levelId.toLowerCase());
    const entry=levelRecord({id,s},level,zones[s.zoneId]??{});
    const baseId=high?id.slice(0,-3):id;
    if(high)applyDifficulty(entry,(level.runes??[]).filter(v=>v.difficultyMask==='FOUR_STAR'));
    if(['main_00-01','main_00-03'].includes(baseId)){
      const soldier=entry.enemyRefs.find(o=>o.id==='enemy_1002_nsabr'),patch=soldier?.overwrittenData;
      const defined=(o)=>Object.entries(o??{}).filter(([k,v])=>v?.m_defined).map(([k])=>k);
      ensure(patch&&!defined(patch).length&&defined(patch.attributes).join(',')==='def'&&patch.attributes.def.m_value===30&&!patch.skills?.length&&!patch.talentBlackboard?.length,'士兵属性覆盖已改变');
      soldier.patchedDef=patch.attributes.def.m_value;soldier.overwrittenData=null;
    }
    if(baseId==='main_06-01'){
      for(const ref of entry.enemyRefs){
        const a=en.find(o=>o.Key===ref.id)?.Value,level=a?.find(v=>v.level===ref.level)?.enemyData;
        const stat=level?.attributes?.hpRecoveryPerSec;
        if(stat?.m_defined&&stat.m_value>0)ref.regen=stat.m_value;
      }
    }
    entry.topic=row(db,'SELECT topic FROM stages WHERE rev=? AND id=?',rev,id).topic;
    for(const r of entry.enemyRefs)needed.add(r.id);
    if(entry.dream){
      const check=(id)=>en.find(e=>e.Key===id).Value.find(x=>x.level===0).enemyData;
      const paper=check('enemy_10243_dctppr').skills[0],dog=check('enemy_10244_dctdog');
      ensure(paper.blackboard.find(b=>b.key==='doze_duration')?.value===5 &&
        paper.blackboard.find(b=>b.key==='atk_scale')?.value===1 &&
        dog.talentBlackboard.find(b=>b.key==='DeathSp.sp_gain')?.value===1,'活动敌人能力已变，需重新适配');
    }
    stages.push(entry);
    if(entry.id==='act12d0_01'){
      const extra=en.find(o=>o.Key==='enemy_1093_ccsbr').Value.find(o=>o.level===0).enemyData.talentBlackboard;
      ensure(extra.length===1&&extra[0].key==='Def.def'&&extra[0].value===130,'提亚卡乌战士的阻挡加防数值已变');
    }
    if(entry.sky){
      const board=id=>Object.fromEntries(en.find(e=>e.Key===id).Value.find(x=>x.level===0).enemyData.talentBlackboard.map(b=>[b.key,b.value]));
      const cola=board('enemy_10146_nscola'),bomb=board('enemy_10147_nsbomb'),air=board('enemy_10153_nsblon');
      ensure(air['Passive.force']===1&&cola['Passive.fixed_value_damage']===120&&cola['Passive.enemy_nscola[speed].move_speed']===.3&&
        cola['Passive.enemy_nscola[speed].max_time']===25&&cola['Passive.enemy_nscola[speed].interval']===.5&&
        bomb['Passive.interval']===2.5&&bomb['Passive.range_radius']===1&&bomb['Passive.atk_scale']===2,'UR-1 飞行敌人的参数已变化');
    }
  }
  const enemies=en.filter(e=>needed.has(e.Key)).map(enemyRecord);
  const ranges=Object.fromEntries(Object.entries(rd.table('range_table')).map(([k,x])=>[k,x.grids]));
  const meta={schema:2,model,source:'https://github.com/Kengxxiao/ArknightsGameData',commit:rev,commitDate:v.source_date,
    dataVersion:v.data_version,versionText:v.version_text,operatorCount:operators.length,stageCodes:stages.map(s=>s.code),
    downloadedAt:v.built,manifest:v.digest};
  const out={operators,stages,enemies,ranges,meta};
  validateSnapshot(out);
  for(const s of stages)if(stageModelKeys[s.id]){
    prepareStage(out,s.code);
    roster(out,s,{stage:s.code});
  }
  return out;
}
export function requestedNames(q){
  return [...new Set([...(q.allow??[]),...(q.required??[]),...(q.exclude??[]),...Object.keys(q.training??{})])];
}
export function exportRuntime(db,ref,dir=join(project,'data')){
  const out=makeRuntime(db,ref,undefined,{keepExample:true});
  const {meta,...snap}=out;
  const files=Object.entries(snap).map(([name,v])=>[name+'.json',JSON.stringify(v,null,2)+'\n']);
  meta.sha256=Object.fromEntries(files.map(([file,str])=>[file,createHash('sha256').update(str).digest('hex')]));
  files.push(['source-status.json',JSON.stringify(meta,null,2)+'\n']);
  files.push(['stage-pool.json',JSON.stringify({label:'动态回放的精简快照',adapted:adaptedStages,
    referenceOnly:['main_02-10'],notes:'由 src/stage.js 的适配表生成，完整目录使用 AI 的 stages 查询。'},null,2)+'\n']);
  mkdirSync(dir,{recursive:true});
  for(const [f,str] of files)writeFileSync(join(dir,f+'.tmp'),str);
  for(const [f] of files)renameSync(join(dir,f+'.tmp'),join(dir,f));
  return {commit:meta.commit,profiles:Object.keys(profiles).length,adapted:Object.keys(adaptedStages).length,stages:meta.stageCodes};
}
