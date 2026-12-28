import {readFileSync,writeFileSync,existsSync,renameSync,mkdirSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {FIRE,fireData} from './data.mjs';
import {fireSettings,validateFire,describeFire,fireTags} from './solver.mjs';
import {searchFire} from './search.mjs';
import {ensure,contentId} from '../catalog/source.mjs';
import {oneStage} from '../catalog/query.mjs';
import {folder} from '../showcase/sweep.mjs';
import {buildRecord,storeRecord} from '../library/archive.mjs';
const batchKey=x=>'fire-'+contentId(x).slice(0,16);
const store=(p,record)=>{
  const tmp=p+'.'+randomUUID()+'.tmp';
  writeFileSync(tmp,JSON.stringify({...record,hash:contentId(record)},null,2)+'\n');renameSync(tmp,p);
};
const dir=run=>{ensure(/^fire-[a-f0-9]{16}$/.test(run),'星火批次编号无效');return join(folder(),run);};
export function readFire({run,key,profile}){
  const target=dir(run);
  const path=join(target,existsSync(join(target,'ranked.json'))?'ranked.json':'progress.json');
  ensure(existsSync(path),'星火批次不存在');
  const {hash,...r}=JSON.parse(readFileSync(path,'utf8'));
  ensure(hash===contentId(r)&&batchKey(r.input)===r.run&&r.run===run,'星火批次摘要错误');
  if(profile)ensure(profile===r.input.profile,'筛选模式不同');
  if(key)ensure(key===r.item?.key,'此批次没有该候选');
  return r;
}
const compact=r=>{
  const {input,item,...info}=r;
  return {...info,winner:item?{key:item.key,headline:item.headline,title:item.title,checks:item.checks,needsReview:item.needsReview,
      actions:item.actions.length,signal:item.signal,issues:item.issues}:null,recommendation:item?'review':'none',rendered:false};
};
export async function huntFire(db,args,req){
  ensure([args.stage,req.stage].every(s=>!s||s===FIRE||s==='H7-4'),'指定关卡与星火行动不一致');
  const d=fireData(db,args.ref),profile=args.profile??'precision';
  let q;
  try{
    ensure(profile!=='no_rolls','这个历史实验仅适用 H8-4');
    ensure((args.fewMax??3)>=3,'当前专项需要三名干员，无法满足更少人数。');
    ensure(!/老干员|经典干员/.test(args.text??''),'本专项需要乌尔比安');
    q=fireSettings(d,{...req,stage:d.code});
  }catch(e){
    if(e instanceof TypeError||e instanceof ReferenceError)throw e;
    return {state:'unsupported',note:e.message,winner:null,recommendation:'none',rendered:false};
  }
  const input={format:'starfire/1',stage:FIRE,rev:d.rev,scene:d.digest,profile,request:q,
    seed:args.seed??7421,budget:Math.min(args.budget??1400,24000),samples:args.samples??96,finalists:args.finalists??6};
  const run=batchKey(input),base=dir(run),path=join(base,'ranked.json');
  if(!args.force&&existsSync(path))return {...compact(readFire({run})),alreadyRanked:true};
  mkdirSync(base,{recursive:true});
  const meta={run,input,model:d.model,ref:d.rev,stage:d.code,rendered:false};
  const v=await searchFire(d,q,{...input,workers:args.workers},(state,stats)=>store(join(base,'progress.json'),{...meta,state,stats}));
  const r={...meta,...v,note:'深海猎人三人专项，先筛全地面和两次手动操作，按爱国者受击与技能就绪复算；仅为数值候选。'};
  store(path,r);return compact(r);
}
export function saveFire(db,args){
  const r=readFire(args),v=r.item;
  ensure(v&&r.state==='precision_candidate','无可保存的入选解');
  const d=fireData(db,r.ref),s=oneStage(db,{stage:FIRE,ref:r.ref});
  ensure(r.input.scene===d.digest&&contentId({plan:v.plan,signal:v.signal}).slice(0,18)===v.key,'操作或数据已变化');
  const result=validateFire(d,v.request,v.plan);
  ensure(result.eligible&&contentId(result.main.actions)===contentId(v.actions),'复算未过');
  const g=storeRecord(buildRecord(db,s,{title:v.title,notes:describeFire(v.request),request:v.request,
    tags:[...fireTags,...(v.needsReview?['需复核']:[])],source:r.run+' / '+v.key,context:{run:r.run,checks:v.checks,proof:v.proof}},result));
  return {id:g.id,revision:g.revision,duplicate:!!g.duplicate,title:g.title,run:r.run,ref:r.ref,summary:g.summary,rendered:false};
}
