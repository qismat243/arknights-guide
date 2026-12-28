import {parentPort,workerData} from 'node:worker_threads';
import {scoreH,causalH,probeH,verifyH} from './metrics.mjs';
const {d,q,policy}=workerData;
parentPort.on('message',({kind,rows,seed,n})=>{
  const out=rows.map(({id,p,family,metrics})=>{
    if(kind==='coarse')return {id,...scoreH(d,q,p,{hz:family==='four'?15:10,policy})};
    if(kind==='accurate')return {id,...scoreH(d,q,p,{hz:30,policy})};
    if(kind==='cause')return {id,causal:causalH(d,q,p,metrics)};
    if(kind==='probe')return {id,probe:probeH(d,q,p,seed)};
    if(kind==='verify')return {id,verification:verifyH(d,q,p,n,seed)};
    throw Error('未知批次阶段');
  });
  parentPort.postMessage(out);
});
