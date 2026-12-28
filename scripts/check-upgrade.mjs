// Compare numerical results without modifying any player's records. No viewer.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {openDB,project,revStats,reader} from '../catalog/db.mjs';
import {oneStage,dependencies} from '../catalog/query.mjs';
import {delta} from '../catalog/sync.mjs';
import {contentId} from '../catalog/source.mjs';
import {signature} from '../library/compatibility.mjs';
import {examples,verifyRecord} from '../library/archive.mjs';
import {validStamp} from '../library/fast.mjs';
import {FROST} from '../frost/data.mjs';
import {sceneForTrio} from '../frost/potential.mjs';
import {variants,actors,readTrio} from '../frost/checks.mjs';
import {classicVariants} from '../frost/classic.mjs';
import {compileFrost,runFrost} from '../frost/engine.mjs';
import {FIRE,extractFire} from '../starfire/data.mjs';
import {fireGroups,variations} from '../starfire/search.mjs';
import {H8,extractH8} from '../erebus/data.mjs';
import {PATRIOT_ID,patriotData} from '../patriot/data.mjs';
const file=s=>join(project,s);
const read=s=>JSON.parse(readFileSync(file(s),'utf8'));
const lock=read('catalog.lock.json'),from=lock.examples,to=lock.active;
const db=openDB(),verify=process.argv.includes('--verify');
const sceneHash=({rev,digest,manifest,date,...d})=>contentId(d);
const sceneChecks=new Map();
const keysChanged=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>contentId(a[k]??null)!==contentId(b[k]??null));
async function compare(g){
  assert(validStamp(g)&&g.rev===from&&g.kind==='simulation');
  const result=verifyRecord(db,g,{ref:to});
  const z=result.actual,prev=result.previous;
  const s=oneStage(db,{stage:g.stageId,ref:to});
  const dep=dependencies(db,s,[...g.steps.map(o=>o.operatorId),...(g.summary.reserve??[]).map(o=>o.id)].filter(Boolean));
  const stamps=keysChanged(g.dependency.stamps,dep.stamps);
  const item={id:g.id,stageId:g.stageId,stage:g.stage,model:g.model,digest:g.digest,dependency:dep.hash,stamps,
    kills:z.kills,time:z.time,checks:z.checks,grid:z.grid,ok:!!z.eligible&&!!z.perfect&&z.kills===z.total&&!z.leaks&&!z.casualties.length};
  const extract=g.stageId===FROST?(db,rev)=>sceneForTrio(db,rev,g.request):g.stageId===FIRE?extractFire:g.stageId===H8?extractH8:g.stageId===PATRIOT_ID?patriotData:null;
  let sameScene=true;
  if(extract){
    const key=g.stageId===FROST?g.id:g.stageId;
    if(!sceneChecks.has(key)){
      const x=extract(db,from),y=extract(db,to);
      sceneChecks.set(key,{old:sceneHash(x),fresh:sceneHash(y),y});
    }
    const pair=sceneChecks.get(key);
    sameScene=pair.old===pair.fresh;
    item.parameters=pair.fresh;
    if(g.stageId===FROST&&prev.sensitivity){
      const d=pair.y,p=readTrio(d,g.plan),roster=actors(d),misses=[],{total,seed}=prev.sensitivity;
      for(const opt of (d.noModules?classicVariants:variants)(total,seed)){
        const t=runFrost(compileFrost(d,{...opt,roster}),p);
        if(!t.ok)misses.push(t.firstLeak?.i);
      }
      z.sensitivity={seed,total,held:total-misses.length,misses};item.holdout=[total-misses.length,total];
    }
    if(g.stageId===FIRE){
      const a=read('results/H7-4-audit.json'),stress=a.audit.stress;
      const cases=variations(stress.total,stress.seed).map((opts,i)=>({i,plan:g.plan,signal:g.request.fireSignal,opts}));
      const trials=(await fireGroups(pair.y,g.request,cases,'sampleFire',5)).flat().sort((a,b)=>a.i-b.i);
      const misses=trials.filter(t=>!t.ok).map(t=>({i:t.i,leaks:t.leaks,down:t.down,first:t.first}));
      assert.deepEqual(misses,stress.misses);assert.deepEqual(z.actions,a.actions);
      item.holdout=[trials.length-misses.length,trials.length];
    }
  }
  const differences=keysChanged(z,prev).filter(k=>!(k==='sceneDigest'&&sameScene&&g.stageId===H8));
  item.differences=differences;
  item.equivalent=!differences.length&&sameScene&&stamps.every(k=>k==='rules');
  // The only changed battle template refers to enemy_nsblon. Keep the two
  // UR-1 guides for manual review even though the numerical checks agree.
  item.manualReview=Object.keys(g.dependency.stamps).some(k=>k.includes('nsblon'));
  return item;
}
try{
  const before=revStats(db,from).digest,after=revStats(db,to).digest;
  const diff=delta(db,{from,to,kind:'file',limit:100});
  const changed=diff.items.map(o=>o.id).sort();
  assert.equal(diff.total,6);assert.equal(delta(db,{from,to,kind:'operator'}).total,0);
  const a=reader(db,from),b=reader(db,to),buff='battle/buff_template_data.json';
  const battle=keysChanged(a.get(buff),b.get(buff)).sort();
  const constants=keysChanged(a.table('gamedata_const'),b.table('gamedata_const')).sort();
  assert.deepEqual(battle,['ep_break_fire']);assert.deepEqual(constants,['dataVersion','resPrefVersion']);
  assert.deepEqual(changed,[buff,'excel/activity_table.json','excel/data_version.txt','excel/gamedata_const.json','excel/roguelike_topic_table.json','levels/obt/memory/level_memory_graceb_1.json'].sort());
  const checked=[];
  for(const g of examples()){
    const row=await compare(g);checked.push(row);
    assert(row.ok&&row.equivalent,g.id+' 复算有变化，保留待核状态');
    if(row.holdout||checked.length%10===0)console.log(checked.length,g.stage,row.holdout??'');
  }
  const doc={schema:1,from,to,before,after,code:signature(),changed,battle,constants,checked,
    note:'逐条对比已发布的模拟记录和新版复算结果。按具体版本和操作轴使用。本报告不代表客户端验证，UR-1 涉及改动的机制，继续待核。'};
  const out='results/update-comparison.json',digest=contentId(doc);
  assert.deepEqual(checked.filter(o=>o.manualReview).map(o=>o.stage),['UR-1','UR-1']);
  if(verify)assert.deepEqual(read(out),{...doc,digest});
  else writeFileSync(file(out),JSON.stringify({...doc,digest},null,2)+'\n');
  console.log('版本复算',checked.length,'套。待人工核对',checked.filter(o=>o.manualReview).length,'套。');
}finally{db.close()}
