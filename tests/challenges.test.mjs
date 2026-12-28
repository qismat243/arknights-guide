import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openDB,store,row,project,model} from '../catalog/db.mjs';
import {oneStage} from '../catalog/query.mjs';
import {contentId} from '../catalog/source.mjs';
import {call} from '../ai/tools.mjs';
import {getRecord,examples,recordViewer,verifyRecord,personal} from '../library/archive.mjs';
import {skipFailed,reuse,validStamp} from '../library/fast.mjs';
import {restore} from '../library/backup.mjs';
import {parseRequest} from '../src/request.js';
import {frameAt,recording} from '../src/playback.js';
import {roster} from '../src/roster.js';
import {loadData} from '../src/load.js';
import {prepareStage} from '../src/stage.js';
import {accept,replay} from '../solver.js';
import {makeTeam,simulate718} from '../patriot/engine.js';
import {loadouts} from '../patriot/guide.mjs';
import {fastPatriotData,patriotData} from '../patriot/data.mjs';
import {simulate} from '../battle-sim.js';
const isolated=mkdtempSync(join(tmpdir(),'ark-quick-test-'));
process.env.ARK_LIBRARY=isolated;
const data=loadData(),ref=data.meta.commit;
const db=existsSync(join(store,'catalog.sqlite'))?openDB():null;
const dbTest=db&&row(db,'SELECT 1 FROM versions WHERE rev=?',ref)?test:test.skip;
after(()=>db?.close());
const read=p=>JSON.parse(readFileSync(join(project,p),'utf8'));
const {data:d}=read('patriot/snapshot.json');
const pick=id=>loadouts().find(x=>x.id==='example-718-'+id);
const simulateCase=(c,options={})=>simulate718(d,makeTeam(d,c.plan,c.request),{trace:true,...options});
test('自忍、单人、单核与关卡装置不能互相冒充',()=>{
  assert.deepEqual(parseRequest('1-7，煌单人'),{stage:'1-7',challenge:'solo',required:['煌']});
  assert.equal(parseRequest('SK-1，自忍，观赏优先').prefer,'show');
  assert.equal(parseRequest('1-7，能天使单核').core,'能天使');
  assert.equal(parseRequest('7-18，最多四枚地雷').maxDevices,4);
  assert.equal(parseRequest('7-18，双人，允许地雷').maxOperators,2);
  assert.throws(()=>parseRequest('1-7，自忍，单人'),/冲突/);
  assert.throws(()=>parseRequest('7-18，允许地雷，不点装置'),/冲突/);
  const s=prepareStage(data,'1-7').s;
  for(const q of ['单人，固定两人','自忍，摆完挂机','单核，精一55','单核，必带煌、能天使','单核，最多一人','单核，禁用六星','莱恩哈特单核'])
    assert.throws(()=>roster(data,s,parseRequest('1-7，'+q)));
  const {ops}=roster(data,s,parseRequest('1-7，能天使单核，精二80'));
  assert.equal(ops.filter(o=>o.rarity===6).length,1);
  assert(ops.filter(o=>o.rarity!==6).every(o=>o.rarity<=3&&o.elite<=1&&o.level<=55));
  assert.throws(()=>replay(data,{stage:'1-7',challenge:'single_core'},getRecord('example-1-7-low').plan),/六星/);
});
test('自忍每帧最多一人，技能实际执行，零受伤，撤退后可以同格换人',()=>{
  const g=getRecord('example-sk1-relay');
  const film=recording(data,g.request,g.plan),{track:t}=film;
  assert(t.perfect&&t.peakSlots===1&&t.damageEvents===0&&t.performed);
  assert.deepEqual(t.actions.map(a=>a.at),[1,31,33,58,78,80]);
  assert.deepEqual(t.units.map(a=>a.kills),[8,8,6]);
  assert(t.frames.every(f=>f.allies.filter(a=>a?.[0]>0).length<=1&&f.dp>=0&&f.dp<=99));
  assert.equal(frameAt(film,32).allies[0][4],'retired');
  assert.equal(frameAt(film,32).dp,36);
  assert.equal(frameAt(film,33).dp,17);
  assert.equal(frameAt(film,58).allies[1][4],'buff');
  assert.equal(frameAt(film,78).allies[1][4],'retired');
  assert(!accept({...g.request,finishBy:180},{...t,damageEvents:1}));
  assert(!accept({...g.request,finishBy:180},{...t,peakSlots:2}));
  assert(!accept({...g.request,finishBy:180},{...t,performed:false}));
  const p=structuredClone(g.plan);p[1].skillAt=54;
  assert.throws(()=>replay(data,g.request,p),/技力不足/);
  p[1].earliest=30;assert.throws(()=>replay(data,g.request,p),/先撤|腾出地块/);
  assert.throws(()=>replay(data,{stage:'SK-1'},g.plan),/仅允许部署/);
  const ctx=film.ctx,{ops}=roster(data,ctx.s,g.request);
  const unplayed=structuredClone(g.plan);unplayed[0].retreatAt=2;
  assert(!simulate(ctx,ops,unplayed,{delay:5}).perfect);
});
test('观赏性对照能复现漏怪和开技窗口',()=>{
  const g=getRecord('example-08-relay'),ctx=prepareStage(data,g.stage),{ops}=roster(data,ctx.s,g.request);
  for(const [at,leaks] of [[59,0],[64,0],[68,0],[69,1],[null,15]]){
    const p=structuredClone(g.plan);if(at===null)delete p[1].skillAt;else p[1].skillAt=at;
    const r=simulate(ctx,ops,p);
    assert.equal(r.leaks,leaks);
  }
  const h=getRecord('example-17-core'),c=prepareStage(data,h.stage),pool=roster(data,c.s,h.request);
  assert.equal(simulate(c,pool.ops,h.plan.slice(0,1)).leaks,5);
  assert.equal(simulate(c,pool.ops,h.plan.slice(1)).leaks,9);
});
test('7-18 两条血只记一个击杀，两个阶段与伤害守恒',()=>{
  const item=pick('three'),m=simulateCase(item);
  assert(m.eligible);assert.equal(m.kills,45);
  assert.deepEqual([m.damage1,m.damage2],[45000,45000]);
  assert.equal(m.outcomes.filter(x=>x.tag==='boss').length,1);
  assert.equal(m.phases.rise-m.phases.first,60);
  assert.equal(m.phases.vulnerable-m.phases.rise,15);
  assert.equal(m.phases.blockHp,9567);
  assert.deepEqual(m.steps.map(x=>x.at),[14,30,49]);
  assert.equal(m.units[0].atk,6037);
  assert.equal(m.lowHP.hp,3503);
  const reserve=simulateCase(pick('two-drops'));
  assert.equal(reserve.steps.length,2);assert.equal(reserve.used,3);
  assert.equal(simulateCase(item,{delay:7}).leaks,1);
});
test('7-18 双人装置成本、计时、触发、增伤和边界',()=>{
  const a=pick('device'),z=simulateCase(a,{capture:true,frameSkip:1});
  assert.equal(z.used,2);assert.equal(z.kills,45);assert(z.eligible);
  assert.deepEqual(z.devices.map(x=>x.at),[42,54,66,78]);
  assert.deepEqual(z.devices.map(x=>x.dp),[12,19,26,33]);assert.equal(z.frames[78*30].dp,28);
  assert.deepEqual(z.devices.map(x=>x.hits[0].id),[26,26,28,1]);
  assert.equal(z.devices[3].trigger,103);assert.equal(z.devices[3].hits[0].loss,3000);
  const late=structuredClone(a);late.request.devices.at(-1).at=175;
  const trial=simulateCase(late,{capture:true,frameSkip:1});
  assert.equal(trial.frames[175*30].dp,94);
  assert.equal(z.phases.blockHp,408);assert.equal(z.damage1,45000);assert.equal(z.units[0].boss1,42000);
  assert.equal(z.phases.hits,4);assert.equal(z.lowHP.hp,6478);
  for(const overrides of [{maxCost:59},{finishBy:77},{maxDevices:3},{maxOperators:1},{bench:['斯卡蒂']}]){
    assert.throws(()=>makeTeam(d,a.plan,{...a.request,...overrides}));
  }
  for(const cells of [[{cell:'B2',at:45}],[{cell:'B7',at:45}],[{cell:'B3',at:31}],[{cell:'E2',at:40},{cell:'C2',at:46}]]){
    assert.throws(()=>makeTeam(d,a.plan,{...a.request,devices:cells}));
  }
  assert.equal(simulateCase({...a,request:{...a.request,devices:a.request.devices.slice(0,3)}}).eligible,false);
  const noDevice={...a.request};delete noDevice.challenge;delete noDevice.maxDevices;delete noDevice.devices;
  assert(!simulateCase({...a,request:noDevice}).eligible);
  assert.equal(simulateCase(pick('trio-device')).eligible,true);
});
test('同版本与摘要门槛、失败反馈和重复存档',()=>{
  const list=examples();assert.equal(new Set(list.map(g=>g.id)).size,list.length);
  assert(list.every(validStamp));const g=getRecord('example-17-solo');
  assert(!validStamp({...g,notes:'另一方案'}));
  const trials=[{id:g.id,revision:g.revision,recorded:'2026-01',rev:ref,result:'failed'}];
  assert.deepEqual(skipFailed([g],trials,ref),[]);
  assert.deepEqual(skipFailed([g],trials,'other'),[g]);
  const s={id:g.stageId,code:g.stage,rev:ref};
  const hit=(q={},a=g)=>reuse(s,data,{...g.request,...q},[a],1).picked.length;
  assert.equal(hit(),1);assert.equal(hit({level:55}),0);
  assert.equal(hit({exclude:['煌']}),0);
  assert.equal(hit({maxCost:23}),0);
  assert.equal(hit({finishBy:13}),0);
  assert.equal(hit({challenge:'idle'}),0);
  assert.equal(hit({},{...g,model:'obsolete'}),0);
  assert.equal(hit({},{...g,rev:'obsolete'}),0);
  assert.equal(hit({},{...g,summary:{...g.summary,grid:[0,96]}}),0);
  assert.equal(hit({},{...g,notes:'tampered'}),0);
});
dbTest('数据库抽取与发布加速快照一致，模拟存档可按原版本重放',()=>{
  assert.deepEqual(fastPatriotData(db,ref),d);
  assert.deepEqual(JSON.parse(JSON.stringify(patriotData(db,ref))),d);
  assert.equal(d.rev,ref);
  for(const g of ['example-718-device','example-sk1-relay','example-17-core'].map(k=>getRecord(k))){
    assert.equal(verifyRecord(db,g).changed,false);
    assert.match(recordViewer(db,g),/id="payload"/);
  }
  const s=oneStage(db,{stage:'7-18',ref}),g=getRecord('example-718-three');
  for(const q of [{trust:false},{maxOperators:2},{required:['安哲拉']},{exclude:['斯卡蒂']},{bench:['斯卡蒂']},
    {training:{乌尔比安:{module:'X3'}}},{training:{歌蕾蒂娅:{level:50}}},{training:{乌尔比安:{potential:3}}}]){
    assert.equal(reuse(s,d,{...g.request,...q},[g],1).picked.length,0);
  }
});
dbTest('AI 默认首解按条件选取，缓存命中仍实际复算',async()=>{
  const cases=[['7-18，最多3人，少人优先','example-718-three'],['7-18，最多2人，允许地雷','example-718-device'],
    ['SK-1，自忍，观赏优先','example-sk1-return'],['SK-1，自忍，最多2人','example-sk1-return'],['SK-1，自忍，最多2人，禁止再部署','example-sk1-pair'],
    ['1-7，煌单人','example-17-solo'],['1-7，单人，禁用煌','example-17-savage'],
    ['1-7，能天使单核，精二80，最多2人','example-17-core'],['1-7，能天使单核，最多3人','example-17-core-3'],
    ['1-7，最多4人，三星及以下','example-1-7-low']];
  for(const [text,id] of cases){
    const r=await call('solve',{text,ref,save:true});
    assert.equal(r.state,'candidate',text);assert(r.search.cacheHit,text);assert.equal(r.search.checked,1);
    assert.equal(r.search.stressRuns,0);assert(r.search.reusedTests>=100);
    assert.equal(r.solutions[0].saved.id,id);assert(r.solutions[0].saved.duplicate);
  }
  assert.equal(personal('guides').length,0);
  for(const text of ['7-18，单人','7-18，自忍','7-18，单核','1-7，允许地雷']){
    assert.equal((await call('solve',{text,ref})).state,'unsupported');
  }
  const r=await call('solve',{text:'7-18，最多2人，不用地雷',ref});
  assert(!r.search.cacheHit);assert.equal(r.state,'not_found');
  const reduced=await call('solve',{ref,stage:'7-18',request:{challenge:'device',maxOperators:2,training:{歌蕾蒂娅:{skillLevel:7}}}});
  assert(reduced.search.cacheHit);assert.equal(reduced.solutions[0].origin.id,'example-718-device-sl7');
  assert.equal(reduced.solutions[0].archivedSensitivity.total,1024);
  const g=await call('solve',{ref,text:'SK-1，自忍',title:'自忍存档往返',save:true});
  assert(g.solutions[0].saved.id.startsWith('g-'));
  assert.deepEqual(g.solutions[0].summary.split.map(a=>a.kills),[5,12,5]);
  assert(!verifyRecord(db,getRecord(g.solutions[0].saved.id)).changed);
});
dbTest('禁用攻略库后能独立搜出自忍、单人、单核和 7-18 双人解',async()=>{
  for(const text of ['SK-1，自忍','1-7，单人','1-7，能天使单核，最多3人','7-18，最多2人，允许地雷']){
    const r=await call('solve',{ref,text,useLibrary:false});
    assert(!r.search.cacheHit);assert(r.search.screened>0);assert.equal(r.search.libraryAttempts,0);
    assert.equal(r.state,'candidate',text);
    const x=r.solutions[0];
    assert.equal(x.summary.kills,x.summary.total);
    if(x.summary.actions){assert.equal(x.summary.damageEvents,0);assert.equal(x.summary.peakSlots,1);}
    if(text.startsWith('7-18'))assert.equal(x.summary.devices.length,4);
  }
  const a=await call('solve',{text:'1-7，煌单人',ref,effort:'deep',solutions:1,budget:20,finalists:2});
  assert.equal(a.search.cacheHit,false);assert(a.search.screened>0);
});
dbTest('0.3.0 备份允许仅模型版本不同的例子，其他改动拒绝',()=>{
  const {id,saved,digest,revision,...payload}=getRecord('example-1-7-low');
  const path=join(isolated,'old.json');
  function put(example,version='0.3.0'){
    const body={version,format:'ark-guides/1',guides:[],trials:[],references:[{id,digest:contentId(example)}]};
    writeFileSync(path,JSON.stringify({...body,digest:contentId(body)}));
  }
  const v3={...payload,model:'0.3.0'};put(v3);
  assert.equal(restore(db,path,{preview:true}).added,0);
  put({...payload,model:'0.4.0'},'0.4.0');assert.equal(restore(db,path,{preview:true}).added,0);
  put({...v3,notes:'different'});assert.throws(()=>restore(db,path,{preview:true}),/引用/);
});
