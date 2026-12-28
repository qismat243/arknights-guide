import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {contentId,ensure} from '../catalog/source.mjs';
import {oneStage} from '../catalog/query.mjs';
import {buildRecord,storeRecord} from '../library/archive.mjs';
import {folder} from '../showcase/sweep.mjs';
import {topicVersion} from '../showcase/headline.js';
import {FROST} from './data.mjs';
import {sceneForTrio} from './potential.mjs';
import {knownStress,lostCases} from './evidence.mjs';
import {settingsFrost,validateFrost,externalPlan} from './checks.mjs';
import {slug,format,drawFrost,frostTags} from './planner.mjs';
import {classicVersion,classicTags,drawClassic} from './classic.mjs';

const dir=run=>{
  ensure(/^frost-[a-f0-9]{16}$/.test(run),'批次编号无效');
  return join(folder(),run);
};
const save=(path,r)=>{
  const tmp=path+'.'+randomUUID()+'.tmp';
  writeFileSync(tmp,JSON.stringify({...r,hash:contentId(r)},null,2)+'\n');renameSync(tmp,path);
};
const batchId=x=>'frost-'+contentId(x).slice(0,16);
export function readFrostBatch({run,key,profile}){
  const base=dir(run),record=join(base,'ranked.json');
  const path=existsSync(record)?record:join(base,'progress.json');
  ensure(existsSync(path),'找不到 H6-2 批次');
  const {hash,...v}=JSON.parse(readFileSync(path,'utf8'));
  ensure(v.run===run&&batchId(v.input)===run&&hash===contentId(v)&&[format,classicVersion,'frost/no-modules-2','frost/no-modules-1','frost/search-2','frost/search-1'].includes(v.input.format),'H6-2 批次摘要错误');
  ensure(!profile||v.input.options.profile===profile,'筛选模式不一致');
  if(key)ensure(v.item?.key===key,'当前批次没有该入选方案');
  if(v.item)ensure(v.item.key===slug(v.item.p),'入选方案已变化');
  return v;
}
function compact(r){
  const {item,input,...v}=r;
  const extra=item?knownStress({rev:r.ref,model:r.model,digest:r.scene,noModules:input.request?.noModules},item.plan):null;
  const needsReview=!!item&&(lostCases(extra)||['fixed','cross','frames','jitter'].some(k=>item.checks[k]?.[0]!==item.checks[k]?.[1]));
  const winner=item?{key:item.key,title:item.title,headline:item.headline,checks:item.checks,extra,needsReview,usedPreset:item.usedPreset,matchesPreset:item.matchesPreset,
    field:item.proof.throwers.map(k=>k.cell),cleared:item.kills,steps:item.actions?.length??item.steps.length,contrast:item.proof.decisive??item.proof.earlier??null,...(item.proof.finish?{finish:item.proof.finish}:{})}:null;
  return {...v,winner,recommendation:winner?'review':'none'};
}
export async function huntFrost(db,args,req){
  ensure(!args.stage||[FROST,'H6-2'].includes(args.stage),'指定关卡与 H6-2 不一致');
  ensure(!req.stage||[FROST,'H6-2'].includes(req.stage),'关卡名不一致');
  const d=sceneForTrio(db,args.ref,req);
  const fail=note=>({state:'unsupported',stage:d.code,ref:d.rev,model:d.model,rendered:false,winner:null,recommendation:'none',note});
  if(args.profile==='no_rolls')return fail('no_rolls 是 H8-4 三换位专项。H6-2 本身要求固定祝福目标。');
  let q;
  try{q=settingsFrost(d,req);}catch(e){if(e instanceof TypeError||e instanceof ReferenceError)throw e;return fail(e.message);}
  const options={budget:args.budget??12000,seed:args.seed??30169,finalists:args.finalists??12,samples:args.samples??256,
    profile:args.profile??'precision',useLibrary:args.useLibrary!==false};
  const input={format:d.noModules?classicVersion:format,topicVersion,stage:FROST,ref:d.rev,scene:d.digest,request:q,options};
  const run=batchId(input),base=dir(run),path=join(base,'ranked.json');
  if(!args.force&&existsSync(path)){
    const prior=compact(readFrostBatch({run}));
    if(options.profile!=='stable'||!prior.winner?.needsReview)return {...prior,alreadyRanked:true};
  }
  mkdirSync(base,{recursive:true});
  const meta={run,stage:d.code,input,model:d.model,ref:d.rev,request:q,scene:d.digest,rendered:false};
  const callback=(state,stats)=>save(join(base,'progress.json'),{...meta,state,stats});
  const result=await (d.noModules?drawClassic:drawFrost)(d,q,{...options,workers:args.workers},callback);
  const record={...meta,...result,note:d.noModules?'三名开服速射手全部卸模组。先筛同排忍宗，再看双线收尾和手动技能对照。仅限模拟。':'固定名单与三个自动技能。先筛同排全狙击忍宗，再比较时序。扰动测试不是实战胜率。'};
  save(path,record);return compact(record);
}
export function saveFrostBatch(db,args){
  const a=readFrostBatch(args),item=a.item;
  ensure(item&&a.state==='precision_candidate','本批次尚无合格方案');
  const d=sceneForTrio(db,a.ref,a.request),s=oneStage(db,{stage:FROST,ref:d.rev});
  ensure(a.scene===d.digest&&contentId(externalPlan(d,item.p))===contentId(item.plan),'关卡规则或操作轴已变更');
  const x=validateFrost(d,a.request,item.plan);
  ensure(x.eligible&&x.headline.ok&&x.checks.at(-1).ok,'基准复算未过');
  const tags=[...(d.noModules?classicTags:frostTags),'批量筛选'];
  if(!x.allPassed||lostCases(x.sensitivity)||item.checks.jitter[0]!==item.checks.jitter[1]||item.checks.frames[0]!==item.checks.frames[1])tags.push('需复核');
  const g=buildRecord(db,s,{title:item.title,notes:item.notes,request:a.request,tags,source:args.run+' / '+item.key,
    context:{run:a.run,checks:item.checks,control:item.proof.decisive??item.proof.earlier??null,omit:item.proof.drop,headline:item.headline}},x);
  const saved=storeRecord(g);
  return {id:saved.id,revision:saved.revision,title:g.title,duplicate:!!saved.duplicate,run:a.run,ref:a.ref,key:item.key,summary:g.summary,rendered:false};
}
