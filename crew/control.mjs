import {boxSummary,listBoxes,readBox,forgetBox,preview,saveBox,revertBox} from './store.mjs';
import {activeId,chooseProfile,home,putJSON,loadJSON} from './home.mjs';
import {rosterBook} from './format.mjs';
import {openDB,version,revStats,jobNames,rows,getMeta} from '../catalog/db.mjs';
import {stageMenu,presets} from './constraints.mjs';
import {stageSketch} from '../showcase/targets.mjs';
import {oneStage} from '../catalog/query.mjs';
import {ensure} from '../catalog/source.mjs';
import {join} from 'node:path';
import {portraitIndex} from './portraits.mjs';
import {loadReference} from '../catalog/reference.mjs';
import {remoteTree} from '../catalog/source.mjs';
import {addExamples,pinnedCatalog} from '../catalog/pinned.mjs';

export const policyPath=()=>join(home(),'updates.json');
const defaultPolicy={mode:'check',hours:24};
export function updateChoice(body){
  ensure(['manual','check','sync'].includes(body.mode)&&[6,12,24,72,168].includes(body.hours),'更新设置无效');
  const policy={mode:body.mode,hours:body.hours};
  putJSON(policyPath(),policy);
  return policy;
}
export function updateState(db,now=Date.now()){
  const p=loadJSON(policyPath(),defaultPolicy),last=getMeta(db,'lastChecked'),remote=getMeta(db,'remote'),active=version(db);
  const mark=loadJSON(join(home(),'last-update.json'),{});
  const next=Math.max((Date.parse(last)||0)+p.hours*3600000,(Date.parse(mark.at)||0)+(mark.ok?0:1800000));
  return {...p,active,remote,last,available:!!remote&&remote!==active,failed:mark.ok===false,reason:mark.reason??null,
    next:new Date(next).toISOString(),due:p.mode!=='manual'&&now>=next};
}
export function recordUpdate(ok,reason=null){
  putJSON(join(home(),'last-update.json'),{at:new Date().toISOString(),ok,reason});
}
export async function accountAction(action,args={}){
  if(action==='installExamples')return addExamples();
  if(action==='choose'){chooseProfile(args.id);return listBoxes()}
  if(action==='forget')return forgetBox(args.id,args.revision);
  if(action==='undo')return revertBox(args.id,args.revision);
  if(action==='settings')return updateChoice(args);
  if(action==='portable'){
    const {operators,server,ref,updated}=readBox();
    return {format:'ark-roster/1',operators,server,ref,updated};
  }
  const db=openDB();
  try{
    if(action==='reference'){
      const rev=version(db,args.ref);
      let state=await loadReference(rev);
      if(state==='no_manifest')state=await loadReference(rev,{pins:(await remoteTree(rev)).references});
      ensure(state!=='no_manifest','该版本暂时缺少扩展表');
      return {state};
    }
    if(action==='preview')return preview(db,args);
    if(action==='rename'){
      ensure(args.id&&activeId()===args.id,'账号已切换，请刷新');
      const box=readBox(args.id);
      return saveBox(db,{id:box.id,label:args.label,revision:args.revision,operators:box.operators,activate:false},{source:box.source});
    }
    if(action==='store'){
      ensure(!(args.id&&activeId()!==args.id),'已切换档案，请先刷新。');
      return saveBox(db,args,{source:args.manual?'manual':'file'});
    }
    if(action==='map'){
      const stage=oneStage(db,{stage:args.stage});return stageSketch(db,stage.id,stage.rev);
    }
    const rev=version(db),r=revStats(db,rev),sync=updateState(db);
    if(action==='versions')return {...sync,examples:pinnedCatalog().examples,history:rows(db,'SELECT rev,source_date,data_version FROM versions ORDER BY built DESC')};
    if(action==='info'){
      const selection=listBoxes(),current=selection.active&&selection.players.find(x=>x.id===selection.active);
      return {...selection,profile:current??null,sync,ref:rev,dataVersion:r.data_version,stageCount:r.stats.stageRecords,
        operatorCount:r.stats.obtainable,count:r.stats.levelFiles,stages:stageMenu(db),presets,jobNames};
    }
    if(action==='crew'){
      const b=rosterBook(db),id=activeId(),actor=id?readBox(id):null;
      return {ref:b.rev,all:b.book,portraits:portraitIndex(actor?.id),profile:actor?boxSummary(actor):null,owned:actor?.operators??[]};
    }
    throw Error('未知的本机操作');
  }finally{db.close()}
}
