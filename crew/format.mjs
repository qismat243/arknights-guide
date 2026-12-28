import {reader,version,rows,revStats,jobNames} from '../catalog/db.mjs';
import {ensure} from '../catalog/source.mjs';
import {profiles,extraProfiles,fieldSkill} from '../src/roster.js';

const cache=new Map();
export function rosterBook(db,ref){
  const rev=version(db,ref),stamp=revStats(db,rev).digest;
  if(cache.has(stamp))return cache.get(stamp);
  const rd=reader(db,rev),chars=rd.table('character_table'),patch=rd.table('char_patch_table').patchChars,
    skills=rd.table('skill_table'),gear=rd.table('uniequip_table');
  const book=rows(db,"SELECT id,category FROM entities WHERE kind='operator' AND rev=? AND category IN ('obtainable','form') ORDER BY id",rev).map(({id,category})=>{
    const form=category==='form',o=form?patch[id]:chars[id];
    const skillsList=o.skills.map(s=>({id:s.skillId,name:skills[s.skillId]?.levels[0]?.name??'',elite:+s.unlockCond.phase.slice(-1),level:s.unlockCond.level,max:Math.max(0,(skills[s.skillId]?.levels?.length??7)-7)}));
    const modules=(gear.charEquip[id]??[]).map(k=>gear.equipDict[k]).filter(x=>x.type==='ADVANCED'&&x.typeName2)
      .map(t=>({id:t.uniEquipId,letter:t.typeName2,name:t.uniEquipName,level:t.unlockLevel}));
    return {id,name:o.name,label:o.name+(form||o.name==='阿米娅'?' · '+jobNames[o.profession]:''),form,
      job:o.profession,stars:+o.rarity.slice(-1),levels:o.phases.map(p=>p.maxLevel),skills:skillsList,modules,
      generalSkill:fieldSkill(o.name),general:!form&&(Object.hasOwn(profiles,o.name)||Object.hasOwn(extraProfiles,o.name))};
  });
  const byId=new Map(book.map(o=>[o.id,o])),byName=new Map();
  for(const o of book){byName.set(o.label,o);if(!o.form)byName.set(o.name,o)}
  const result={rev,book,byId,byName};if(cache.size>2)cache.clear();cache.set(stamp,result);
  return result;
}
const empty=x=>x==null||typeof x==='string'&&!x.trim();
const number=(v,lo,hi,label)=>{
  if(typeof v==='string')v=v.trim().replace(/^精英化?|^精|^专精|^专|^PHASE_/i,'').replace(/[%％级潜]$/,'').replace(/^[零一二三四五六七]$/,k=>'零一二三四五六七'.indexOf(k));
  const n=typeof v==='string'&&/^\d+(?:\.0+)?$/.test(v)?+v:v;
  ensure(Number.isInteger(n)&&n>=lo&&n<=hi,label+' 应为 '+lo+' 到 '+hi);
  return n;
};
const mapKeys={
  '干员名称':'name','干员名字':'name','干员代号':'name','是否持有':'owned','持有':'owned','拥有':'owned','own':'owned','拥有情况':'owned','潜能值':'potential','精英化阶段':'elite','精英阶段':'elite','干员名':'name','姓名':'name','干员':'name','干员ID':'id','干员编号':'id','是否已招募':'owned','是否拥有':'owned','招募':'owned',
  '精英化等级':'elite','精英等级':'elite','精英化':'elite','精英':'elite','等级':'level','干员等级':'level','潜能等级':'potential','潜能':'potential',
  '截图显示技能':'shownSkill','截图显示模组分支':'shownModule','技能等级':'skillLevel','通用技能等级':'skillLevel','信赖':'trust','信赖值':'trust','信赖度':'trust','信赖百分比':'trust',
  '技能一':'m1','技能二':'m2','技能三':'m3','一技能专精':'m1','二技能专精':'m2','三技能专精':'m3',
  '一技能专精等级':'m1','二技能专精等级':'m2','三技能专精等级':'m3','1技能专精等级':'m1','2技能专精等级':'m2','3技能专精等级':'m3',
  '1技能专精':'m1','2技能专精':'m2','3技能专精':'m3','专一':'m1','专二':'m2','专三':'m3','模组':'module','职业':'job'
};
const branch={X:'X',Y:'Y',D:'D',A:'A',B:'B','Χ':'X','χ':'X','γ':'Y','Γ':'Y','Δ':'D','δ':'D','α':'A','Α':'A','β':'B','Β':'B'};
function field(v){
  const k=String(v).trim().replace(/\s+/g,'');
  const mod=/^([xyabdχγδαβ])(?:分支)?模组(?:等级)?$/iu.exec(k);
  if(mod)return 'mod'+branch[mod[1].toUpperCase()];
  return Object.hasOwn(mapKeys,k)?mapKeys[k]:k;
}
export function sheetRows(data){
  const pos=data.findIndex(row=>Array.isArray(row)&&row.some(v=>['name','id','charId'].includes(field(v)))&&row.some(v=>field(v)==='level'));
  ensure(pos>=0,'找不到「干员名称、等级」表头。请使用导出的干员练度表。');
  const cols=Array.from(data[pos],v=>field(v??''));
  return data.slice(pos+1).filter(a=>a.some(v=>!empty(v))).map(a=>Object.fromEntries(cols.flatMap((k,i)=>k&&k!=='__proto__'&&!empty(a[i])?[[k,a[i]]]:[])));
}
export function csvRows(input){
  ensure(typeof input==='string'&&input.length<1500000,'表格内容过长');
  const lines=[],tab=input.slice(0,600).includes('\t'),sep=tab?'\t':',';
  let line=[],v='',inQuote=false;
  for(let i=0;i<input.length;i++){
    const c=input[i];
    if(c==='"'){if(inQuote&&input[i+1]==='"'){v+='"';i++}else inQuote=!inQuote}
    else if(!inQuote&&(c===sep||c==='\n'||c==='\r')){
      line.push(v);v='';
      if(c!==sep){if(c==='\r'&&input[i+1]==='\n')i++;lines.push(line);line=[]}
      ensure(line.length<=70&&lines.length<=1500,'表格行列过多');
    }else v+=c;
  }
  ensure(!inQuote,'CSV 引号不匹配');if(line.length||v)lines.push([...line,v]);
  return sheetRows(lines);
}
export function inputRows(data){
  if(typeof data==='string'){
    const s=data.replace(/^\uFEFF/,'').trim();
    ensure(s.length>0&&s.length<4000000,'文件为空或超过 4 MB');
    if(!/^[{\[]/.test(s))return csvRows(s);
    try{data=JSON.parse(s)}catch{throw Error('JSON 解析失败，请检查导出文件。')}
  }
  const list=Array.isArray(data)?data:data?.operators??data?.chars??data?.data?.chars??data?.own_opers??data?.details?.own_opers??data?.all_opers??data?.opers??data?.items;
  ensure(Array.isArray(list)&&list.length>0&&list.length<=1200,'需要 1 至 1200 行干员记录。请勿导入账号凭证。');
  return list;
}
const cleanSkill=(v)=>v==null||v===''||['未专精','无','-','未解锁','未开启'].includes(v)?0:v;
export function normalizeOne(catalog,raw,{assumeTrust=false,remote=false}={}){
  ensure(raw&&typeof raw==='object'&&!Array.isArray(raw),'无效干员行');
  const row=Object.fromEntries(Object.entries(raw).map(([k,v])=>[field(k),v]));
  if(['否','未招募','未获得','未拥有','未持有','false','0','no','n'].includes(String(row.owned).trim().toLowerCase()))return null;
  if(!empty(row.owned))ensure(['是','已招募','已获得','已拥有','已持有','true','1','yes','y','√'].includes(String(row.owned).trim().toLowerCase()),'是否已招募不明确');
  const id=row.charId??row.operatorId??row.id;
  const name=String(row.name??'').trim();
  const type=name==='阿米娅'&&row.job?catalog.byName.get(name+' · '+(jobNames[row.job]??row.job)):null;
  const op=id?catalog.byId.get(id):type??catalog.byName.get(name);
  ensure(op,'未识别的干员或形态，请检查干员 ID 或更新资料');
  if(id&&name)ensure([op.name,op.label].includes(name),'干员 ID 与姓名不符');
  const elite=number(row.evolvePhase??row.elite,0,op.levels.length-1,'精英阶段');
  const level=number(row.level,1,op.levels[elite],'等级');
  const potential=row.potentialRank!=null?number(row.potentialRank,0,5,'潜能序号')+1:number(row.potential,1,6,'潜能');
  const availableLevel=row.mainSkillLvl??row.skillLevel??row.skill_level;
  const skillLevel=op.skills.length?(empty(availableLevel)||availableLevel===0?null:number(availableLevel,1,elite?7:4,'技能等级')):0;
  const source=row.favorPercent??row.trustPercent??row.trust;
  const trust=empty(source)?(assumeTrust?100:null):source===true?100:source===false?0:number(source,0,200,'信赖');
  const mastery=op.skills.map((s,i)=>{
    const a=Array.isArray(row.skills)?row.skills.find(t=>(t.id??t.skillId)===s.id||t.index===i+1):null;
    const v=a?.specializeLevel??a?.mastery??row.mastery?.[i]??row['m'+(i+1)]??0;
    return number(cleanSkill(v),0,elite===2&&skillLevel===7?s.max:0,'S'+(i+1)+' 专精');
  });
  const modules={};
  const equip=(key,value)=>{
    if(empty(value)||['无','未解锁','未开启','未装备','-','none','0'].includes(String(value).trim()))return;
    const mod=op.modules.find(x=>x.id===key||x.letter===key);
    if(!mod&&remote&&/^uniequip_001_/.test(String(key)))return;
    ensure(mod,'该干员没有对应模组');
    const tier=number(value,1,3,'模组级别');
    ensure(elite===2&&level>=mod.level,'未达到模组解锁等级');
    if(trust!=null)ensure(trust>=[0,0,50,100][tier],'模组与信赖不符');
    modules[mod.letter]=tier;
  };
  for(const k of ['X','Y','D','A','B'])equip(k,row['mod'+k]);
  const list=row.equip??row.modules;
  if(Array.isArray(list)){
    for(const a of list){
      if(!a||a.locked!==false||/^uniequip_001_/.test(a.id??''))continue;
      equip(a.id,a.level);
    }
  }else if(list!=null){
    ensure(typeof list==='object','模组格式错误');
    for(const [k,v] of Object.entries(list))equip(k,v);
  }
  if(typeof row.module==='string'&&row.module&&row.module!=='none'&&row.module!=='无'){
    for(const m of row.module.trim().toUpperCase().split(/[,，、/ ]+/)){
      ensure(/^[XYDAB][1-3]$/.test(m),'模组请填写 X3、Y3 等');equip(m[0],m[1]);
    }
  }
  const reading={};
  if(!empty(row.shownModule)){
    const rawLetter=String(row.shownModule).trim();
    const letter=['none','原始','未装备','-'].includes(rawLetter)?'none':branch[rawLetter.toUpperCase()];
    ensure(letter==='none'||op.modules.some(m=>m.letter===letter),'当前显示的模组分支无效');
    reading.shownModule=letter;
  }
  if(!empty(row.shownSkill)){
    const slot=number(String(row.shownSkill).replace(/^S/i,''),1,op.skills.length,'携带技能序号');
    const skill=op.skills[slot-1];
    ensure(skill.elite<elite||skill.elite===elite&&skill.level<=level,'该技能还未解锁');
    reading.shownSkill=slot;
  }
  const fromPhoto=!empty(row['截图序号']);
  if(fromPhoto||row.observed===true)reading.observed=true;
  if(fromPhoto||row.unconfirmed===true)reading.unconfirmed=true;
  return {id:op.id,name:op.name,elite,level,potential,skillLevel,trust,mastery,modules,...reading};
}
export function parseBox(book,data,options={}){
  const rows=inputRows(data),accepted=[],skipped=[],seen=new Set();
  let absent=0;
  for(const [i,row]of rows.entries()){
    try{
      const one=normalizeOne(book,row,options);
      if(!one){absent++;continue}
      ensure(!seen.has(one.id),'同一干员出现多次，请先合并');
      seen.add(one.id);accepted.push(one);
    }catch(e){skipped.push({row:i+1,reason:e.message.length<80&&!/cannot|undefined|not a|internal|rangeerror/i.test(e.message)?e.message:'字段格式有误'});}
  }
  ensure(accepted.length,'没有可用干员。'+(skipped[0]?.reason??'列表里没有已招募的干员'));
  const unknownTrust=accepted.filter(o=>o.trust==null).length;
  return {operators:accepted.sort((a,b)=>a.id.localeCompare(b.id)),skipped,absent,unknownTrust,unknownSkills:accepted.filter(o=>o.skillLevel==null).length,ref:book.rev};
}
