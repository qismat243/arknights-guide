import {workerData,parentPort} from 'node:worker_threads';
import {compileFrost,runFrost} from './engine.mjs';
const {d,rows,checks,roster='EPb',detail=false}=workerData;
let passes=0;
// A batch may contain thousands of distinct perturbations for just one
// finalist. Keep a bounded number of compiled maps per worker.
const size=32;
let active=rows.map(p=>({p,score:0,minimum:900,base:-1,...(detail?{fail:[]}:{})}));
for(let offset=0;offset<checks.length&&active.length;offset+=size){
  const batch=checks.slice(offset,offset+size).map(opt=>compileFrost(d,{...opt,roster}));
  active=active.filter(row=>{
    for(let j=0;j<batch.length;j++){
      const z=runFrost(batch[j],row.p,{stop:true});
      const idx=offset+j;
      if(!idx){
        if(!z.ok)return false;
        passes++;row.base=z.margin;
      }
      if(z.ok){row.score++;row.minimum=Math.min(row.minimum,z.margin);}
      else if(detail)row.fail.push(idx);
      else return false;
    }
    return true;
  });
}
parentPort.postMessage({total:rows.length,passes,best:active});
