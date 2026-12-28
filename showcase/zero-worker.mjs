import {parentPort,workerData} from 'node:worker_threads';
import {assessZero} from './zero.mjs';
const {d,q}=workerData;
parentPort.on('message',({jobs,hz})=>{
  parentPort.postMessage(jobs.map(({id,p})=>({id,result:assessZero(d,q,p,hz)})));
});
