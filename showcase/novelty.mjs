import {readFileSync} from 'node:fs';
const records=JSON.parse(readFileSync(new URL('../research/precedents.json',import.meta.url)));
export const referenceVersion=records.revision;

// This compares known *themes*, not the complete actions of a public
// clear. No match in the local notes is never a claim of priority.
export function assessTheme(stage,row){
  const refs=records.stages[stage]??[],impact=row.impact;
  const operators=new Set(row.p.map(o=>o.name));
  const claims=[],sources=[],variants=[];
  const add=(key)=>{const a=refs.find(t=>t.key===key);if(a)sources.push(a);};
  if(impact?.examples.some(x=>x.kind==='clock')){
    add('defense-cycle');add('early-defense');
  }
  if(operators.has('逻各斯')&&row.metrics.clears.some(n=>n>0)){
    add('projectile');
    if(row.metrics.clears.some(n=>n>=50))add('logos-core');
  }
  const record=sources.find(o=>o.people);
  if(record&&operators.size<record.people)variants.push('低于已收录示例人数，仍须查同口径纪录');
  if(impact?.axes.chain>=75)variants.push('有共享目标和去掉前招的多目标对照');
  if(impact?.axes.rescue>=75)variants.push('推迟关键动作改变战果，且提前腾出部署位的对照未救回');
  if(impact?.axes.restriction>=75&&row.metrics.used>=2)variants.push('有全局自限，需要按同流派比对');
  if(!sources.length)claims.push('现有资料没有覆盖这条思路');
  else claims.push('已收录相近思路。具体编队、练度和操作轴可能不同');
  if(impact?.oversold?.length)claims.push('有返场可以去掉，留在原格并照常开技也能过');
  if(!impact)claims.push('尚未完成观赏性对照');
  const ready=row.headline?.ok===true&&(!sources.length||variants.length>0)&&!impact?.oversold?.length;
  return {version:referenceVersion,status:ready?'review':'study_only',notes:claims,variants,sources,
    note:ready?'候选需要人工对照同关公开打法，再决定是否推荐。':'保留为研究对照，不推荐据此录制。'};
}
