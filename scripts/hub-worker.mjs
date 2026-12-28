import {parentPort,workerData} from 'node:worker_threads';
import {openDB} from '../catalog/db.mjs';
import {getRecord,recordViewer} from '../library/archive.mjs';
import {call,failure} from '../ai/tools.mjs';
import {accountAction} from '../crew/control.mjs';
import {runAs,activeId} from '../crew/home.mjs';
import {publishTrack} from '../guideplay/shareable.mjs';
async function handle({name,args,profile}){
  if((name==='account'||name==='plan_solve'||name==='plan_check'||name==='mobile')&&activeId()!==profile)throw Error('已切换档案，请刷新后再试。');
  if(name==='account')return accountAction(args.action,args.body);
  if(name==='mobile'){
    const db=openDB();try{return publishTrack(db,args)}finally{db.close()}
  }
  if(name!=='render')return call(name,args);
  const db=openDB();
  try{return recordViewer(db,getRecord(args.id,args.revision),{potential:args.potential});}finally{db.close();}
}
try{parentPort.postMessage({ok:true,value:await runAs(workerData.profile??null,()=>handle(workerData))});}
catch(e){parentPort.postMessage({ok:false,error:failure(e)});}
