import {openDB} from '../catalog/db.mjs';
import {oneStage} from '../catalog/query.mjs';
import {dataH8,H8} from '../erebus/data.mjs';
import {layoutH} from '../erebus/core.js';
import {settingsH} from '../erebus/request.mjs';
import {zeroPlans,zeroVersion,zeroScore} from './zero.mjs';
import {Worker} from 'node:worker_threads';
import {availableParallelism,freemem} from 'node:os';
import {readFileSync,writeFileSync,existsSync,mkdirSync,renameSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {folder} from './sweep.mjs';
import {digest,indexOf} from './generate.mjs';
import {ensure} from '../catalog/source.mjs';

function headless(file,value){
  const temp=file+'.'+randomUUID()+'.tmp';writeFileSync(temp,JSON.stringify(value)+'\n');renameSync(temp,file);
}
export async function enumerateZero(db,{ref,request={},workers=6,max=20000,force=false}={},progress=()=>{}){
  const s=oneStage(db,{stage:H8,ref}),d=dataH8(db,s.rev);
  const q=settingsH(d,{maxOperators:5,minRedeploys:3,requireMove:true,...request});
  const input={version:zeroVersion,rev:s.rev,model:d.model,digest:d.digest,request:q,max};
  const run='zero-'+digest(input).slice(0,16),dir=join(folder(),run);
  mkdirSync(dir,{recursive:true});
  const width=Math.max(1,Math.min(availableParallelism()-2,workers,Math.floor(freemem()/1048576/105),12));
  const pool=Array.from({length:width},()=>new Worker(new URL('zero-worker.mjs',import.meta.url),{workerData:{d,q},execArgv:[]}));
  const work=(worker,jobs)=>new Promise((res,rej)=>{
    const cleanup=()=>{worker.off('message',ok);worker.off('error',bad);worker.off('exit',exited);};
    const ok=rows=>{cleanup();res(rows);},bad=e=>{cleanup();rej(e);},exited=c=>bad(Error('线程退出 '+c));
    worker.once('message',ok);worker.once('error',bad);worker.once('exit',exited);worker.postMessage({jobs,hz:30});
  });
  const counters={plans:0,eligible:0,failures:{},rendered:0};
  const winners=[],seen=new Set(),start=performance.now();
  async function processChunk(arr){
    const path=join(dir,'grid-'+arr[0].id+'.json');
    const fp=digest(arr);
    let results=[];
    if(existsSync(path)&&!force){
      const cache=JSON.parse(readFileSync(path,'utf8'));
      ensure(cache.source===fp&&cache.hash===digest(cache.results),'校验未通过，请用 force 复算');
      results=cache.results;
    }else{
      let offset=0;
      await Promise.all(pool.map(async worker=>{
        while(offset<arr.length){
          const idx=offset;offset+=8;
          const out=await work(worker,arr.slice(idx,offset));
          for(const [i,o] of out.entries()){ensure(o.id===arr[idx+i].id,'方案索引错误');results[idx+i]=o;}
        }
      }));
      headless(path,{source:fp,hash:digest(results),results});
    }
    for(const [i,{result}]of results.entries()){
      counters.plans++;
      if(result.failure){const k=result.failure;counters.failures[k]=(counters.failures[k]??0)+1;continue;}
      winners.push({...arr[i],metrics:result,score:zeroScore(result)});counters.eligible++;
    }
    const report={run,input,workers:width,counters,elapsedMs:Math.round(performance.now()-start)};
    headless(join(dir,'progress.json'),report);progress(report);
  }
  try{
    let group=[];
    for(const entry of zeroPlans(d)){
      if(seen.size>=max)break;
      if(seen.has(entry.key))continue;
      seen.add(entry.key);
      try{layoutH(d,entry.p,q);}catch(e){if(e instanceof TypeError||e instanceof ReferenceError)throw e;continue;}
      group.push(entry);
      if(group.length>=288){await processChunk(group);group=[];}
    }
    if(group.length)await processChunk(group);
    if(seen.size>counters.plans)counters.invalid=seen.size-counters.plans;
    winners.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
    const report={run,input,workers:width,counters,elapsedMs:Math.round(performance.now()-start),winners};
    headless(join(dir,'ranked.json'),{...report,hash:digest(report)});
    return {run,workers:width,...counters,elapsedMs:report.elapsedMs,champion:winners[0]??null};
  }finally{await Promise.all(pool.map(w=>w.terminate()));}
}
export function readZero(run){
  ensure(/^zero-[a-f0-9]{16}$/.test(run),'编号无效');
  const {hash,...r}=JSON.parse(readFileSync(join(folder(),run,'ranked.json'),'utf8'));
  ensure(hash===digest(r)&&'zero-'+digest(r.input).slice(0,16)===run&&r.run===run,'纯数值批次校验失败');
  ensure(r.winners.every(w=>indexOf(w.p)===w.key),'候选摘要不匹配');
  return r;
}
