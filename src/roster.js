import {styleKeys,rulesFor,usingStyles} from '../styles/rules.js';
// Deliberately small allowlist. Timed casts are opt-in for relay challenges.
export const profiles={
  '克洛丝':'strike','安德切尔':'base','芬':'charge','玫兰莎':'base','香草':'base',
  '史都华德':'strike','安赛尔':'medic','芙蓉':'medic','米格鲁':'base','卡缇':'base',
  '黑角':'base','巡林者':'base','夜刀':'base','杜林':'base','泡普卡':'multi',
  '斑点':'base','月见夜':'lord','翎羽':'charger','炎熔':'splash','12F':'splash',
  '杰西卡':'strike','能天使':'strike','蛇屠箱':'base','角峰':'base','星熊':'base',
  '阿米娅':'base','红豆':'charger','讯使':'charge','德克萨斯':'charge','清道夫':'charge',
  '银灰':'lordStrike','古米':'food','塞雷娅':'food','临光':'food','流星':'armor',
  '远山':'splash','推进之王':'charge','赫默':'medic','凛冬':'charge','艾雅法拉':'base',
  '白金':'base','红云':'base','夜烟':'base','缠丸':'base','泡泡':'base','坚雷':'base','闪灵':'medic','苏苏洛':'medic',
  '白雪':'splash','空爆':'splash','煌':'multiStrike','暴行':'multiStrike','山':'dualStrike','蓝毒':'dualStrike',
  '陨星':'splashStrike','寒芒克洛丝':'base','白面鸮':'medic','调香师':'medic','夜莺':'medic','棘刺':'lord'
};
const expect=(x,m)=>{if(!x)throw Error(m);};
const integer=(x,a,b,name)=>expect(Number.isInteger(x)&&x>=a&&x<=b,name+' 应为 '+a+' 到 '+b+' 的整数');
const checkKeys=(x,keys)=>{for(const k of Object.keys(x))expect(keys.includes(k),'无法识别的约束 '+k);};
export function training(o,{elite=1,level=40,skillLevel=7,mastery=0}={}){
  integer(elite,0,2,'精英阶段');integer(level,1,90,'等级');integer(skillLevel,1,7,'技能等级');
  const e=Math.min(elite,o.phases.length-1),p=o.phases[e];
  level=Math.min(level,p.maxLevel);
  const hi=p.attributes.find(a=>a.level>=level)??p.attributes.at(-1);
  const lo=p.attributes.filter(a=>a.level<=level).at(-1)??hi;
  const fraction=hi.level===lo.level?0:(level-lo.level)/(hi.level-lo.level);
  const calc=k=>Math.round(lo[k]+(hi[k]-lo[k])*fraction);
  let atk=calc('atk'),hp=calc('maxHp'),def=calc('def'),cost=calc('cost'),speed=calc('attackSpeed');
  const talents=o.talents.map(ts=>ts.filter(t=>e>t.phase||e===t.phase&&level>=t.level).at(-1)?.params??{});
  const t=talents[0]??{};
  // Use the active talent tier. Random stat choice and random recipient
  // are not expressed by a probability key in the CN blackboard.
  const activeTalents=o.talents.map(ts=>ts.findLast(v=>e>v.phase||e===v.phase&&level>=v.level)).filter(Boolean);
  const blessing=activeTalents.some(t=>t.name==='天使的祝福');
  const otherRandom=activeTalents.some(a=>a.name==='占卜'||
    Object.keys(a.params).some(k=>/prob|dodge|random|chance|evasion|sp_min/.test(k)));
  const randomTalent=blessing||otherRandom;
  if(['芬','凛冬','空爆'].includes(o.name))cost+=t.cost??0;
  if(['克洛丝','能天使','安德切尔','杰西卡'].includes(o.name))speed+=t.attack_speed??0;
  if(['米格鲁','黑角','蛇屠箱'].includes(o.name))def=Math.floor(def*(1+(t.def??0)));
  if(['卡缇','黑角','泡普卡'].includes(o.name))hp=Math.floor(hp*(1+(t.max_hp??0)));
  if(['史都华德','香草','芙蓉','玫兰莎','翎羽','泡普卡','银灰','推进之王','艾雅法拉'].includes(o.name))atk=Math.floor(atk*(1+(t.atk??0)));
  const first=o.skills[0];
  const sl=first?Math.min(skillLevel+(e===2&&skillLevel===7?mastery:0),e===0?4:e===1?7:10,first.levels.length):0;
  const skill=first?{id:first.id,name:first.name,type:first.type,level:sl,...first.levels[sl-1]}:null;
  const kind=profiles[o.name];
  expect(kind,'未建模该干员 '+o.name);
  if(['strike','lordStrike','armor','multiStrike','dualStrike','splashStrike'].includes(kind))expect(skill?.type==='AUTO'&&skill.recovery==='INCREASE_WHEN_ATTACK'&&skill.params.atk_scale>0&&skill.sp>0,o.name+' 一技能变更');
  else if(kind==='charge')expect(skill?.type==='AUTO'&&skill.recovery==='INCREASE_WITH_TIME'&&skill.params.cost>0&&skill.sp>0,o.name+' 一技能变更');
  else if(kind==='food')expect(skill?.type==='AUTO'&&skill.recovery==='INCREASE_WITH_TIME'&&skill.params.heal_scale>0&&skill.sp>0,o.name+' 一技能变更');
  else expect(!skill||skill.type==='MANUAL',o.name+' 未建模的非手动技能');
  return {
    name:o.name,id:o.id,profession:o.profession,position:o.position,rarity:o.rarity,kind,randomTalent,blessingOnly:blessing&&!otherRandom,
    ...(o.profileStats?{profileStats:o.profileStats}:{}),
    antiAir:['SNIPER','CASTER'].includes(o.profession)||['lord','lordStrike'].includes(kind),
    flyingFirst:o.subProfession==='fastshot',airScale:['巡林者','流星'].includes(o.name)?t.atk_scale??1:1,
    healCount:o.subProfession==='ringhealer'?3:1,res:calc('magicResistance'),
    elite:e,level,respawnTime:calc('respawnTime'),rangeId:p.rangeId,airBlock:calc('blockCnt'),stats:{atk,hp,def,cost,block:o.position==='MELEE'?calc('blockCnt'):0,
      interval:lo.baseAttackTime*100/speed,arts:o.profession==='CASTER'},skill,
    armored:o.name==='史都华德'&&e>0, prefersRanged:o.name==='安德切尔'&&e>0,
    dpBonus:o.name==='德克萨斯'?t.cost??0:0,initialBoost:o.name==='炎熔'?t.sp??0:0
  };
}
export function roster(db,s,request){
  checkKeys(request,['stage','maxOperators','minOperators','maxRarity','maxLeaks','required','allow','exclude','elite','level',
    'skillLevel','training','allowManualEquipped','finishBy','maxCost','noDeaths','prefer','strict','minRarity','banClasses','label','challenge','core','supportStars','minRedeploys','maxRedeploys','requireMove','noRetreat',...styleKeys]);
  const style=usingStyles(request)?rulesFor(request):null;
  if(style)request={...request,required:style.required,maxOperators:Math.min(request.maxOperators??4,style.limit)};
  const maneuver=request.challenge==='maneuver'||!request.challenge&&(request.requireMove||request.minRedeploys!=null||request.strict===false||request.prefer==='show'&&!request.strict&&!request.noRetreat);
  const relay=request.challenge==='relay',solo=request.challenge==='solo',core=request.challenge==='single_core';
  expect(!request.challenge||relay||maneuver||solo||core||request.challenge==='idle','未知挑战类型');
  expect(core||!(request.core||request.supportStars),'核心和辅助星级条件仅适用于单核');
  if(maneuver)expect(!s.dream&&!s.sky&&request.strict!==true,'本模式不兼容严格挂机或未适配的活动特性');
  if(relay||maneuver){
    expect(!request.noRetreat,'该挑战允许手动操作，需取消禁止撤退或切换到无撤退方案');
    integer(request.minRedeploys??0,0,35,'再部署下限');integer(request.maxRedeploys??35,0,35,'再部署上限');
    expect(Math.max(request.requireMove?1:0,request.minRedeploys??0)<=(request.maxRedeploys??35),'再部署次数相互冲突');
  }else expect(!(request.minRedeploys>0||request.requireMove),'换位与当前挑战条件冲突');
  if(relay)expect(!s.dream&&!s.sky&&request.strict!==true&&request.noDeaths!==false,'自忍接力需要换人且全程无伤，不适用挂机或特殊活动机制');
  const q={stage:s.code,elite:1,level:40,skillLevel:7,maxOperators:Math.min(4,s.options.characterLimit),
    minOperators:1,required:[],exclude:[],allow:[],banClasses:[],maxRarity:6,minRarity:1,maxLeaks:0,noDeaths:true,
    allowManualEquipped:true,strict:!relay&&!maneuver,prefer:'safe',finishBy:180,maxCost:999,training:{},
    ...(maneuver?{challenge:'maneuver',elite:2,level:60,prefer:'show'}:solo||core?{elite:2,level:60,prefer:'few'}:relay?{elite:2,level:60,prefer:'show'}:{}),...request};
  if(solo){expect(q.maxOperators>=1,'单人要求一位干员');q.maxOperators=1;}
  if(core||relay&&q.maxOperators!==1)q.minOperators=Math.max(q.minOperators,2);
  if(core){
    integer(q.supportStars??3,1,4,'辅助星级上限');
    expect(q.elite===2,'单核默认要求一位精二六星');
    if(q.core&&!q.required.includes(q.core))q.required=[...q.required,q.core];
    if(q.core)expect(db.operators.some(o=>o.name===q.core&&o.rarity===6),'指定核心必须为六星干员');
  }
  expect(q.stage===s.code,'请求关卡与数据不匹配');
  integer(q.maxOperators,1,12,'人数上限');integer(q.minOperators,1,q.maxOperators,'人数下限');
  expect(relay||q.minOperators<=s.options.characterLimit,'指定人数超过关卡部署上限');
  integer(q.minRarity,1,6,'最低星级');integer(q.maxRarity,q.minRarity,6,'星级上限');
  integer(q.elite,0,2,'精英阶段');integer(q.level,1,90,'等级');integer(q.skillLevel,1,7,'技能等级');
  integer(q.maxCost,0,999,'总费用');integer(q.finishBy,0,600,'摆完时间');
  expect(q.maxLeaks===0&&q.strict===(!relay&&!maneuver),'全程要求零漏怪，手动操作与挂机模式不能同时开启');
  expect(typeof q.noDeaths==='boolean'&&typeof q.allowManualEquipped==='boolean','约束开关须为布尔值');
  expect(['few','low','early','safe','show'].includes(q.prefer),'未知目标');
  expect(q.training&&typeof q.training==='object'&&!Array.isArray(q.training),'练度覆盖应按干员名填写');
  for(const [name,opt] of Object.entries(q.training)){
    expect(opt&&typeof opt==='object'&&!Array.isArray(opt),'练度覆盖无效');
    checkKeys(opt,['elite','level','skillLevel','potential','favor','mastery']);
    const base=db.operators.find(o=>o.name===name);
    if(opt.potential!=null||opt.favor!=null||opt.mastery!=null){
      expect(base?.profileStats&&base.profileStats.potential===opt.potential&&base.profileStats.favor===opt.favor&&base.profileStats.mastery===opt.mastery,'缺少个人练度对应的数据 '+name);
    }
    expect(db.operators.some(o=>o.name===name),'未知干员 '+name);
    if('level' in opt)integer(opt.level,1,90,'等级');
    if('elite' in opt)integer(opt.elite,0,2,'精英阶段');
    if('skillLevel' in opt)integer(opt.skillLevel,1,7,'技能等级');
    for(const k of ['elite','level','skillLevel']) if(k in opt&&k in request)expect(opt[k]<=q[k],name+' 练度超过本次上限 '+k);
  }
  for(const field of ['required','exclude','allow','banClasses']){
    const a=q[field];expect(Array.isArray(a)&&new Set(a).size===a.length,field+' 请使用无重复的列表');
    for(const x of a)expect(db.operators.some(o=>field==='banClasses'?o.profession===x:o.name===x),'未知干员或职业 '+x);
  }
  const ops=[],excluded=[];
  for(const o of db.operators){
    if(o.rarity>q.maxRarity||o.rarity<q.minRarity||q.banClasses.includes(o.profession)||q.exclude.includes(o.name)||q.allow.length&&!q.allow.includes(o.name))continue;
    if(style&&(style.onlyClasses.length&&!style.onlyClasses.includes(o.profession)||style.ids.includes('no_medic')&&o.profession==='MEDIC'))continue;
    if(!Object.hasOwn(profiles,o.name)){excluded.push(o.name);continue;}
    const support=core&&o.rarity!==6,opt=q.training[o.name]??{};
    if(core&&(support?o.rarity>(q.supportStars??3):q.core&&o.name!==q.core))continue;
    if(support)expect((opt.elite??1)<=1&&(opt.level??1)<=55,'单核的辅助练度至多精一55 '+o.name);
    const x=training(o,{...q,...(support?{elite:1,level:Math.min(55,q.level)}:{}),...opt});
    if(core&&!support&&x.elite!==2)continue;
    if(style){
      if(style.ids.includes('no_rng')&&x.randomTalent&&!(x.blessingOnly&&(style.slots===1||style.limit===1)))continue;
      x.styleRequest=q;
    }
    if(maneuver)x.maneuver=true;
    if(relay){
      if(x.position!=='RANGED'||x.kind==='medic')continue;
      x.relay=true;
    }
    if(!q.allowManualEquipped&&x.skill?.type==='MANUAL')continue;
    ops.push(x);
  }
  for(const n of q.required)expect(ops.some(o=>o.name===n),n+' 必带但未建模或与限制冲突');
  if(core){
    expect(ops.some(o=>o.rarity===6&&(!q.core||o.name===q.core)),'单核需要可用的精二六星核心');
    expect(ops.some(o=>o.rarity!==6),'单核需要至少一位低星辅助');
    expect(ops.filter(o=>o.rarity===6&&q.required.includes(o.name)).length<=1,'单核不能必带两名六星');
  }
  expect(q.required.length<=Math.min(q.maxOperators,relay?12:s.options.characterLimit),'必带人数超过上限');
  expect(ops.length,'筛选后没有可计算的干员'+(excluded.length?'，未建模 '+excluded.join('、'):''));
  expect(q.minOperators<=ops.length,'可用干员少于所需人数');
  return {q,ops,excluded};
}
