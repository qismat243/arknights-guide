import {ensure} from '../catalog/source.mjs';
import {assessLibrary,compareCards,leaders} from './catalog.mjs';
import {allRules,ruleId,styleNames} from '../styles/rules.js';
import {classLabel} from './headline.js';
const named={few:'少人',profession:'单职业',no_modules:'零模组',无模组:'零模组',low_stars:'低星队',single_core:'单核',
  abyssal:'深海猎人',ground:'全地面',纯深海:'深海猎人',boss:'首领战',高难首领:'高难首领',boss_fight:'首领战',boss_only:'首领战'};
const words=new Set([...Object.values(named),...Object.values(classLabel).map(s=>'全'+s),...allRules.map(o=>o.name),
  '高难','绝境作战','手动开技','换位','再部署','无后备','同排','平民无伤','关卡装置','少人','双人','三人','四人']);
function resolveTopic(t){
  const v=named[t]??styleNames[ruleId(t)]??t;
  ensure(words.has(v),'未识别的选题 '+t);
  return v;
}
export function shortlist(db,args={}){
  const requested=(args.topics??[]).map(resolveTopic);
  const {items,errors,ref}=assessLibrary(db,args);
  const stats={considered:items.length,failedTrial:0,unverified:0,noHeadline:0,unmatched:0,randomUnknown:0,hidden:0,eligible:0,finalists:0,rendered:0};
  const entries=[];
  for(const c of items){
    if(c.shelf.hidden){stats.hidden++;continue;}
    if(c.playtest==='failed'){stats.failedTrial++;continue;}
    if(c.stale||c.playtest==='inconclusive'||!c.evidence){stats.unverified++;continue;}
    if(!c.headline.ok){stats.noHeadline++;continue;}
    if(!requested.every(t=>c.kinds.includes(t)||c.target?.type===t)||args.job&&(c.headline.classes.length!==1||c.headline.classes[0]!==args.job)){
      stats.unmatched++;continue;
    }
    if((args.noRng??true)&&!c.evidence.noRng){stats.randomUnknown++;continue;}
    if(!c.canFeature&&!args.stage&&!(args.noRng===false&&c.reason==='模型尚未排除随机依赖')){stats.noHeadline++;continue;}
    entries.push({...c,canFeature:true});
  }
  stats.eligible=entries.length;
  const pool=leaders(entries).sort(compareCards);
  stats.finalists=pool.length;
  const c=pool[0];
  const winner=c?{id:c.id,revision:c.revision,ref:c.ref,stageId:c.stageId,title:c.headline.title,headline:c.headline,team:c.operators,
    evidence:c.evidence,needsReview:c.needsReview,basePass:c.evidence.checks[0]===c.evidence.checks[1]&&c.evidence.grid[0]===c.evidence.grid[1],
    prior:c.policies,rendered:false}:null;
  return {state:winner?(winner.needsReview?'fragile':'candidate'):stats.randomUnknown?'no_verified':items.length?'no_headline':'not_found',
    ref,stats,winner,scope:args.stage??'优先高难首领，其次高难关与其他首领，普通教学关不参加',rendered:false,errors,
    note:'按复算记录筛选，默认排除已反馈失败及随机依赖未核实的方案。已公开人数只作比较，不代表纪录。'};
}
