// Shared semantics for general combat, H8-4 and specialized event models.
// A blank measurement is unknown. Unknown is never a pass.
export const styleVersion='rules/1';
export const styleCatalog=[
  ['ninja','忍宗','全程所有友方单位不承受伤害，也不靠闪避、抵挡、护盾、无敌化解伤害。含自损、友伤、环境伤和我方召唤物。允许普攻。'],
  ['one_slot','自闭','只看同时占用的部署位，最大值为一。可换人、换格，零部署位单位按实际占位计。'],
  ['relay','自忍','同时满足自闭和忍宗。'],
  ['island','孤岛','整场只用一个部署格，允许同格换人。'],
  ['island_ninja','孤岛忍宗','一格通关且满足忍宗。'],
  ['two_tiles','双岛','整场恰好使用两个不同部署格。'],
  ['no_basics','全队零普攻','所有干员均未发起常规攻击。强化普攻、技能期间的普通攻击也计入。'],
  ['skills_only','仅技能伤害','全部对敌有效伤害来自直接技能效果或技能期间的攻击。单独的天赋、反伤和地图击杀不计技能。'],
  ['no_a_team','无A组','按编队限制，只选通常状态下不会主动攻击的干员。当前名单为三位阵法术师。'],
  ['silent','静默','没有开启或触发技能，含自动和落地技能。'],
  ['one_hit','一刀流','严格口径，每次上场最多发起一次对敌攻击或直接伤害技能，群攻按一次动作算。'],
  ['one_second','一秒流','严格口径，每次上场至撤退或战斗结束最多一秒。'],
  ['no_block','零阻挡','全程未发生阻挡事件。'],
  ['no_heals','禁治疗','无实际治疗与生命回复事件，含自疗和持续回复。'],
  ['no_medic','禁医疗','编队无医疗职业干员。允许其他职业的治疗。'],
  ['fast_only','快活队','仅限处决者分支，使用落地技能模型。'],
  ['idle','摆完挂机','本项目严格口径。每名干员只部署一次，全局不点技能、不撤退、不操作装置。自动触发与带而不开允许。'],
  ['solo','单人','按唯一干员计数，恰好一人。'],
  ['no_rng','不靠随机','排除依赖随机概率的结果。按支持的专项检查随机机会，未覆盖时不能认证。']
].map(([id,name,definition])=>({id,name,definition}));
// The original nineteen ids are kept as a separate family for older clients.
export const timingRules=[
  {id:'after_setup',name:'布阵后挂机',definition:'可在布阵期间操作。最后一次部署完成后，直到结算都没有任何手动操作。另列布阵期操作。'},
  {id:'no_manual',name:'禁手动技能',definition:'不手动开启或停止技能。可以换人和操作装置。'},
  {id:'no_devices',name:'禁装置',definition:'不手动布置或启动装置。地图固有的自动效果单列。'}
];
export const allRules=styleCatalog.concat(timingRules);
export const styleNames=Object.fromEntries(allRules.map(x=>[x.id,x.name]));
const mapNames=Object.fromEntries(allRules.flatMap(x=>[[x.name,x.id],[x.id,x.id]]));
export const aliases={
  ...mapNames,'挂机':'idle','纯挂机':'idle','严格挂机':'idle','只部署':'idle','纯摆完挂机':'idle','全程只部署':'idle','只摆人':'idle','布阵期可开技':'after_setup','摆完后不操作':'after_setup','最后部署后挂机':'after_setup','不手动开技':'no_manual','不手动开技能':'no_manual','不用手动技能':'no_manual','全程不点技能':'no_manual','不点技能':'no_manual','不点装置':'no_devices','禁止装置':'no_devices','全程无伤':'ninja','全员无伤':'ninja','自闭忍宗':'relay','自忍流':'relay','单部署位':'one_slot','一格':'island','单格':'island','孤岛自忍':'island_ninja',
  '孤忍':'island_ninja','单格自忍':'island_ninja','一格忍宗':'island_ninja','禁止普攻':'no_basics','禁普攻':'no_basics','零普攻':'no_basics',
  '全员零普攻':'no_basics','全队禁普攻':'no_basics','全队禁止普攻':'no_basics','全员禁普攻':'no_basics','全程不普攻':'no_basics','无普攻':'no_basics',
  '只用技能':'skills_only','仅用技能':'skills_only','纯技能伤害':'skills_only','只靠技能伤害':'skills_only','技能伤害限定':'skills_only',
  '无a组':'no_a_team','禁止阻挡':'no_block','不阻挡':'no_block','无阻挡':'no_block','快活':'fast_only',
  '不凹概率':'no_rng','不用凹概率':'no_rng','不赌概率':'no_rng','不赌脸':'no_rng','无随机':'no_rng'
};
export const styleKeys=['styles','maxSlots','maxTiles','minTiles','maxActions','maxStars','maxSecondsOnField','maxAttacksPerDeploy',
  'onlyClasses','noBasicBy','onlySkillBy','onlyCells','maxTime','objective'];
