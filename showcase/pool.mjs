import {Worker} from 'node:worker_threads';
import {availableParallelism,freemem} from 'node:os';
export function rngPool(d,q,requested=6){
  const width=Math.max(1,Math.min(12,availableParallelism()-2,requested,Math.floor(freemem()/1048576/88)));
  const workers=Array.from({length:width},()=>new Worker(new URL('rng-worker.mjs',import.meta.url),{workerData:{d,q},execArgv:[]}));
  return {
    width,
    async close(){await Promise.all(workers.map(w=>w.terminate()));},
    async map(jobs,opts={},fn=null){
      const output=new Array(jobs.length);
      let off=0,finished=0;
      const run=(worker,job)=>new Promise((resolve,reject)=>{
        const cleanup=()=>{worker.off('message',onDone);worker.off('error',err);worker.off('exit',exit);};
        const exit=code=>err(Error('计算线程提前退出 '+code));
        const err=e=>{cleanup();reject(e);},onDone=rows=>{cleanup();resolve(rows[0]);};
        worker.once('message',onDone);worker.once('error',err);worker.once('exit',exit);worker.postMessage({jobs:[job],opts});
      });
      await Promise.all(workers.map(async w=>{
        while(off<jobs.length){
          const i=off++;output[i]=await run(w,jobs[i]);finished++;fn?.(finished,jobs.length,output[i]);
        }
      }));
      return output;
    }
  };
}
