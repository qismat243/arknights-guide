import {existsSync,readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';

// Keep published test failures visible even on fast lookups. Never transfer
// results across data builds, model revisions, potential levels or clocks.
const reports=new Map();
export function knownStress(d,plan){
  const path=new URL(d.noModules?'../results/H6-2-classic-audit.json':'../results/H6-2-audit.json',import.meta.url);
  if(!reports.has(path.href))reports.set(path.href,existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null);
  const report=reports.get(path.href);
  if(!report||report.ref!==d.rev||report.model!==d.model||report.scene!==d.digest||
      !isDeepStrictEqual(report.plan,plan))return null;
  const a=report.checks.holdout;
  if(a.total!==a.held+a.failed.length||a.total<1)throw Error('已发布的额外检查计数不一致');
  return {seed:a.seed,total:a.total,held:a.held,misses:a.failed.map(x=>x.firstLeak?.i)};
}
export const lostCases=s=>!!s&&s.held<s.total;
