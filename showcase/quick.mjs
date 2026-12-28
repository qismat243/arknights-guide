// Only explicit "show" requests opt in. Plain tactical requests still
// solve the stated problem, even when it would not make a good feature.
import {classifyTeam} from './headline.js';
import {topicPolicy} from './entry.mjs';

export function makeShowGate(s,q,data){
  const fewMax=topicPolicy(s.id).fewMax;
  const log={tested:0,noHeadline:0,randomUnknown:0,passed:0};
  const member=o=>o.job?o:data.pool?.[o.name]??{name:o.name,job:o.profession,stars:o.rarity};
  const gate=(z,plan,bench=[])=>{
    const audit=z.style;
    const team=audit?.stints??plan.map(member);
    const headline=classifyTeam({stage:s.code,team,bench:bench.map(member),audit,fewMax,
      singleCore:q.challenge==='single_core',complete:z.eligible??z.perfect});
    log.tested++;
    if(!headline.ok){log.noHeadline++;return false;}
    if(!audit?.matched?.includes('不靠随机')){log.randomUnknown++;return false;}
    z.showHeadline=headline;
    log.passed++;
    return true;
  };
  function finish(out){
    const search={...out.search,topics:log};
    if(!out.solutions.length){
      if(log.tested&&!log.passed){
        const unknown=log.randomUnknown>0;
        const note=unknown?'有整局看点，但当前模型不能确认无随机依赖。':'没有候选满足人数、职业或全程自限要求。单次操作无法补足整局主题。';
        return {...out,search,state:unknown?'no_verified':'no_headline',rendered:false,note,warning:note};
      }
      return {...out,search};
    }
    if(!out.solutions.every(x=>x.headline?.ok))throw Error('发现未通过选题检查的方案');
    return {...out,search,rendered:!!out.replay};
  }
  return {gate,finish};
}
