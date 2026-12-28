import {readFileSync} from 'node:fs';
import {classifyTeam,topicLeaders,topicVersion} from './headline.js';
import {referenceVersion} from './novelty.mjs';
export {topicLeaders,topicVersion};
const refs=JSON.parse(readFileSync(new URL('../research/precedents.json',import.meta.url))).stages;

// A public example is a comparison point, never proof of a record.
// The user can impose a stricter cap. Existing precedents still constrain
// the label "few" when a request permits more people.
export function topicPolicy(stage,fewMax){
  const publicExamples=(refs[stage]??[]).filter(o=>o.people&&o.classOnly==null);
  const limit=publicExamples.length?Math.min(...publicExamples.map(x=>x.people)):null;
  const cap=limit==null?(fewMax??2):Math.min(fewMax??limit,limit);
  return {version:topicVersion,referenceVersion,fewMax:cap,comparison:limit,
    source:publicExamples.find(x=>x.people===limit)?.source??null};
}

export function headlineH(d,p,z,policy){
  const byName=new Map(Object.values(d.pool).map(o=>[o.name,o]));
  return classifyTeam({stage:d.code,team:p.map(a=>byName.get(a.name)),audit:z.style,
    complete:z.eligible,fewMax:policy.fewMax});
}
export function screenTitles(entries){
  const entitled=entries.filter(r=>r.headline?.ok);
  const picked=topicLeaders(entitled);
  return {picked,pass:entitled.length,rejected:entries.length-entitled.length,leaders:picked.length};
}
