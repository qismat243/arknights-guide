import {ruleId,rulesFor,styleNames} from './rules.js';
import {parseRequest,parseCount as integer} from '../src/request.js';
const jobs={狙击:'SNIPER',近卫:'WARRIOR',重装:'TANK',术师:'CASTER',医疗:'MEDIC',先锋:'PIONEER',特种:'SPECIAL',辅助:'SUPPORT'};
export function interpret(text){
  const rest=[],styles=new Set(),extra={},marks={};
  const set=(k,v)=>{if(extra[k]!=null&&JSON.stringify(extra[k])!==JSON.stringify(v))throw Error('重复或冲突的条件 '+k);extra[k]=v;};
  for(const clause of text.trim().replace(/[。！]$/,'').split(/[，,；;\n]+/u).map(t=>t.trim().replace(/\s+/g,'')).filter(Boolean)){
    let m,k;
    if(['全地面','纯地面','只用地面','禁高台','不下高台'].includes(clause)){set('groundOnly',true);continue;}
    if(['深海猎人','纯深海','全深海猎人','深海队','纯深海猎人','海队'].includes(clause)){set('faction','abyssal');continue;}
    if(['无后备','不带挂件','不带后备'].includes(clause)){set('bench',[]);continue;}
    if(['单人自忍','自忍单人'].includes(clause)){rest.push('单人');styles.add('relay');continue;}
    if(['无模组','不带模组','零模组','禁模组','禁止模组'].includes(clause)){set('noModules',true);continue;}
    if(['同排','同排忍宗','三步','开服三速射手','三速射手','全速射手'].includes(clause)){
      if(clause==='三步')set('maxActions',3);
      else{
        marks.lineChallenge=true;
        if(clause==='同排忍宗')styles.add('ninja');
        if(clause.includes('速射手'))set('onlyClasses',['SNIPER']);
      }
      continue;
    }
    if(['全狙','纯狙','全狙队','狙队','纯狙队'].includes(clause)){set('onlyClasses',['SNIPER']);continue;}
    if(['自忍','自忍流','自忍接力','自闭忍宗'].includes(clause)){styles.add('relay');continue;}
    if(['单人','挂机','摆完挂机','严格挂机','禁用医疗','禁用地雷','禁止再部署'].includes(clause)){rest.push(clause);continue;}
    if(['只开技能不普攻','只用技能不要普攻','只用技能不普攻','只放技能不普攻'].includes(clause)){styles.add('no_basics');styles.add('skills_only');continue;}
    if((k=ruleId(clause)))styles.add(k);
    else if((m=clause.match(/^(?:只用|纯|仅限|全)?(先锋|近卫|重装|狙击|术师|医疗|特种|辅助)(?:队|组|干员|流)?$/)))set('onlyClasses',[jobs[m[1]]]);
    else if((m=clause.match(/^(?:只用|限定|仅限)?([一二三四五六1-6])星(?:队|组)$/))){marks.maxRarity=integer(m[1]);marks.minRarity=marks.maxRarity;}
    else if((m=clause.match(/^(?:全程|场上)?(?:同时)?(?:最多|至多)([零一二三四五六七八九十两0-9]+)(个?部署位|个?格子?|次操作|步|星总星数)$/))){
      const key=m[2].includes('部署位')?'maxSlots':m[2].includes('格')?'maxTiles':m[2].includes('星')?'maxStars':'maxActions';
      set(key,integer(m[1]));
    }else if((m=clause.match(/^(?:只用|限定|只许|只站|只能用)([A-Z][1-9]\d?(?:[、/+][A-Z][1-9]\d?)*)$/i)))set('onlyCells',m[1].toUpperCase().split(/[、/+]/));
    else if((m=clause.match(/^总星数(?:最多|上限|不超过)?([0-9]+)(?:星)?$/)))set('maxStars',+m[1]);
    else if((m=clause.match(/^([0-9]+)秒内(?:打完|通关|结束)$/)))set('maxTime',+m[1]);
    else if((m=clause.match(/^(.+?)(?:全程)?(?:禁普攻|禁止普攻|零普攻|无普攻|不能普攻|不普攻|不许普攻)$/)))(extra.noBasicBy??=[]).push(...m[1].split(/[、/+]/));
    else if((m=clause.match(/^(.+?)(?:只用技能|仅技能伤害)$/)))(extra.onlySkillBy??=[]).push(...m[1].split(/[、/+]/));
    else if(/^(解手流?|最少操作|少操作优先)$/.test(clause))set('objective','few_actions');
    else if(/^(竞速|速刷|通关时间优先)$/.test(clause))set('objective','fast_clear');
    else if(/^(压星|总星数优先)$/.test(clause))set('objective','low_stars');
    else if(clause==='压人')rest.push('少人优先');
    else if(clause==='不吃治疗'||clause==='禁止治疗')styles.add('no_heals');
    else if(clause==='孤岛自闭忍宗')styles.add('island_ninja');
    else if(clause==='精二1级'||clause==='精一1级')rest.push(clause);
    else if(clause==='无精英1级')rest.push('精零1级');
    else rest.push(clause);
  }
  const q=parseRequest(rest.join('，'));
  if(extra.noModules&&!['H6-2','H7-4'].includes(q.stage))throw Error('零模组专项仅接入 H6-2、H7-4');
  if(marks.lineChallenge){
    if(q.stage!=='H6-2')throw Error('同排与速射手专项仅接入 H6-2');
    delete marks.lineChallenge;
  }
  for(const [k,v] of Object.entries(marks)){
    if(q[k]!=null&&q[k]!==v)throw Error('星级限制冲突');
    q[k]=v;
  }
  if(styles.has('idle')){q.strict=true;styles.delete('idle');}
  if(styles.size)extra.styles=[...styles];
  if(styles.size===1&&styles.has('relay')&&!q.challenge&&!q.strict&&!Object.keys(extra).some(k=>k!=='styles')){
    delete extra.styles;q.challenge='relay';
  }
  const result={...q,...extra};
  if(result.strict&&result.challenge==='device')throw Error('摆完挂机与手动装置冲突');
  rulesFor(result);return result;
}
export function normalizeStyles(input){
  const r=rulesFor(input),q={...input};
  if(input.styles)q.styles=[...new Set(input.styles.map(ruleId))];
  q.required=r.required;
  if(r.ids.includes('solo'))q.maxOperators=1;
  if(r.ids.includes('idle'))q.strict=true;
  if(r.ids.includes('no_medic'))q.banClasses=[...new Set([...(q.banClasses??[]),'MEDIC'])];
  return q;
}
export function stylePlan(q){
  const r=rulesFor(q),ids=r.ids;
  const special=ids.includes('no_a_team')||ids.includes('fast_only')||ids.includes('one_second')||
    ids.includes('no_basics')||ids.includes('skills_only')||ids.includes('one_hit');
  const relay=ids.includes('one_slot')||r.slots===1||r.cells===1;
  return {labels:ids.map(k=>styleNames[k]),special,relay,r};
}