export function ruleId(name){
  const v=String(name).trim();
  return Object.hasOwn(aliases,v)?aliases[v]:v.endsWith('流')&&Object.hasOwn(aliases,v.slice(0,-1))?aliases[v.slice(0,-1)]:null;
}
export function rulesFor(q={}){
  const ids=new Set();
  for(const t of q.styles??[]){
    const k=ruleId(t);if(!k)throw Error('未知自限规则 '+t);
    ids.add(k);
  }
  if(q.challenge==='relay')ids.add('relay');
  if(q.challenge==='solo')ids.add('solo');
  if(ids.has('island_ninja')){ids.add('island');ids.add('ninja');}
  if(ids.has('island'))ids.add('one_slot');
  if(ids.has('relay')){ids.add('one_slot');ids.add('ninja');}
  if(ids.has('ninja')&&ids.has('one_slot'))ids.add('relay');
  if(ids.has('ninja')&&ids.has('island'))ids.add('island_ninja');
  const slots=Math.min(q.maxSlots??12,ids.has('one_slot')?1:12);
  const cells=Math.min(q.maxTiles??36,ids.has('island')?1:ids.has('two_tiles')?2:36);
  const minCells=Math.max(q.minTiles??1,ids.has('two_tiles')?2:1);
  const basic=[...new Set(q.noBasicBy??[])],skill=[...new Set(q.onlySkillBy??[])];
  const required=[...new Set([...(q.required??[]),...basic,...skill])];
  const level=q.maxOperators??12,limit=Math.min(level,ids.has('solo')?1:12);
  const has=k=>ids.has(k);
  if(minCells>cells||q.requireMove&&cells===1||required.length>limit||limit<(q.minOperators??1)||
    (q.onlyCells?.length&&new Set(q.onlyCells).size<minCells)||q.maxStars!=null&&q.maxStars<Math.max(required.length,q.minOperators??1)*(q.minRarity??1))
    throw Error('人数、格数、换位或总星数约束冲突');
  if(has('silent')&&has('skills_only')||(has('idle')||q.strict===true&&q.challenge!=='device')&&(q.minRedeploys>0||q.requireMove)||
    (has('idle')||has('no_devices')||has('after_setup'))&&(q.challenge==='device'||q.devices?.length)||
    has('fast_only')&&has('no_a_team')||required.some(n=>q.exclude?.includes(n)||q.allow?.length&&!q.allow.includes(n))||
    q.onlyClasses?.length&&q.onlyClasses.every(k=>q.banClasses?.includes(k)))throw Error('流派或干员约束冲突');
  return {ids:[...ids],slots,cells,minCells,basic,skill,required,limit,
    maxActions:q.maxActions??Infinity,maxStars:q.maxStars??Infinity,maxTime:q.maxTime??Infinity,
    attacks:Math.min(q.maxAttacksPerDeploy??Infinity,has('one_hit')?1:Infinity),
    seconds:Math.min(q.maxSecondsOnField??Infinity,has('one_second')?1:Infinity),
    onlyCells:q.onlyCells??[],onlyClasses:q.onlyClasses??[],objective:q.objective??'show'};
}
export const usingStyles=q=>styleKeys.some(k=>q[k]!=null);
// Accept only ordered, complete player inputs. Passive effects never enter
// this list. Unknown action types invalidate positive classification.
export function inputRules(actions){
  const ops=Array.isArray(actions)?actions:[];
  const kind=x=>x?.action??x?.kind;
  const deploy=x=>['deploy','redeploy'].includes(kind(x));
  const valid=Array.isArray(actions)&&ops.length>0&&ops.every((x,i)=>
    Number.isFinite(x?.at)&&x.at>=0&&(!i||ops[i-1].at<=x.at)&&
    ['deploy','redeploy','skill','stop','retreat','device','summon'].includes(kind(x))&&(!deploy(x)||typeof x.name==='string'&&!!x.name.trim()));
  const last=ops.findLastIndex(deploy),placed=ops.filter(deploy);
  const extra=ops.filter(x=>!deploy(x)),manual=ops.filter(x=>['skill','stop'].includes(kind(x)));
  const devices=ops.filter(x=>kind(x)==='device');
  const repeat=placed.length-new Set(placed.map(x=>x.name)).size;
  const after=last<0?null:ops.length-1-last;
  const first=ops.find(x=>kind(x)!=='deploy');
  return {known:valid&&last>=0,counts:{deployments:placed.length,manual:manual.length,devices:devices.length,
    retreats:ops.filter(x=>kind(x)==='retreat').length,redeployments:repeat,afterLast:after,extra:extra.length},
    lastDeploy:ops[last]?.at??null,lastInput:ops.at(-1)?.at??null,firstExtra:first??null,
    idle:valid&&last>=0?!extra.length&&!repeat&&!first:null,after_setup:valid&&last>=0?after===0:null,
    no_manual:valid&&last>=0?!manual.length:null,no_devices:valid&&last>=0?!devices.length:null};
}
// One aggregate counter may be supplied by a simulator. Additional sources
// can invalidate it. Zero needs positive coverage of both event families.
export function damageRule(r){
  const harmed=['damageEvents','selfDamage','friendlyDamage','terrainDamage','summonDamage','deviceDamage','forcedKills'];
  const prevented=['avoided','dodged','parried','shielded','invulnerableHits'];
  if([...harmed,...prevented].some(k=>r[k]>0))return false;
  if(r.damageCoverage===false||r.mitigationCoverage===false||r.unknownAllies||r.damageEvents!==0||r.avoided!==0)return null;
  return true;
}
export function styleReport(q,record){
  const r=rulesFor(q),stints=record.stints??[],who=[...new Set(stints.map(s=>s.name))];
  const units=who.map(name=>stints.find(x=>x.name===name));
  const squad=[...units,...(record.reserve??[]).filter(u=>!who.includes(u.name))];
  const sum=(key,filter=()=>true)=>{
    const a=stints.filter(filter);
    return !a.length||a.some(s=>!Number.isFinite(s[key]))?null:a.reduce((v,s)=>v+s[key],0);
  };
  const max=key=>!stints.length||stints.some(s=>!Number.isFinite(s[key]))?null:Math.max(...stints.map(s=>s[key]));
  const people=squad.length,star=squad.every(u=>Number.isInteger(u.stars))?squad.reduce((v,u)=>v+u.stars,0):null;
  const tiles=[...new Set(stints.map(s=>s.cell))],classes=[...new Set(squad.map(u=>u.job))];
  const known=record.complete===true&&stints.length>0&&squad.every(u=>typeof u.name==='string'&&u.name.length>0)&&
    !(record.leaks>0||record.remaining>0||record.casualties?.length||record.eligible===false||record.perfect===false);
  const hasJob=classes.every(j=>typeof j==='string'&&j!=='');
  const hasGrid=tiles.every(c=>typeof c==='string'&&/^[A-Z][1-9]\d*$/.test(c));
  const facts={people,stars:star,tiles,classes,peak:record.peak,actions:record.actions,seconds:record.time,deployments:stints.length,
    redeploys:stints.length-who.length,hitsTaken:record.damageEvents,mitigations:record.avoided,heals:record.heals,blocks:record.blocks,
    normalStarts:sum('basics'),skillStarts:sum('casts'),nonSkillDamage:sum('otherDamage'),skillDamage:sum('skillDamage'),
    maxAttacks:max('attacks'),longest:max('duration'),randomOpportunities:record.rolls};
  const le=(a,n)=>!Number.isFinite(a)||a<0?null:a<=n+1e-6;
  const both=(a,b)=>a===false||b===false?false:a==null||b==null?null:true;
  const named=(name,k)=>sum(k,s=>s.name===name);
  const ninja=damageRule(record),slot=le(facts.peak,1),island=hasGrid?tiles.length===1:null;
  const inputs=record.inputs?inputRules(record.inputs):null;
  const status={
    ninja,one_slot:slot,relay:both(slot,ninja),island,island_ninja:both(island,ninja),two_tiles:hasGrid?tiles.length===2:null,
    no_basics:le(facts.normalStarts,0),
    skills_only:both(le(facts.nonSkillDamage,0),both(facts.skillDamage==null?null:facts.skillDamage>0,le(record.externalKills,0))),
    no_a_team:squad.every(x=>x.noBasicTrait===true),silent:le(facts.skillStarts,0),one_hit:le(facts.maxAttacks,1),
    one_second:le(facts.longest,1),no_block:le(facts.blocks,0),no_heals:le(facts.heals,0),
    no_medic:classes.includes('MEDIC')?false:hasJob?true:null,fast_only:squad.every(x=>x.fast===true),
    idle:inputs?inputs.idle:both(le(record.nonDeploymentActions,0),facts.redeploys===0),solo:people===1,no_rng:typeof record.noRng==='boolean'?record.noRng:null
  };
  for(const k of ['after_setup','no_manual','no_devices'])if(r.ids.includes(k))status[k]=inputs?.[k]??null;
  const checks=r.ids.map(id=>({rule:id,label:styleNames[id],pass:status[id]}));
  const check=(label,pass,actual)=>checks.push({rule:'limit',label,pass,actual});
  if(q.maxSlots!=null)check('部署位上限',le(record.peak,q.maxSlots),record.peak);
  if(q.maxTiles!=null||q.minTiles!=null)check('累计不同格数',hasGrid?tiles.length<=r.cells&&tiles.length>=r.minCells:null,tiles.length);
  if(q.maxActions!=null)check('操作上限',le(record.actions,q.maxActions),record.actions);
  if(q.maxTime!=null)check('用时上限',le(record.time,q.maxTime),record.time);
  if(q.maxStars!=null)check('编队总星数',le(star,q.maxStars),star);
  if(q.maxSecondsOnField!=null)check('单次在场时长',le(facts.longest,q.maxSecondsOnField),facts.longest);
  if(q.maxAttacksPerDeploy!=null)check('单次在场攻击数',le(facts.maxAttacks,q.maxAttacksPerDeploy),facts.maxAttacks);
  if(r.onlyCells.length)check('允许的地块',hasGrid?tiles.every(t=>r.onlyCells.includes(t)):null,tiles);
  if(r.onlyClasses.length)check('职业限定',hasJob?classes.every(j=>r.onlyClasses.includes(j)):null,classes);
  for(const name of r.basic)check(name+'零普攻',who.includes(name)&&named(name,'basics')===0,named(name,'basics'));
  for(const name of r.skill)check(name+'仅技能伤害',who.includes(name)&&named(name,'otherDamage')===0&&named(name,'skillDamage')>0,named(name,'otherDamage'));
  return {version:styleVersion,complete:known,ok:known&&checks.every(c=>c.pass===true),
    matched:known?Object.keys(status).filter(k=>status[k]===true).map(k=>styleNames[k]):[],
    unknown:Object.keys(status).filter(k=>status[k]==null),facts,checks,stints};
}
export function styleGrade(report){
  if(!report?.complete)return 'unknown';
  if(report.checks.some(c=>c.pass===false))return 'failed';
  return report.ok?'matched':'unknown';
}
