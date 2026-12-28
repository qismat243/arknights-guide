import {version,reader,row} from './db.mjs';
import {ensure,contentId} from './source.mjs';
import {dependencies,entityTypes} from './query.mjs';

function input(db,rev,kind,id){
  const rd=reader(db,rev);
  if(kind==='stage'){
    const s=row(db,'SELECT * FROM stages WHERE rev=? AND id=?',rev,id);
    if(!s)return null;
    const {fp,hash,source,details,rev:r,...entry}=s;
    const raw=s.hash?rd.level(s.level):null;
    const sections={metadata:{...entry,...JSON.parse(details)},options:raw?.options,terrain:raw?.mapData,
      routes:raw?.routes,extraRoutes:raw?.extraRoutes,waves:raw?.waves,branches:raw?.branches,
      enemyRefs:raw?.enemyDbRefs,predefines:raw?.predefines,hardPredefines:raw?.hardPredefines,
      difficultyRunes:raw?.runes,globalBuffs:raw?.globalBuffs,tilesDisallowToLocate:raw?.tilesDisallowToLocate,
      other:raw?Object.fromEntries(Object.entries(raw).filter(([k])=>!['options','mapData','routes','extraRoutes','waves','branches','enemyDbRefs',
        'predefines','hardPredefines','runes','globalBuffs','tilesDisallowToLocate'].includes(k))):null,
      dependencies:Object.fromEntries(Object.entries(dependencies(db,s).stamps).filter(([k])=>!k.startsWith('stage:')))};
    return {id:s.id,name:s.name,code:s.code,fp,hash,sections};
  }
  ensure(entityTypes.includes(kind),'无效的资料类型');
  const e=row(db,'SELECT * FROM entities WHERE rev=? AND kind=? AND id=?',rev,kind,id);
  if(!e)return null;
  const sections={};
  switch(kind){
    case 'operator':{
      const d=e.category==='form'?rd.table('char_patch_table').patchChars[id]:rd.table('character_table')[id];
      const {phases,skills,talents,potentialRanks,favorKeyFrames,...other}=d;
      const mods=JSON.parse(e.brief).modules;
      Object.assign(sections,{phases,skills,talents,potentialRanks,favorKeyFrames,other,
        linkedSkills:Object.fromEntries((skills??[]).map(s=>[s.skillId,rd.table('skill_table')[s.skillId]])),
        linkedModules:Object.fromEntries(mods.map(k=>[k,rd.table('battle_equip_table')[k]])),
        linkedRanges:Object.fromEntries(phases.map(p=>[p.rangeId,rd.table('range_table')[p.rangeId]]))});
      break;
    }
    case 'enemy':sections.levels=rd.get('levels/enemydata/enemy_database.json').enemies.find(t=>t.Key===id)?.Value;break;
    case 'skill':sections.levels=rd.table('skill_table')[id]?.levels;break;
    case 'module':sections.overview=rd.table('uniequip_table').equipDict[id];sections.stats=rd.table('battle_equip_table')[id];break;
    case 'tile':sections.terrain=rd.table('stage_table').tileInfo[id];break;
    case 'event':sections.schedule=rd.table('activity_table').basicInfo[id];break;
    case 'rogueItem':{
      const detail=e.owner==='rogue_0'?rd.table('roguelike_table').itemTable:rd.table('roguelike_topic_table').details[e.owner];
      const key=JSON.parse(e.brief).key;sections.item=detail.items?.[key];sections.buffs=detail.relics?.[key];break;
    }
  }
  return {id,name:e.name,fp:e.fp,sections};
}
const small=v=>v===undefined?{absent:true}:typeof v==='string'&&v.length>230?v.slice(0,230)+'…':v&&typeof v==='object'?{digest:contentId(v),keys:Object.keys(v).length}:v;
const union=(a,b)=>[...new Set([...Object.keys(a??{}),...Object.keys(b??{})])];
export function compare(db,{from,to,kind='stage',id,limit=30,offset=0}){
  const target=version(db,to),origin=from?version(db,from):row(db,'SELECT previous FROM changes WHERE rev=? LIMIT 1',target)?.previous;
  ensure(origin&&id,'请指定 from 和唯一 ID');
  const a=input(db,origin,kind,id),b=input(db,target,kind,id);
  ensure(a||b,'两个版本都没有此 ID');
  const info={kind,id,name:b?.name??a?.name,code:b?.code??a?.code,from:origin,to:target,
    before:a?.fp??null,after:b?.fp??null,change:!a?'added':!b?'removed':a.fp===b.fp?'unchanged':'modified'};
  if(!a||!b)return {...info,total:0,items:[],note:'仅存在于一个快照，可按该版本查询详情。'};
  const items=[],sections={};let total=0;
  function walk(l,r,path,group,depth){
    if(l===r)return;
    if(depth<14&&l&&r&&typeof l==='object'&&typeof r==='object'&&Array.isArray(l)===Array.isArray(r)){
      for(const k of union(l,r))walk(l[k],r[k],path+(Array.isArray(l)?'['+k+']':'.'+k),group,depth+1);
      return;
    }
    if(total>=offset&&items.length<limit)items.push({path,before:small(l),after:small(r)});
    sections[group]=(sections[group]??0)+1;total++;
  }
  for(const group of union(a.sections,b.sections))walk(a.sections[group],b.sections[group],group,group,0);
  if(info.change==='unchanged'&&total)info.change='dependency';
  return {...info,sections,total,offset,items,note:'按结构比较。数组按下标对齐，新增、排序变化和默认字段也会形成差异，需结合难度和机制判断影响。'};
}
