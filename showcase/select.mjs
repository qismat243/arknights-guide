// The search writes pure-data batches. Review and promotion never invoke
// pageH, viewer, browser automation or exportHTML.
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {oneStage} from '../catalog/query.mjs';
import {interpret as parseRequest} from '../styles/parse.mjs';
import {ensure} from '../catalog/source.mjs';
import {dataH8} from '../erebus/data.mjs';
import {validateH} from '../erebus/adapter.mjs';
import {buildRecord,storeRecord} from '../library/archive.mjs';
import {loadRanked,sweep,jobDir,folder} from './sweep.mjs';

import {enumerateZero} from './enum.mjs';
import {selectZero,readPick} from './pick.mjs';
import {precisionH,ranksReady} from './precision.mjs';
import {assessTheme} from './novelty.mjs';
import {FROST} from '../frost/data.mjs';
import {FIRE} from '../starfire/data.mjs';
import {huntFire,readFire,saveFire} from '../starfire/batch.mjs';
import {huntFrost,readFrostBatch,saveFrostBatch} from '../frost/batch.mjs';

export async function hunt(db,args={}){
  ensure(!(args.text&&args.request),'请使用 text 或 request 其中一个');
  const req=args.text?parseRequest(args.text):{...args.request};
  if(!args.stage&&!req.stage&&!args.text&&!args.request&&args.profile!=='no_rolls')
    return huntFire(db,{...args,stage:'H7-4'},{stage:'H7-4',prefer:'show'});
  if([args.stage,req.stage].some(s=>[FIRE,'H7-4'].includes(s)))return huntFire(db,args,req);
  ensure(req.faction==null&&req.groundOnly==null&&req.fireSignal==null,'深海全地面专项仅接入 H7-4');
  if([args.stage,req.stage].some(s=>[FROST,'H6-2'].includes(s)))return huntFrost(db,args,req);
  ensure(req.noModules==null,'零模组规则仅接入 H6-2');
  const {profile='precision',samples=256,workers,force,...rest}=args;
  if(profile==='no_rolls'){
    ensure(!(args.text&&args.request),'请使用 text 或 request 其中一个');
    const request=req;
    ensure(!request?.stage||['H8-4','hard_08-04'].includes(request.stage),'禁随机专项仅支持 H8-4');
    ensure(!/(?:老干员|经典干员)/.test(args.text??''),'专项需要新干员');
    if(request?.stage==='hard_08-04')request.stage='H8-4';
    ensure(!args.stage||['H8-4','hard_08-04'].includes(args.stage),'禁随机专项仅支持 H8-4');
    const data=await enumerateZero(db,{ref:args.ref,request,workers,max:args.budget??20000,force});
    const x=await selectZero(db,{run:data.run,workers,samples,seed:args.seed||1803413,force});
    // The historical three-return experiment has no full-run topic of
    // its own. Preserve its raw pick for research, never recommend it.
    return {...compactSelection(x),winner:null,recommendation:'none',state:x.winner?'no_headline':x.state,
      note:'三换位、个人零普攻是局部条件。保留历史研究批次，不进入观赏推荐。'};
  }
  const view=await sweep(db,{...rest,workers,force,profile,top:args.top??1});
  const {ranking,selected,...info}=view;
  if(['no_headline','no_verified'].includes(view.state))return {...info,run:view.id,rendered:false,winner:null,recommendation:'none'};
  if(profile==='stable')return {...info,run:view.id,rendered:false,winner:selected[0]??null};
  const a=await precisionH(db,{run:view.id,sourceLimit:rest.finalists??12,workers,samples,seed:((args.seed??129302)^0x723ab)||1,force});
  const {verified,robust,causalTested,compared,simulated,...base}=view.stats;
  return {...compactSelection(a),stats:{...base,screenRuns:simulated,causalTested:a.reranked,distinct:a.distinct,passedRandom:a.survived,
    verified:Number(!!a.winner),shortlisted:Number(!!a.winner)},elapsedMs:view.elapsedMs+a.elapsedMs};
}
function compactSelection(x){
  const w=x.winner;
  const theme=w?w.theme??assessTheme('hard_08-04',w):null;
  return {recommendation:theme?.status??'none',theme,run:x.run,ref:x.ref??x.rev,model:x.model,state:x.state,stats:x.stats,rendered:false,
    winner:w?{key:w.key,headline:w.headline,score:w.score,people:w.metrics.used,moves:w.metrics.relief.map(a=>a.name+' '+a.from+' → '+a.cell),
      finisher:w.metrics.finisher,seconds:w.metrics.active,clears:w.metrics.clears,burst:w.metrics.burst,
      impact:w.impact,checks:w.tests?.risk??w.sample,issues:w.tests?.issues??w.stress?.issues}:null,
    note:'时间按阶段锚点。控制随机分支与改变数值的压力测试分开，实战需验证。'};
}
export function huntRead(db,{run,key,profile}){
  if(run.startsWith('fire-'))return readFire({run,key,profile});
  if(run.startsWith('frost-'))return readFrostBatch({run,key,profile});
  if(run.startsWith('zero-')){
    const r=readPick(run);
    if(!r){
      const path=join(folder(),run,'progress.json');
      ensure(existsSync(path),'找不到该批次');
      return {state:'calculating',...JSON.parse(readFileSync(path,'utf8'))};
    }
    if(key)ensure(r.winner?.key===key,'未选中此编号');
    return {...r,item:r.winner,winner:undefined};
  }
  const path=jobDir(run);
  if(!existsSync(join(path,'ranked.json'))){
    ensure(existsSync(join(path,'progress.json')),'找不到该批次');
    return JSON.parse(readFileSync(join(path,'progress.json'),'utf8'));
  }
  const {view,checked,input}=loadRanked(run);
  if(!key&&['no_headline','no_verified'].includes(view.state))
    return {run,ref:input.rev,state:view.state,winner:null,recommendation:'none',stats:view.stats,policy:input.policy};
  const precise=profile==='stable'?null:ranksReady(run);
  if(precise?.winner&&(!key||precise.winner.key===key)){
    return {...precise,ref:precise.ref??precise.rev,stats:view.stats,item:precise.winner,winner:undefined,tested:undefined};
  }
  if(precise&&!key)return {run,ref:precise.ref??precise.rev,state:precise.state,winner:null,stats:view.stats};
  const pick=key??view.selected[0]?.key;
  if(!pick)return {run,state:view.state,winner:null,stats:view.stats};
  const item=checked.find(v=>v.key===pick);
  ensure(item,'没有这个终审编号');
  return {run,ref:input.rev,state:view.state,request:input.request,stats:view.stats,item,scene:input.sceneDigest,
    warning:'数值复核结果，仅供选择。未执行实战或渲染。'};
}
export function retain(db,args){
  if(args.run.startsWith('fire-'))return saveFire(db,args);
  if(args.run.startsWith('frost-'))return saveFrostBatch(db,args);
  const info=huntRead(db,args),row=info.item;
  ensure(row?.verification?.pass||info.state==='precision_candidate'&&row,'仅可将通过所选标准的候选加入攻略库');
  const d=dataH8(db,info.ref),s=oneStage(db,{stage:d.stageId,ref:info.ref});
  ensure(info.scene===d.digest,'原批次规则已更新，请重新筛选');
  const x=validateH(d,info.request,row.p,{n:row.verification?.sampled.total??164,seed:row.verification?.seed??(args.run.startsWith('zero-')?info.seed+33:loadRanked(args.run).input.seed)});
  ensure(x.eligible&&(!row.verification||x.allPassed),'同版本完整复算未通过，保留原始筛选记录');
  const names=row.metrics.relief.map(m=>m.name+' '+m.from+' → '+m.cell);
  const title='H8-4 · '+row.metrics.used+' 人 · '+x.main.movements+' 次换位 · '+row.key.slice(0,6);
  const clock=row.impact?.examples?.find(a=>a.kind==='clock');
  const contrast=clock?'同一时序下，斩业星熊无敌结束就开技，黑蛇提前 '+clock.fasterBy+' 秒倒下，第二次火雨伤及平民。改变逻各斯首次开技时刻可能消除反差。':'';
  const notes=(names.length?names.join('，')+'。':'')+'以黑蛇血条归零为计时点。两轮逻各斯分别清除 '+row.metrics.clears.join('、')+' 枚。'+contrast+'仅为模型候选，待实战。';
  const g=buildRecord(db,s,{title,notes,source:args.run+' / '+row.key,
    tags:['绝境作战','平民无伤','观赏优先','批量筛选',...(clock?['控伤','技能回转']:[]),...(x.main.movements?['换位','再部署']:[]),...(x.allPassed?[]:['需复核'])],
    request:info.request,context:{run:args.run,candidate:row.key,metrics:row.metrics,causal:row.causal,verification:row.verification,
      impact:row.impact,rng:row.tests?.risk??row.sample,boundary:row.tests?.boundary,zeroAttacks:row.attacks==null?null:row.attacks===0&&row.metrics.used>0&&row.p.some(o=>o.name==='逻各斯')}},x);
  const saved=storeRecord(g);
  return {id:saved.id,revision:saved.revision,title,ref:info.ref,run:args.run,key:row.key,duplicate:!!saved.duplicate,rendered:false,
    metrics:row.metrics,summary:saved.summary};
}
