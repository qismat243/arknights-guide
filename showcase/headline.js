// Only team composition, training and full-run rules can establish a topic.
// There is intentionally no input for bursts, late kills or input density.
export const topicVersion='challenge/1';
export const classLabel={SNIPER:'狙击',TANK:'重装',CASTER:'术师',MEDIC:'医疗',WARRIOR:'近卫',PIONEER:'先锋',SPECIAL:'特种',SUPPORT:'辅助'};
const labels={solo:'单人',few:'少人',relay:'自忍',one_slot:'自闭',ninja:'忍宗',island_ninja:'孤岛忍宗',island:'孤岛',
  profession:'单职业',low_stars:'低星队',no_a_team:'无A组',fast_only:'快活队',no_basics:'全队零普攻',skills_only:'仅技能伤害',
  one_second:'一秒流',one_hit:'一刀流',single_core:'单核'};
const known=['island_ninja','relay','island','ninja','one_slot','no_a_team','fast_only','one_second','one_hit','no_basics','skills_only'];
const digits=['零','单','双','三','四','五','六','七','八','九','十','十一','十二'];
export function countLabel(n){return (digits[n]??String(n))+'人';}
const measured=(audit,key)=>audit?.complete===true&&audit?.matched?.includes(labels[key]);

export function classifyTeam({stage,team,bench=[],audit,complete=true,singleCore=false,fewMax=2}){
  const members=new Map();
  for(const o of [...team,...bench]){
    if(!o?.name)return {ok:false,reason:'缺少出战或后备名单',topics:[],title:null};
    if(!members.has(o.name))members.set(o.name,o);
  }
  const unique=[...members.values()],n=unique.length,classes=[...new Set(unique.map(o=>o.job))];
  const singleJob=classes.length===1&&classLabel[classes[0]];
  const stars=unique.map(u=>u.stars);
  const top=stars.every(v=>Number.isInteger(v)&&v>0&&v<=6)?Math.max(...stars):null;
  const topics=[],push=(id,label=labels[id])=>topics.push({id,label});
  if(!complete||!team.length)return {ok:false,reason:'数值未通过或未完成',topics,title:null};
  if(n===1)push('solo');
  else if(n<=fewMax)push('few',countLabel(n));
  // A request may restrict the team but cannot certify observed events.
  if(!bench.length)for(const k of known){
    if(!measured(audit,k))continue;
    if(k==='island_ninja'&&!(measured(audit,'ninja')&&measured(audit,'island')))continue;
    if(k==='relay'&&!(measured(audit,'ninja')&&measured(audit,'one_slot')))continue;
    push(k);
  }
  if(singleJob&&n>1)push('profession','全'+singleJob);
  if(top!==null&&top<=4)push('low_stars',top+'星及以下');
  if(singleCore&&n>1&&stars.filter(x=>x===6).length===1&&stars.every(x=>x===6||x<=4))push('single_core');
  const main=topics.find(t=>!['solo','few'].includes(t.id));
  const qualifier=topics.find(t=>t.id==='profession'&&t!==main);
  const title=topics.length?[stage,countLabel(n),qualifier?.label,main?.label].filter(Boolean).join(' · '):null;
  return {ok:!!title,stage,people:n,classes,stars:top,fewMax,topics,title,
    reason:title?null:'没有通过人数、职业或全程自限筛选。单个干员的出手次数和局部操作不能补足主题。'};
}

// Preserve the best size independently for each challenge. No secondary
// score can erase a smaller team within the same challenge.
export function topicLeaders(entries){
  const best=new Map();
  for(const a of entries){
    if(!a.headline?.ok)continue;
    for(const t of a.headline.topics){
      const k=a.headline.stage+'|'+(['few','solo'].includes(t.id)?'few':t.id+'|'+t.label);
      if(!best.has(k)||best.get(k).people>a.headline.people)best.set(k,{people:a.headline.people,batch:[]});
      if(best.get(k).people===a.headline.people)best.get(k).batch.push(a);
    }
  }
  return [...new Set([...best.values()].flatMap(o=>o.batch))];
}
