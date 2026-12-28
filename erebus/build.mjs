import {readFileSync,writeFileSync} from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {strict as assert} from 'node:assert';
import {openDB,revStats} from '../catalog/db.mjs';
import {oneStage} from '../catalog/query.mjs';
import {buildRecord} from '../library/archive.mjs';
import {extractH8} from './data.mjs';
import {contrastH,layoutH,runH} from './core.js';
import {briefH} from './checks.js';
import {validateH} from './adapter.mjs';
import {playsH,cardH,pageH} from './page.mjs';
import {verifyPublished} from '../scripts/check-published.mjs';
const path=f=>new URL(f,import.meta.url);
const text=f=>readFileSync(path(f),'utf8').replaceAll('\r\n','\n');
const json=o=>JSON.stringify(o,null,2)+'\n';
const full=(d,item)=>validateH(d,item.request,item.plan,{n:item.trials});
function runJob(d,item){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{d,item}});
    worker.once('message',resolve);worker.once('error',reject);
    worker.once('exit',code=>{if(code)reject(Error('计算中断 '+code));});
  });
}
async function run(){
  const verify=process.argv.includes('--verify'),render=process.argv.includes('--render');
  const db=openDB(),pin=JSON.parse(text('../data/source-status.json')).commit;
  const d=extractH8(db,pin),s=oneStage(db,{stage:d.stageId,ref:pin});
  const saved=revStats(db,pin).built,plays=playsH();
  const records=[],cards=[],audit={stage:d.stageId,revision:pin,scene:d.digest,model:d.model,solutions:[]};
  const width=Math.max(1,Math.min(availableParallelism()-1,4));
  const validated=[];
  for(let i=0;i<plays.length;i+=width)validated.push(...await Promise.all(plays.slice(i,i+width).map(item=>runJob(d,item))));
  for(const [i,item] of plays.entries()){
    const result=validated[i];
    assert(result.eligible,item.title+' 不再满足基准条件');
    const {id,title,plan,request,notes}=item,card=cardH(item,result);
    if(i===0)assert(result.main.movements>=2,'双换位操作已变化');
    const tags=['绝境作战','平民无伤','手动开技',...(result.main.movements?['撤退','再部署','换位']:['原地对照']),card.robust?'模拟通过':'需复核'];
    const g=buildRecord(db,s,{title,request,notes,tags,source:'路线和技能窗口搜索 · '+d.model},result);
    records.push({...g,id,revision:1,saved});
    cards.push(card);
    const {main,checks,grid,sensitivity,minimum}=result;
    audit.solutions.push({id,baseline:briefH(main),checks,minimum,grid:{held:grid.held,total:grid.total,failed:grid.cases.filter(c=>!c.ok)},sensitivity});
    console.log(id,result.main.kills,result.main.evacuated,card.checks.join('/'),card.grid.join('/'),card.trials.join('/'),card.robust?'通过':'部分失败');
  }
  const primary=plays[0],run=(plan,opts)=>runH(d,layoutH(d,plan),opts);
  audit.controls=Object.fromEntries(['hold','top','stayT','late','noT'].map(key=>[key,briefH(run(contrastH(primary.plan,key)))]));
  audit.delays=[0,3,5,10,20,40,42,43].map(lag=>{
    const z=run(primary.plan,{exitOffsets:{H:lag},trace:true});
    const step=z.actions.find(a=>a.kind==='redeploy'&&a.code==='H');
    return {lag,redeploy:step.at,firstInjury:z.events.find(a=>a.key==='平民受伤')?.at??null,...briefH(z)};
  });
  db.close();
  assert.equal(audit.controls.hold.dead,3);assert.equal(audit.controls.top.leaks,3);
  assert.equal(audit.controls.stayT.leaks,2);
  assert.equal(audit.delays.at(-1).wounded,1);assert(audit.delays.at(-2).ok);
  const out=[['snapshot.json',JSON.stringify(d)+'\n'],['records.json',json(records)],['../results/H8-4-audit.json',json(audit)]];
  if(verify&&!render)verifyPublished('results/H8-4.html',d.rev,plays,{allowLegacy:true});
  if(render)out.push(['../results/H8-4.html',pageH(d,cards)]);
  for(const [key,v] of out){
    if(verify){
      if(key==='records.json'){
        const normalized=v=>JSON.parse(v).map(({saved,...g})=>g);
        assert.deepEqual(normalized(text(key)),normalized(v));
      }else assert(text(key)===v,key+' 与重新计算的结果不符');
    }
    else writeFileSync(path(key),v);
  }
  console.log('H8-4',verify?'完整验证通过':(render?'已生成回放、资料和复核摘要':'仅更新数值结果，未生成回放'));
}
if(isMainThread)await run();
else parentPort.postMessage(full(workerData.d,workerData.item));
