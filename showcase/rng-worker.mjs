import {parentPort,workerData} from 'node:worker_threads';
import {rngTrials} from './rng.mjs';
const {d,q}=workerData;
parentPort.on('message',({jobs,opts})=>{
  parentPort.postMessage(jobs.map(({p,trials,id})=>({id,report:rngTrials(d,q,p,trials,opts)})));
});
