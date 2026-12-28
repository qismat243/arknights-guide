import {parentPort,workerData} from 'node:worker_threads';
import {trial} from './trial.mjs';
const {d,q}=workerData;
parentPort.on('message',({rows,mode})=>{
  parentPort.postMessage(rows.map(row=>trial(d,q,row,mode)));
});
