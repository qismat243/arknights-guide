import {workerData,parentPort} from 'node:worker_threads';
import {shard} from './search.mjs';
const {d,req,n,budget,seed}=workerData;
parentPort.postMessage(shard(d,req,n,budget,seed));
