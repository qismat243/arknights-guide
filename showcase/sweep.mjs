import {Worker} from 'node:worker_threads';
import {availableParallelism,freemem} from 'node:os';
import {mkdirSync,readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {project} from '../catalog/db.mjs';
import {personalFolder} from '../crew/home.mjs';
import {oneStage} from '../catalog/query.mjs';
import {ensure} from '../catalog/source.mjs';
import {topicPolicy,screenTitles} from './entry.mjs';
import {dataH8,H8} from '../erebus/data.mjs';
import {settingsH} from '../erebus/request.mjs';
import {interpret as parseRequest} from '../styles/parse.mjs';
import {generate,groupOf,geometryOf,digest,batchVersion,indexOf} from './generate.mjs';

export const folder=()=>personalFolder('runs',resolve(process.env.ARK_SHOWCASE||join(project,'results','runs')));
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const write=(f,o)=>{
  const temp=f+'.'+randomUUID()+'.tmp';
  writeFileSync(temp,JSON.stringify(o,null,2)+'\n');renameSync(temp,f);
};
export const jobDir=id=>{
  ensure(typeof id==='string'&&/^battle-[0-9a-f]{16}$/.test(id),'批次编号无效');
  return join(folder(),id);
};
const metric=(r)=>r.metrics.base;
const descending=f=>(a,b)=>f(b)-f(a)||a.key.localeCompare(b.key);
export function diversify(rows,n,score=metric,group=row=>groupOf(row.p),maxEach=1){
  const ranked=[...rows].sort(descending(score)),out=[],count=new Map();
  for(const row of ranked){
    if(out.length>=n)break;
    const key=group(row),k=count.get(key)??0;
    if(k>=maxEach)continue;
    count.set(key,k+1);out.push(row);
  }
  return out;
}
const byFamily=r=>r.family;
const byRoute=r=>geometryOf(r.p);
const byGroup=r=>groupOf(r.p);
const effect=r=>r.causal.impact;
const select=(groups,n)=>{
  const rows=new Map();
  for(const list of groups)for(const row of list){if(rows.size>=n)break;rows.set(row.key,row);}
  return [...rows.values()];
};
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const compact=r=>({id:r.id,key:r.key,headline:r.headline,family:r.family,impact:r.causal.impact,people:r.metrics.used,proof:r.causal.proven,
  clear:r.metrics.clears,burst:r.metrics.burst,crowd:r.metrics.crowd,move:r.metrics.relief.map(a=>a.name+' '+a.from+' → '+a.cell),
  pass:r.verification.pass,checked:sum(['checks','grid','sampled','delays'].map(k=>r.verification[k].total))});
function startWorkers(d,q,cores,policy){
  const workers=Array.from({length:cores},()=>new Worker(new URL('worker.mjs',import.meta.url),{workerData:{d,q,policy},execArgv:[]}));
  const launch=(w,kind,rows,seed,n)=>new Promise((res,rej)=>{
    const cleanup=()=>{w.off('error',bad);w.off('message',good);w.off('exit',exit);};
    const exit=code=>bad(Error('计算线程提前退出 '+code));
    const bad=e=>{cleanup();rej(e);},good=o=>{cleanup();res(o);};
    w.once('message',good);w.once('error',bad);w.once('exit',exit);
    w.postMessage({kind,rows:rows.map(r=>({id:r.id,family:r.family,p:r.p,...(kind==='cause'?{metrics:r.metrics}:{})})),seed,n});
  });
  return {
    async map(kind,rows,seed,n,done){
      const block=({coarse:18,accurate:6,cause:3,probe:1,verify:1})[kind];
      const results=new Array(rows.length);let i=0,count=0;
      await Promise.all(workers.map(async w=>{
        while(i<rows.length){
          const start=i;i+=block;
          const a=rows.slice(start,i),r=await launch(w,kind,a,seed,n);
          for(const [j,o] of r.entries()){
            ensure(o.id===a[j].id,'批次索引异常');results[start+j]={...a[j],...o};
          }
          count+=a.length;done?.(count,rows.length);
        }
      }));
      return results;
    },
    async stop(){await Promise.all(workers.map(w=>w.terminate()));}
  };
}
// A run is independent of display. All successful non-identical schedules
// are retained on disk. A killed process can resume at chunk boundaries.
export async function sweep(db,args={},progress=()=>{}){
  ensure(!(args.text&&args.request),'请使用 text 或 request 其中一个');
  const req=args.text?parseRequest(args.text):{...args.request},rev=args.ref;
  const s=oneStage(db,{stage:args.stage??req.stage??H8,ref:rev});
  ensure(s.id===H8&&(!req.stage||[s.id,s.code].includes(req.stage)),'当前批量观赏搜索适配绝境 H8-4');
  ensure(!args.text||!/(?:老干员|经典干员)/.test(args.text),'H8-4 需要新干员');
  const d=dataH8(db,s.rev);
  if(req.challenge==='maneuver')req.challenge='rescue';
  const q=settingsH(d,{...req,stage:s.code});
  const budget=args.budget??12000,seed=args.seed??129302,finalists=args.finalists??12,n=args.trials??164,limit=args.top??3;
  for(const [value,min,max,k] of [[budget,1,500000,'预算'],[seed,0,2147483647,'种子'],[finalists,1,80,'终审数'],[limit,1,12,'入选数'],[n,1,1024,'复核数']])
    ensure(Number.isInteger(value)&&value>=min&&value<=max,k+'超限');
  const cores=Math.max(1,Math.min(args.workers??6,Math.max(1,availableParallelism()-2),Math.max(1,Math.floor(freemem()/1048576/96)),12));
  const quick=args.profile==='precision';
  const policy=topicPolicy(s.id,args.fewMax);
  const input={format:batchVersion,quick,policy,stage:s.id,rev:s.rev,sceneDigest:d.digest,model:d.model,request:q,budget,seed,finalists,n,limit};
  const id='battle-'+digest(input).slice(0,16),dir=jobDir(id);
  mkdirSync(dir,{recursive:true});
  const path=k=>join(dir,k+'.json'),start=performance.now();
  if(!args.force&&existsSync(path('ranked'))){
    const result=loadRanked(id);
    return {...result.view,alreadyRanked:true};
  }
  const stats={generated:0,coarsePass:0,exactTested:0,exactPass:0,uniqueRoutes:0,causalTested:0,compared:0,screened:0,verified:0,robust:0,
    shortlisted:0,rendered:0,cores,failures:{},families:{},passedFamilies:{}};
  let current='init',prev=0;
  const elapsed=()=>Math.round(performance.now()-start);
  function stage(name,extra={}){
    current=name;const item={id,state:name,elapsedMs:elapsed(),budget,stats,...extra};
    write(path('progress'),item);progress(item);
  }
  const tick=(count,total)=>{if(elapsed()-prev>=8000||count===total){prev=elapsed();stage(current,{count,total});}};
  const pool=startWorkers(d,q,cores,policy);
  try{
    stage('coarse');
    const chunk=480,coarse=[],rejects=[],uncertain=[];
    const emit=async rows=>{
      const page=path('batch-'+String(rows[0].id).padStart(7,'0'));
      let r;
      if(!args.force&&existsSync(page)){
        const cache=read(page);
        ensure(cache.input===digest(rows)&&digest(cache.result)===cache.hash,'缓存不匹配，使用 force 重跑');
        r=cache.result;
      }else{
        const results=await pool.map('coarse',rows,seed,n);
        r=results.map(({id,key,metrics,headline,failed})=>metrics?{id,key,metrics,headline}:{id,key,failed});
        write(page,{input:digest(rows),hash:digest(r),result:r});
      }
      for(const [i,o] of r.entries()){
        const row=rows[i],f=row.family;
        stats.generated++;stats.families[f]=(stats.families[f]??0)+1;
        if(!o.metrics){
          stats.failures[o.failed]=(stats.failures[o.failed]??0)+1;
          if((row.id*2654435761>>>0)%100<3&&rejects.length<350)rejects.push(row);
          continue;
        }
        stats.coarsePass++;stats.passedFamilies[f]=(stats.passedFamilies[f]??0)+1;
        if(o.headline?.ok)coarse.push({...row,metrics:o.metrics,headline:o.headline});
        else if(uncertain.length<20)uncertain.push(row);
      }
      stage('coarse',{count:stats.generated,total:budget});
    };
    let pack=[];
    for(const a of generate(d,q,budget,seed)){
      pack.push(a);if(pack.length>=chunk){await emit(pack);pack=[];}
    }
    if(pack.length)await emit(pack);
    stats.themeCoarse=coarse.length;
    stats.noThemeCoarse=stats.coarsePass-coarse.length;
    const primary=screenTitles(coarse).picked;
    const maxAcc=Math.min(primary.length,quick?Math.max(finalists*5,Math.min(650,Math.ceil(budget*.06))):
      Math.max(finalists*15,Math.min(1600,Math.ceil(budget*.13))));
    const finalists30=select([
      diversify(primary,Math.ceil(maxAcc*.14),metric,byFamily,Math.max(1,Math.floor(maxAcc/55))),
      diversify(primary,Math.ceil(maxAcc*.46),metric,byRoute,2),
      diversify(primary,Math.ceil(maxAcc*.24),r=>r.metrics.low,byGroup,3),
      diversify(primary,Math.ceil(maxAcc*.12),r=>r.metrics.burst.value,byRoute,2),
      diversify(primary,maxAcc,metric,byRoute,10),diversify(primary,maxAcc,metric,()=>'',maxAcc)
    ],maxAcc);
    // Permit a small deterministic check for simulation step artefacts.
    const extra=rejects.slice(0,Math.ceil(maxAcc*.1)+2).concat(uncertain.slice(0,2));
    stage('accurate',{total:finalists30.length+extra.length});
    const exact=await pool.map('accurate',finalists30.concat(extra),seed,n,tick);
    const cleared=exact.filter(r=>!r.failed&&r.metrics);
    const {picked:eligible,pass,rejected,leaders}=screenTitles(cleared);
    stats.exactTested=exact.length;stats.exactPass=cleared.length;
    stats.themePass=pass;stats.noThemeExact=rejected;stats.themeLeaders=leaders;
    stats.retestedRejected=extra.length;stats.rescued=eligible.filter(r=>extra.some(t=>t.key===r.key)).length;
    stats.uniqueRoutes=new Set(eligible.map(byRoute)).size;
    write(path('accurate'),cleared);
    if(!eligible.length){
      stats.simulated=stats.generated+stats.exactTested;
      const view={id,state:stats.coarsePass||cleared.length?'no_headline':'no_verified',
        stage:s.code,model:d.model,ref:d.rev,seed,policy,stats,elapsedMs:elapsed(),selected:[],ranking:[],file:path('ranked'),
        warning:'未选中符合核心挑战的解。没有进行局部高光打分或渲染。未找到不代表关卡无解。'};
      const data={input,view,checked:[]};
      write(path('ranked'),{...data,hash:digest(data)});stage(view.state);return view;
    }
    if(quick){
      // Spend the majority of the budget on new plans. Four independent
      // nominations are grouped before the more expensive counterfactuals.
      const count=Math.min(eligible.length,finalists);
      const scores=[r=>r.metrics.relief.filter(a=>a.fire&&a.before).length*100+(r.family==='clock'?1:0),
        r=>r.metrics.relief.reduce((v,a)=>Math.max(v,a.fire?100-Math.abs(r.metrics.first+10-a.at):0),0),
        r=>-r.metrics.used*100+r.metrics.crowd.value,r=>r.metrics.burst.value+2000*r.metrics.crowd.value];
      const shuffled=scores.map(fn=>diversify(eligible,count,fn,byRoute));
      const interleaved=[];
      for(let i=0;i<count;i++)for(const list of shuffled)if(list[i])interleaved.push(list[i]);
      const choices=select([interleaved,diversify(eligible,count,metric,byRoute),eligible],count);
      stats.screened=choices.length;stats.simulated=stats.generated+stats.exactTested;
      const view={id,state:choices.length?'nominated':'no_verified',stage:s.code,model:d.model,ref:d.rev,seed,stats,elapsedMs:elapsed(),
        selected:[],ranking:[],file:path('ranked'),warning:'已完成数值提名，尚未做操作对照与随机复核。'};
      const data={input,view,checked:choices};
      write(path('ranked'),{...data,hash:digest(data)});stage(view.state);return view;
    }
    const howMany=Math.min(eligible.length,Math.max(24,Math.min(400,finalists*17)));
    const causeList=select([diversify(eligible,Math.ceil(howMany*.2),metric,byFamily,Math.ceil(howMany/40)),
      diversify(eligible,Math.ceil(howMany*.5),metric,byRoute,2),diversify(eligible,Math.ceil(howMany*.25),r=>r.metrics.low,byGroup,2),
      diversify(eligible,howMany,metric,byRoute,5)],howMany);
    stage('cause',{total:causeList.length});
    const causal=await pool.map('cause',causeList,seed,n,tick);
    stats.causalTested=causal.length;stats.compared=sum(causal.map(r=>r.causal.tested.length));
    const probeN=Math.max(16,finalists*4);
    const testList=select([diversify(causal,Math.ceil(probeN*.25),effect,byFamily,Math.ceil(probeN/25)),
      diversify(causal,Math.ceil(probeN*.38),effect,byRoute,1),
      diversify(causal,Math.ceil(probeN*.35),r=>effect(r)+25*r.metrics.low,byGroup,3),
      diversify(causal,probeN,effect,byGroup,6)],probeN);
    stage('probe',{total:testList.length});
    const probes=await pool.map('probe',testList,seed,n,tick);
    stats.screened=probes.length;
    write(path('probe'),probes);
    const survived=probes.filter(x=>x.probe.held===x.probe.total);
    const probeScore=r=>effect(r)+Math.min(4,20*r.probe.low)-5*(r.probe.total-r.probe.held);
    const count=Math.max(1,finalists-Math.floor(finalists/4));
    const ordered=select([diversify(survived,Math.ceil(count*.6),probeScore,byRoute,1),
      diversify(survived,count,probeScore,byGroup,3)],count);
    const finalistsList=select([ordered,diversify(probes,finalists,effect,byFamily,1),diversify(probes,finalists,probeScore,byRoute,3)],finalists);
    stage('verify',{total:finalistsList.length});
    const checked=await pool.map('verify',finalistsList,seed,n,tick);
    stats.verified=checked.length;stats.robust=checked.filter(x=>x.verification.pass).length;
    const showRank=r=>effect(r)+(r.verification.pass?100:0);
    const qualified=checked.filter(x=>x.verification.pass);
    // Failure in any full check keeps that result on the lab list, never
    // on the publishable podium. Fewer than top is acceptable.
    const selected=diversify(qualified,limit,showRank,byGroup);
    stats.shortlisted=selected.length;
    stats.simulated=stats.generated+stats.exactTested+stats.compared+stats.screened*12+stats.verified*(1+32+96+n+5);
    const orderedAll=checked.sort(descending(showRank));
    const view={id,state:selected.length?'ranked':'no_verified',stage:s.code,model:d.model,ref:d.rev,seed,stats,elapsedMs:elapsed(),
      selected:selected.map(compact),ranking:orderedAll.map(compact),file:path('ranked'),
      warning:'尚未渲染。纯数值模拟，测试通过不能折算实战胜率。观赏分只用于本批次排序。'};
    const data={input,view,checked:orderedAll};
    write(path('ranked'),{...data,hash:digest(data)});
    stage(view.state);return view;
  }catch(error){stage('failed',{error:error.message});throw error;}
  finally{await pool.stop();}
}
export function loadRanked(id){
  const {hash,...body}=read(join(jobDir(id),'ranked.json'));
  ensure(body.view.id===id&&'battle-'+digest(body.input).slice(0,16)===id&&digest(body)===hash&&[batchVersion,'showcase/2','showcase/1'].includes(body.input.format),'筛选记录已变化');
  for(const r of body.checked)ensure(indexOf(r.p)===r.key,'候选计划校验不符');
  if(body.view.file)body.view.file=join(jobDir(id),'ranked.json');
  return body;
}
