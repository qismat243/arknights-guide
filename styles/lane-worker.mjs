import {parentPort,workerData} from 'node:worker_threads';
import {runLane,laneProblem} from './lanes.mjs';
const {ctx,pool,options,requireAll}=workerData;
const world=laneProblem(ctx,pool,options);
parentPort.on('message',jobs=>{
  const out=[];
  for(const [id,plan]of jobs){
    const y=runLane(world,plan,{cut:true});
    if(y.eligible)out.push({id,time:y.time,margin:y.closest});
  }
  parentPort.postMessage(out);
});
