import {rulesFor,usingStyles} from '../styles/rules.js';
import {ensure} from '../catalog/source.mjs';

export function settingsH(d,request){
  ensure(!request.challenge||request.challenge==='rescue','本专项仅支持 H8-4 平民无伤');
  ensure(!request.strict&&!request.core&&!request.supportStars&&!request.devices&&!request.maxDevices&&!request.bench,
    'H8-4 需要手动开技，暂不支持装置、单核或只编队不部署的条件');
  const q={stage:'H8-4',challenge:'rescue',maxOperators:6,minOperators:1,maxLeaks:0,noDeaths:true,elite:2,level:90,
    skillLevel:10,trust:true,prefer:'show',...request};
  if(usingStyles(q))q.required=rulesFor(q).required;
  ensure(q.stage===d.code&&(q.maxLeaks??0)===0&&q.noDeaths&&q.elite===2&&q.trust&&q.skillLevel>=7&&q.allowManualEquipped!==false,
    '本专项仅实现精二、满信赖属性、技能 7 级至专三，要求零漏怪、零倒下、全体平民无伤');
  ensure(q.maxOperators>=q.minOperators,'编队人数范围相互冲突');
  const min=Math.max(q.minRedeploys??0,q.requireMove?1:0),max=q.noRetreat?0:q.maxRedeploys??35;
  ensure(min<=max,'撤退或再部署次数限制冲突');
  ensure((q.minRarity??1)<=(q.maxRarity??6),'星级范围相互冲突');
  const pool=Object.values(d.pool);
  for(const k of ['required','allow','exclude','banClasses']){
    const names=q[k]??[];
    ensure(new Set(names).size===names.length,k+' 存在重复项');
    if(k==='banClasses')for(const job of names)ensure(['SNIPER','CASTER','MEDIC','SPECIAL','PIONEER','SUPPORT','WARRIOR','TANK'].includes(job),'未知职业 '+job);
  }
  for(const name of [...(q.required??[]),...Object.keys(q.training??{})]){
    const u=pool.find(o=>o.name===name);
    ensure(u,'H8-4 专项未实现 '+name);
    const t=q.training?.[name]??{};
    ensure((t.potential??1)===1&&(t.trust??true)&&(t.elite??2)===2&&(t.module??u.gear)===u.gear&&((t.skill??u.number)===u.number||u.extra&&t.skill===u.extra.number),
      '尚未实现该潜能、信赖或技能模组组合 '+name);
    ensure((t.level??1)<=Math.min(q.level,u.limit)&&(t.skillLevel??7)>=7&&(t.skillLevel??7)<=q.skillLevel,'指名练度超出限制 '+name);
    if(q.required?.includes(name))ensure(!q.exclude?.includes(name)&&(!q.allow?.length||q.allow.includes(name))&&!q.banClasses?.includes(u.job),'必带与禁用有冲突 '+name);
  }
  ensure((q.required?.length??0)<=q.maxOperators,'必带人数超过上限');
  return q;
}
export function planH(input){
  return input.map(({retreatAt,skillAt,...p})=>{
    ensure(retreatAt==null||!p.retire,'撤退条件重复');
    ensure(skillAt==null||!p.casts,'开技条件重复');
    if(retreatAt!=null)p.retire={after:'start',at:retreatAt};
    p.casts??=skillAt!=null?[{after:'start',at:skillAt}]:[];
    return p;
  });
}
