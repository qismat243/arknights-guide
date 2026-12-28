import {oneStage,cap} from '../catalog/query.mjs';
import {version,rows,jobNames} from '../catalog/db.mjs';
import {ensure} from '../catalog/source.mjs';
import {rosterBook} from './format.mjs';
import {readBox} from './store.mjs';
import {scopeId} from './home.mjs';
import {interpret} from '../styles/parse.mjs';
import {rulesFor,styleNames,ruleId} from '../styles/rules.js';
import {dataH8,H8} from '../erebus/data.mjs';
import {fastPatriotData,PATRIOT_ID} from '../patriot/data.mjs';
import {FIRE} from '../starfire/data.mjs';
import {FROST} from '../frost/data.mjs';
import {targetIndex} from '../showcase/targets.mjs';

export const presets=[
  ['open','自由搭配','按关卡模型选择打法，允许手动技能。'],
  ['idle','摆完挂机','每人只部署一次，全程无撤退、手动技能或装置。'],
  ['relay','自忍','最多同时占一个部署位，全程无伤且不靠规避。'],
  ['ninja','忍宗','友方全程不受伤，也不能靠规避挡伤。允许普攻。'],
  ['solo','单人','只编入一名干员，后备也计入。'],
  ['single_core','单核','一名精二六星，其他干员至多三星、精一 55 级。'],
  ['maneuver','换位','至少撤退并再次部署同一人到另一格。'],
  ['snipers','全狙击','所有编队成员均为狙击干员。']
].map(([id,label,definition])=>({id,label,definition}));
const uniq=xs=>[...new Set(xs)];
const challenges={idle:'idle',solo:'solo',single_core:'single_core',relay:'relay',maneuver:'maneuver'};
const basics=['open','idle','ninja','relay','solo','single_core','maneuver','snipers'];
const teams={
  [FIRE]:[['歌蕾蒂娅',1,'X3'],['乌尔比安',2,'Y3'],['归溟幽灵鲨',3,'Y3']],
  [FROST]:[['白金',2,'X3'],['能天使',3,'Y3'],['蓝毒',1,'Y3']]
};
const specific={
  [FIRE]:{modes:['open'],note:'三名深海猎人，全地面。需要归鲨两次手动开技。'},
  [FROST]:{modes:['open','idle','ninja','snipers'],note:'白金、能天使、蓝毒同排。带模组可挂机，零模组需要两次开技。'},
  [H8]:{modes:['open','maneuver'],note:'黑蛇平民救援。支持撤退与再部署，只实现一潜和指定模组。'},
  [PATRIOT_ID]:{modes:['open','idle'],note:'深海猎人专项。后备也占编队人数。地雷版须单独选择。'},
  act47side_01:{modes:['open','idle','solo','single_core'],note:'飞行与浮空地形近似。灼燃模板有更新，先演习。'},
  act56side_01:{modes:['open','idle','solo','single_core'],note:'已适配首关梦境机制，暂不支持换位和自忍。'}
};
export function stageMenu(db,ref){
  const rev=version(db,ref),index=targetIndex(db,rev);
  return rows(db,"SELECT id,code,name,topic,mode,hash,difficulty FROM stages WHERE rev=? AND difficulty='NORMAL' AND hash IS NOT NULL",rev)
    .filter(s=>cap(s)==='approximate').map(s=>{
      const t=index.get(s.id);
      return {id:s.id,code:s.code,name:s.name,topic:s.topic,mode:s.mode,bosses:t?.bosses??[],hard:t?.hard??false,
        priority:s.id===FIRE?10:s.id===FROST?9:s.id===H8?8:s.id===PATRIOT_ID?7:t?.score??0,
        ...specific[s.id]??{modes:basics,note:'常规近似模型。使用一技能和无模组状态，支持部分手动开技。'}};
    }).sort((a,b)=>b.priority-a.priority||a.code.localeCompare(b.code,'zh',{numeric:true}));
}
function modeRequest(mode,extras={}){
  ensure(presets.some(t=>t.id===mode),'未知预设');
  const q={...extras},list=new Set((q.styles??[]).map(ruleId));
  if(q.challenge==='relay')list.add('relay');
  if(q.strict===true)list.add('idle');
  if(q.challenge==='solo')list.add('solo');
  if(mode==='idle'||mode==='relay'||mode==='solo'||mode==='ninja')list.add(mode);
  if(mode==='snipers'){
    ensure(!q.onlyClasses||q.onlyClasses.includes('SNIPER'),'与全狙击条件冲突');q.onlyClasses=['SNIPER'];
  }
  if(mode==='maneuver')q.requireMove=true;
  if(list.has('relay')){list.add('ninja');list.add('one_slot')}
  if(list.has('solo'))q.maxOperators=1;
  if(list.has('idle')){
    ensure(!q.requireMove&&!q.minRedeploys&&!['device','maneuver','rescue'].includes(q.challenge),'摆完挂机不能手动换位、救援开技或操作地雷');
    q.strict=true;
  }
  if(challenges[mode]&&q.challenge&&q.challenge!==mode){
    ensure(['idle','solo','relay'].includes(q.challenge)&&['idle','solo','relay'].includes(mode)||mode==='idle'&&q.challenge==='single_core','预设和输入的打法冲突');
  }
  if(challenges[mode])q.challenge=mode;
  if(list.has('solo')&&q.challenge!=='single_core')q.challenge='solo';
  if(list.has('relay')&&q.challenge!=='solo')q.challenge='relay';
  if(mode==='idle'&&extras.challenge==='single_core')q.challenge='single_core';
  if(list.has('idle')&&list.has('relay')){q.challenge='solo';q.maxOperators=1}
  if(q.requireMove&&!q.challenge)q.challenge='maneuver';
  ensure(!list.has(null),'有无法识别的限制');
  if(list.size)q.styles=[...list];else delete q.styles;
  return q;
}
export function clauses(stage,input=''){
  const s=input.trim();
  if(!s)return {};
  const format=/^(?:主线|普通)?([a-zA-Z]*\d*[-－]\d+)(?:[\s，,；;]|$)/.exec(s);
  if(format)ensure(format[1].replace('－','-').toUpperCase()===stage,'输入的关卡与已选关卡不同');
  const clean=s.replace(/\s*[,，;；\n]+\s*/g,'，').replace(/(最多|至多|仅限|必须带|必带|禁用|不带)\s+/g,'$1').replace(/只用我的(?:干员|人|账号|阵容)|按我的练度/g,'');
  const result=interpret((format?'':stage+'，')+clean);
  ensure(result.stage===stage,'输入的关卡与已选关卡不同');delete result.stage;
  return result;
}
function intersect(a,b,label){
  if(!a?.length)return b;
  if(!b?.length)return a;
  const xs=a.filter(x=>b.includes(x));ensure(xs.length,label+' 交集为空');return xs;
}
function merge(q,args){
  if(args.maxOperators!=null)q.maxOperators=Math.min(q.maxOperators??12,args.maxOperators);
  if(args.maxRarity!=null)q.maxRarity=Math.min(q.maxRarity??6,args.maxRarity);
  if(args.maxActions!=null)q.maxActions=Math.min(q.maxActions??360,args.maxActions);
  if(args.prefer&&args.prefer!=='auto')q.prefer=args.prefer;
  if(args.onlyClasses?.length)q.onlyClasses=intersect(q.onlyClasses,args.onlyClasses,'职业');
  const names=uniq(args.allow??[]);
  if(names.length)q.allow=intersect(q.allow,names,'可选名单');
  if(args.locked)ensure(names.length,'锁定整队前请先选择干员');
  q.required=uniq([...(q.required??[]),...(args.required??[]),...(args.locked?names:[]),...(q.noBasicBy??[]),...(q.onlySkillBy??[])]);
  q.exclude=uniq([...(q.exclude??[]),...(args.exclude??[])]);
  if(args.core){ensure(!q.core||args.core===q.core,'指定核心冲突');q.core=args.core;q.required=uniq([...q.required,args.core]);q.challenge='single_core'}
  if(args.locked){
    ensure(!q.maxOperators||names.length<=q.maxOperators,'锁定的人数超过限制');
    ensure(!q.minOperators||names.length>=q.minOperators,'锁定的人数太少');
    q.maxOperators=q.minOperators=names.length;q.bench=[];
  }
  if(args.noModules)q.noModules=true;
  if(args.noRetreat)q.noRetreat=true;
  if(args.noRng)q.styles=uniq([...(q.styles??[]),'no_rng']);
  if(args.noManual)q.styles=uniq([...(q.styles??[]),'no_manual']);
  q.maxLeaks=0;q.noDeaths=true;
  ensure(!q.required.some(n=>q.exclude.includes(n)||q.allow?.length&&!q.allow.includes(n)),'必上干员不能同时被排除');
  ensure(!q.maxOperators||q.required.length<=q.maxOperators,'必上人数超过人数上限');
  ensure(!q.requireMove||!q.noRetreat,'换位要求撤退，请检查条件');
  return q;
}
const sl=(u,i)=>u.skillLevel===7?7+(u.mastery[i-1]??0):u.skillLevel;
const use=(u,i,gear)=>({level:u.level,elite:u.elite,potential:u.potential,trust:u.trust>=100,skill:i,skillLevel:sl(u,i),module:gear});
const hasGear=(u,gear)=>gear==='none'||u.modules[gear[0]]>=+gear[1];
export function fixedTeam(code,noModules){
  const spec=teams[code];
  return spec?.map(([name,skill,gear])=>({name,skill:noModules&&name==='蓝毒'?2:skill,gear:noModules?'none':gear}));
}
export function setupRequest(db,args={}){
  const s=oneStage(db,{stage:args.stage,ref:args.ref});
  ensure(cap(s)==='approximate','该关目前仅有地图和敌人资料。请先适配机制。');
  const mode=args.preset??'open',manual=clauses(s.code,args.idea??'');
  const q=merge(modeRequest(mode,manual),args),id=s.id;
  ensure(!args.core||mode==='single_core'||mode==='open','请先选择单核预设');
  ensure(!args.locked||!q.bench?.length,'锁定出场名单时不能添加后备');
  ensure(!(s.id===FROST&&q.onlyClasses?.length&&!q.onlyClasses.includes('SNIPER')),'冰狱行动专项仅支持全狙击编队');
  ensure(!q.allow?.some(n=>n.includes(' · '))&&!q.required.some(n=>n.includes(' · ')),'请明确干员形态，当前仅能模拟原版阿米娅');
  q.stage=s.code;
  if(specific[id])ensure(specific[id].modes.includes(mode),specific[id].note);
  const styles=rulesFor(q).ids;
  const constraints={required:q.required.slice(),allow:q.allow?.slice(),exclude:q.exclude.slice(),onlyClasses:q.onlyClasses?.slice(),
    maxOperators:q.maxOperators,minOperators:q.minOperators,maxRarity:q.maxRarity,minRarity:q.minRarity,banClasses:q.banClasses?.slice(),
    maxActions:q.maxActions,styles:uniq([...styles,...(q.strict?['idle']:[])]),noRetreat:q.noRetreat,requireMove:q.requireMove,locked:!!args.locked,core:q.core};
  const local=args.source!=='example';
  const box=local?readBox(scopeId()):null;
  if(box&&args.revision!=null)ensure(box.revision===args.revision,'练度有变化，请刷新编队再算。');
  const book=rosterBook(db,s.rev),policy=local?(args.assumption??(args.approximate?'minimum':'confirmed')):'confirmed';
  ensure(['confirmed','minimum','standard','specialized'].includes(policy),'请选择可识别的练度口径');
  const borrowed=new Set();
  const owned=new Map((box?.operators??[]).map(o=>{
    if(policy==='confirmed'||o.skillLevel!=null&&o.trust!=null)return [o.id,o];
    borrowed.add(o.name);
    const low=policy==='minimum',skillLevel=o.skillLevel??(low?1:o.elite?7:4);
    // Only missing values are filled, in a per-run copy. Never change the saved record.
    const maxima=policy==='specialized'&&o.elite===2&&o.skillLevel==null;
    const mastery=maxima?book.byId.get(o.id)?.skills.map(s=>s.max)??o.mastery:o.mastery;
    return [o.id,{...o,skillLevel,mastery,trust:o.trust??(low?0:100)}];
  }));
  const needed=uniq([...q.required,...(q.allow??[]),...q.exclude,...Object.keys(q.training??{})]);
  for(const n of needed)ensure(book.byName.has(n),'不认识的干员 '+n);
  for(const n of q.required)if(local)ensure(owned.has(book.byName.get(n).id),'当前档案未拥有必上干员 '+n);
  if(args.locked&&id!==PATRIOT_ID)delete q.bench;
  ensure(!local||!q.training,'选择我的练度时不能用文字虚构练度，请改用名单或调整档案');
  const issues=[],info=[],included=[],skips=[];
  const assumptionNote=({confirmed:'仅使用已录入的数值。',minimum:'缺失的技能按 1 级、信赖按 0% 试算。',standard:'缺失的技能按精一及以上 7 级、未精英化 4 级，缺失的信赖按 100% 试算。',specialized:'缺失的技能按精二所用技能专精上限、精一 7 级、未精英化 4 级，缺失的信赖按 100% 试算。'})[policy];
  if(local&&borrowed.size)info.push(assumptionNote+' 仅本次计算生效，模组不做推测。');
  const permit=o=>o&&(!q.allow?.length||q.allow.includes(o.name))&&!q.exclude.includes(o.name)&&
    (!q.onlyClasses?.length||q.onlyClasses.includes(o.job))&&!q.banClasses?.includes(o.job)&&
    o.stars<=(q.maxRarity??6)&&o.stars>=(q.minRarity??1);
  const addIssue=(name,reason)=>issues.push({name,reason});
  const train={};
  if(id===FIRE||id===FROST){
    const idle=q.strict||q.challenge==='idle'||styles.some(k=>['idle','no_manual','after_setup'].includes(k));
    if(id===FIRE){
      ensure(!idle&&!styles.includes('ninja'),'H7-4 三地面专项需承伤且手动开技，不能按挂机或忍宗通过。');
      if(q.onlyClasses?.length)ensure(['SPECIAL','WARRIOR'].every(j=>q.onlyClasses.includes(j)),'H7-4 需要特种和近卫');
      q.faction='abyssal';q.groundOnly=true;
    }else{
      ensure(!(idle&&q.noModules),'H6-2 无模组需要手动开技');
      q.noModules=!!q.noModules||!idle;
      q.onlyClasses=['SNIPER'];
    }
    const fixed=fixedTeam(id,!!q.noModules);
    if(id===FROST)ensure(!q.faction&&!q.groundOnly,'该关不支持深海或全地面');
    ensure(!q.required.some(n=>!fixed.some(o=>o.name===n)),'必上名单超出该关的三人专项范围');
    ensure((q.maxOperators??3)>=3&&(q.minOperators??1)<=3,'该关的专项需要三人');
    for(const {name,skill,gear}of fixed){
      const op=book.byName.get(name),u=owned.get(op.id);
      if(!permit(op)){addIssue(name,'被当前限制排除');continue}
      included.push(name);
      if(!local)continue;
      if(!u){addIssue(name,'未拥有');continue}
      const flexible=id===FROST&&q.noModules;
      if(u.elite!==2||!flexible&&u.level!==op.levels[2])addIssue(name,flexible?'需要精二':'需要精二 '+op.levels[2]+' 级');
      if(u.trust==null||u.trust<100)addIssue(name,'需要确认信赖至少 100%');
      if((sl(u,skill)??0)<(flexible?7:10))addIssue(name,'需要 S'+skill+(flexible?' 至少 7 级':' 专三'));
      if(!hasGear(u,gear))addIssue(name,'需要 '+gear+' 模组'+(u.shownModule&&u.shownModule!=='none'?'，截图显示 '+u.shownModule+' 分支，等级待核':'，尚未确认'));
      train[name]=use(u,skill,gear);
    }
    if(id===FROST&&q.challenge==='idle')delete q.challenge;
    if(id===FIRE&&q.challenge==='idle')throw Error('该关需要手动开技');
  }else if(id===PATRIOT_ID||id===H8){
    const patriot=id===PATRIOT_ID;
    const pool=Object.values(patriot?fastPatriotData(db,s.rev).pool:dataH8(db,s.rev).pool);
    if(patriot){
      ensure(!q.noModules&&!q.groundOnly&&!q.faction,'当前 7-18 不支持此专项目标');
      ensure(!styles.includes('ninja')&&!styles.includes('relay'),'爱国者会造成伤害，无法通过无伤要求');
      if(q.styles?.includes('no_rng'))q.styles=q.styles.filter(k=>k!=='no_rng');
      if(q.styles?.length===0)delete q.styles;
      if(q.strict&&q.challenge==='device')throw Error('摆完挂机不能使用地雷。');
    }
    for(const u of pool){
      const op=book.byId.get(u.id),x=owned.get(u.id);if(!permit(op))continue;
      const skill=patriot&&op.name==='歌蕾蒂娅'?1:u.number;
      if(!local){included.push(op.name);continue}
      if(!x||x.elite!==2||x.trust==null||x.trust<100||sl(x,skill)<7){skips.push({name:op.name,reason:x?'需要精二、信赖 100% 和技能 7 级以上':'未拥有'});continue}
      if(!patriot&&(x.potential!==1||!hasGear(x,u.gear))){skips.push({name:op.name,reason:'当前仅建模一潜和 '+u.gear});continue}
      const gear=patriot?(Object.keys(u.modules).filter(k=>x.modules[k]).sort((a,b)=>Number(b==='Y')-Number(a==='Y')||x.modules[b]-x.modules[a]).map(k=>k+x.modules[k])[0]??'none'):u.gear;
      train[op.name]=use(x,skill,gear);included.push(op.name);
    }
    if(patriot)for(const n of ['歌蕾蒂娅','乌尔比安'])if(!included.includes(n))addIssue(n,skips.find(t=>t.name===n)?.reason??'该关两名必需干员之一被排除');
    if(!patriot)info.push('仅使用该关已适配的技能、模组及一潜面板。');
  }else{
    ensure(!q.noModules&&!q.groundOnly&&!q.faction,'普通关当前使用无模组基础形态。');
    if(q.bench?.length===0)delete q.bench;
    if(!q.maxOperators)q.maxOperators=Math.max(4,q.required.length);
    if(q.challenge==='solo')q.maxOperators=1;
    for(const op of book.book){
      if(!op.general||!permit(op))continue;
      const x=owned.get(op.id);
      if(!local){included.push(op.name);continue}
      if(!x)continue;
      if(x.skillLevel==null){skips.push({name:op.name,reason:'技能等级未知，请先补录，或开启估算'});continue}
      if(q.challenge==='single_core'&&(op.stars===6?x.elite!==2:op.stars>3||x.elite>1||x.level>55))continue;
      if(x.elite>(q.elite??2)||x.level>(q.level??90)||x.skillLevel>(q.skillLevel??7))continue;
      if(q.challenge==='relay'&&(!['SNIPER','CASTER','SUPPORT'].includes(op.job)))continue;
      if(x.trust==null){skips.push({name:op.name,reason:'信赖未知，请先补录，或开启估算'});continue}
      const tr={elite:x.elite,level:x.level,potential:x.potential,skillLevel:Math.max(1,x.skillLevel??1),mastery:x.mastery[0]??0,favor:x.trust??0};
      train[op.name]=tr;included.push(op.name);
    }
    if(local){q.elite??=2;q.level??=90;q.skillLevel??=7;info.push('常规关使用一技能，按无模组计算。请卸下模组。');

    }
    if(q.challenge==='single_core')q.elite??=2;
    if(q.challenge==='idle'&&q.prefer==='show')q.strict=true;
    if(id==='act47side_01'||id==='act56side_01'){
      if(q.styles?.every(k=>['idle','no_manual','no_devices','no_rng','solo'].includes(k)))delete q.styles;
    }
  }
  if(!included.length&&!issues.length)addIssue('可选名单','没有满足这些条件且已建模的干员');
  for(const n of q.required)if(!included.includes(n)&&!issues.some(x=>x.name===n))addIssue(n,skips.find(x=>x.name===n)?.reason??'该关没有适配此形态、练度或技能');
  if(included.length<(q.minOperators??1)&&!issues.length)addIssue('编队','可用人数不足');
  if(local)q.training=train;
  if(![FIRE,FROST,PATRIOT_ID,H8].includes(id)&&q.prefer==='show'&&q.challenge==='single_core')q.elite??=2;
  q.allow=included;
  delete q.exclude;
  const labels=uniq([mode==='open'?null:presets.find(o=>o.id===mode)?.label,...constraints.styles.map(x=>styleNames[x]),q.onlyClasses?.length===1?'全'+jobNames[q.onlyClasses[0]]:null]).filter(Boolean);
  return {stage:s,q,constraints,box,book,issues,info,skips,labels,mode,owned,policy,borrowed,assumptionNote};
}
export function prepareView(db,args={}){
  const data=setupRequest(db,args);
  const {stage,q,box,issues,info,skips,labels}=data;
  return {stage:stage.code,id:stage.id,rev:stage.rev,labels,issues,info,skips:skips.slice(0,35),available:q.allow.length,
    ready:!issues.length,revision:box?.revision,required:q.required,maxOperators:q.maxOperators,source:box?'personal':'example'};
}
