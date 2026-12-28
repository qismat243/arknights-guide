import {parentPort,workerData} from 'node:worker_threads';
import {coarse,screen,sampleFire} from './search.mjs';
const {d,q,arr,request}=workerData;
parentPort.postMessage(({coarse,screen,sampleFire})[request](d,q,arr));
