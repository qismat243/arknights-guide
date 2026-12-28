import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,existsSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {openDB,project,store,version,getMeta,setMeta,transaction,row,revStats,snapshotFiles} from '../catalog/db.mjs';
import {supportedPath,contentId,manifest,gitId,archiveReader,getRemote} from '../catalog/source.mjs';
import {install,measure,delta,switchTo,syncRemote} from '../catalog/sync.mjs';
import {findStages,findEntities,oneStage,oneEntity,entityDetail,getStage,decodeCell,coordinate,modes,previewMap} from '../catalog/query.mjs';
import {summarize} from '../catalog/indexer.mjs';
import {makeRuntime} from '../catalog/runtime.mjs';
import {inspectClient} from '../catalog/client.mjs';
import {prepareStage,label} from '../src/stage.js';
import {supportedStages as adaptedStages} from '../catalog/query.mjs';
import {profiles,extraProfiles} from '../src/roster.js';
import {stressGrid} from '../src/checks.js';
import {recording,frameAt} from '../src/playback.js';
import {saveGuide,recordTrial,listGuides,viewRecord,getRecord,verifyRecord,freshness,recordViewer} from '../library/archive.mjs';
import {restore,backup} from '../library/backup.mjs';
import {call,tools} from '../ai/tools.mjs';
import {createHub} from '../scripts/hub.mjs';

const tmp=mkdtempSync(join(tmpdir(),'ark-guide-test-'));
process.env.ARK_LIBRARY=join(tmp,'guides');
process.env.ARK_BACKUPS=join(tmp,'backups');
const path=join(store,'catalog.sqlite'),has=existsSync(path);
const dataTest=has?test:test.skip;
const db=has?openDB():null;
const pinned='9aeb1e8b025ba6719a299dd915161b92a989af3e';
const previous='a4a8be6de10f69f96490c0d3e7282759b8b0941c';
const hasRev=rev=>has&&row(db,'SELECT 1 FROM versions WHERE rev=?',rev);
const both=hasRev(pinned)&&hasRev(previous)?test:test.skip;
const ref=hasRev(pinned)?pinned:has?version(db):null;
const exampleTest=hasRev(pinned)?test:test.skip;
const loader=p=>JSON.parse(readFileSync(p,'utf8'));
after(()=>db?.close());
test('不可信路径、残缺文件树和错误归档不会被接纳',()=>{
  for(const s of ['../x','levels/obt/../../file.json','file:///C:/x','README.md','levels/activities/a/env.cmd','story/a.json'])assert.equal(supportedPath(s),false,s);
  assert(supportedPath('levels/activities/act56side/level_act56side_01.json'));
  assert.throws(()=>manifest({sha:pinned,truncated:true,tree:[]}),/不完整/);
  assert.throws(()=>manifest({sha:pinned,truncated:false,tree:[]}),/清单缺/);
  assert.throws(()=>archiveReader(Buffer.alloc(70),pinned),/ZIP/);
  assert.equal(gitId(Buffer.alloc(0)),'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
});
test('数据导入失败执行事务回滚，旧版本与对象表完整保留',()=>{
  const b=openDB({path:join(tmp,'rollback.sqlite'),create:true});
  try{
    setMeta(b,'active','old');
    const raw=Buffer.from('ok'),f={path:'excel/data_version.txt',sha:gitId(raw),size:2};
    const files=[f,{path:'excel/stage_table.json',sha:gitId(Buffer.from('no')),size:2}];
    const m={commit:pinned,digest:contentId(files),files};
    assert.throws(()=>install(b,m,()=>({raw})),/清单不一致/);
    for(const name of ['versions','blobs','files'])assert.equal(row(b,'SELECT count(*) AS n FROM '+name).n,0);
    assert.equal(getMeta(b,'active'),'old');
    assert.throws(()=>install(b,m,()=>({raw}),{},'changed'),/已更改/);
    assert.throws(()=>switchTo(b,'../'),/提交号/);
    assert.throws(()=>transaction(b,()=>{setMeta(b,'active','new');throw Error('stop');}),/stop/);
    assert.equal(getMeta(b,'active'),'old');
  }finally{b.close();}
});
test('检查上游遵循限流、304 和小文件压缩开销，出错保留旧版',async t=>{
  const p=join(tmp,'check.sqlite'),b=openDB({path:p,create:true});
  setMeta(b,'active',pinned);setMeta(b,'remote',pinned);setMeta(b,'etag','"version"');
  b.close();
  const fake=t.mock.method(globalThis,'fetch',async (url,{headers})=>{
    assert.equal(headers['If-None-Match'],'"version"');
    return new Response(null,{status:304});
  });
  const once=await syncRemote({dbPath:p,check:true});
  assert.equal(once.state,'unchanged');assert.equal(once.transferFiles,0);
  fake.mock.mockImplementation(async()=>new Response(null,{status:403}));
  await assert.rejects(syncRemote({dbPath:p}),e=>e.code==='UPSTREAM_LIMIT');
  assert.equal(fake.mock.callCount(),2);
  const c=openDB({path:p});assert.equal(version(c),pinned);c.close();
  fake.mock.mockImplementation(async()=>new Response('ok',{headers:{'content-encoding':'gzip','content-length':'22'}}));
  assert.equal((await getRemote('https://example.invalid',{limit:2,attempts:1})).body.toString(),'ok');
  fake.mock.mockImplementation(async()=>new Response('too much'));
  await assert.rejects(getRemote('https://example.invalid',{limit:2,attempts:1}),/限制/);
});
test('数值枚举可显示地形，AA 列往返维持从左上角数的坐标',()=>{
  const l={mapData:{tiles:[{tileKey:'tile_floor',buildableType:0,passableMask:3},{tileKey:'tile_road',buildableType:1,passableMask:3},{tileKey:'tile_wall',buildableType:2,passableMask:2}],map:[[0,1,2]]}};
  const m=summarize(l);assert.equal(m.ground,1);assert.equal(m.high,1);
  assert.equal(previewMap(l).symbols[0],'.mh');
  assert.deepEqual(decodeCell('AA3'),{col:26,screenRow:2});assert.equal(coordinate({row:3,col:26},6),'AA3');
  for(const bad of ['A0','3B','../../a','Z-2'])assert.throws(()=>decodeCell(bad));
});
dataTest('关卡、干员与多玩法均有独立资料索引',()=>{
  const data=revStats(db,ref).stats;
  assert.equal(data.levelFiles,data.mapOnly+data.mapsWithNamedRefs);
  assert.equal(data.operator,data.obtainable+data.special+data.form);
  assert.equal(findEntities(db,{ref,modeled:true,limit:1}).total,Object.keys({...profiles,...extraProfiles}).length);
  assert.equal(findStages(db,{ref,adapted:true}).total,Object.keys(adaptedStages).length);
  assert.equal(modes(db,ref).find(m=>m.mode==='rogue').adapted.length,0);
  assert(findStages(db,{ref,mode:'肉鸽',kind:'replacement'}).total>0);
  assert(findStages(db,{ref,mode:'生息',kind:'submap'}).total>0);
  assert(findEntities(db,{kind:'rogueItem',ref}).total>100);
  assert.equal(entityDetail(db,{ref,id:'克洛丝'}).skills[0].type,'AUTO');
  assert.throws(()=>oneEntity(db,ref,'operator','阿米娅'),e=>e.code==='AMBIGUOUS_ENTITY');
  assert.equal(entityDetail(db,{ref,id:'char_1001_amiya2'}).category,'form');
  assert.equal(entityDetail(db,{kind:'skill',id:'skchr_kroos_1',ref}).levels.length,7);
  assert(entityDetail(db,{kind:'module',id:'uniequip_002_amiya',ref}).stats.length>0);
  assert.equal(entityDetail(db,{kind:'enemy',id:'enemy_10147_nsbomb',ref}).levels[0].attributes.maxHp,7000);
  assert.throws(()=>findStages(db,{limit:101}),/limit/);
  assert.equal(findStages(db,{query:"' OR 1=1 --"}).total,0);
});
exampleTest('同名活动、主线环境、突袭与源文件缺失时的处理',async()=>{
  assert.throws(()=>oneStage(db,{ref,stage:'DS-1'}),e=>e.code==='AMBIGUOUS_STAGE'&&e.candidates.length===2);
  assert.equal(oneStage(db,{ref,stage:'DS-1',group:'act56side'}).id,'act56side_01');
  assert.throws(()=>oneStage(db,{ref,stage:'10-2'}),/匹配/);
  assert.equal(oneStage(db,{ref,stage:'10-2',environment:'EASY'}).kind,'unresolved');
  assert.equal(oneStage(db,{ref,stage:'1-7'}).id,'main_01-07');
  const challenge=getStage(db,{ref,stage:'DS-EX-8',difficulty:'FOUR_STAR',view:'all'});
  assert.equal(challenge.id,'act56side_ex08#f#');assert(challenge.map&&challenge.routes.total);
  assert.equal((await call('solve',{ref,stage:challenge.id})).state,'unsupported');
  assert.equal((await call('solve',{ref,stage:'2-10'})).solutions.length,0);
  assert.equal(findStages(db,{ref,mode:'activity',limit:1}).items[0].code,'UR-1');
  const s=getStage(db,{ref,stage:'UR-1',view:'all'});
  assert.equal(s.summary.nominalSpawns,38);assert.equal(s.summary.nominalTargets,30);
  assert.equal(s.summary.nonTargets,8);assert(s.map.terrain.some(t=>t.name.includes('浮空')));
});
both('真实两版快照的增量、回退、条件请求及变更范围',async()=>{
  const d=delta(db,{from:previous,to:pinned});
  assert.deepEqual(d.counts,{added:16,modified:28});
  assert.equal(delta(db,{kind:'operator',from:previous,to:pinned}).total,0);
  assert.equal(delta(db,{kind:'file',from:previous,to:pinned}).total,32);
  const files=snapshotFiles(db,pinned);
  const testFile=join(tmp,'switch.sqlite');
  copyFileSync(path,testFile);
  const b=openDB({path:testFile,write:true});
  try{
    assert.equal(switchTo(b,previous.slice(0,9)).active,previous);
    assert.equal(version(b),previous);
    const v=measure(b,{commit:pinned,files});
    assert.deepEqual([v.added.length,v.changed.length,v.unchanged,v.needed.length],[8,24,4163,0]);
    const known=await syncRemote({dbPath:testFile,ref:pinned});
    assert.equal(known.state,'already_imported');assert.equal(version(b),previous);
    switchTo(b,pinned);assert.equal(version(b),pinned);
    const same=await syncRemote({dbPath:testFile,ref:pinned});
    assert.equal(same.transferFiles,0);
    assert.equal(freshness(b,getRecord('example-1-7-low'),previous).state,'same-inputs');
    assert.deepEqual(freshness(b,getRecord('example-ur-1'),previous).changes,['stage:act47side_01']);
    assert.equal(listGuides(b,{ref:previous,needsReview:true}).total,2);
  }finally{b.close();}
});
dataTest('未安装客户端可以正常使用独立数据库',async()=>{
  const c=await inspectClient(db,{ref},join(tmp,'no-client'));assert(!c.available);
  assert.equal(c.rev,ref);
});
exampleTest('活动机制与回放定位可重放，错位或改动能力时必须拒算',()=>{
  const d=makeRuntime(db,ref,['act47side_01','act56side_01']);
  const ur=prepareStage(d,'UR-1');
  assert.equal(ur.total,30);assert.equal(ur.events.at(-1).rawTime,162);
  assert.equal(ur.s.sky.balloons.length,8);
  assert.equal(new Set(stressGrid(ur.s).map(s=>JSON.stringify(s))).size,96);
  const g=getRecord('example-ds-1'),m=recording(d,g.request,g.plan);
  assert.equal(m.track.kills,13);assert.equal(m.track.units.reduce((a,b)=>a+b.sleeps,0),5);
  assert(m.track.frames.some(f=>f.allies.some(a=>a?.[3]>0)));
  assert.deepEqual(frameAt(m,38.1),frameAt(m,38.1));
  assert.equal(frameAt(m,m.duration).kills,13);
  const c=structuredClone(d);delete c.stages[0].sky;
  assert.throws(()=>prepareStage(c,'UR-1'),/缺失/);
  for(const p of g.plan)assert.equal(label(m.ctx.s,p),g.steps.find(s=>s.name===p.name).cell);
});
exampleTest('关内独立敌人、等级覆盖、非计数单位均可追溯',async()=>{
  const local=(await call('stage_enemies',{ref,stage:'act56side_ex01',id:'enemy_10251_dctpmg_a'})).items[0];
  assert.equal(local.usesDatabase,false);assert.equal(local.data.attributes.maxHp,15000);
  assert.equal(local.data.skills.length,2);assert(local.data.name.includes('巫师'));
  const changed=(await call('stage_enemies',{ref,stage:'act56side_ex08',id:'enemy_1599_dctwch'})).items[0];
  assert.equal(changed.level,1);assert(changed.usesDatabase&&changed.hasOverrides);
  assert.equal(changed.data.attributes.maxHp,75000);assert.equal(changed.data.talentBlackboard.length,26);
  const friendly=(await call('stage_enemies',{ref,stage:'UR-1',id:'enemy_10153_nsblon'})).items[0];
  assert.equal(friendly.data.lifePointReduce,0);
});
exampleTest('表内出怪预览按波计时，不把非计数对象和分支当作实际击杀数',async()=>{
  const a=await call('spawn_timeline',{ref,stage:'1-7',limit:10});
  assert.equal(a.total,41);assert.equal(a.duration,118);assert.equal(a.next,10);
  assert.deepEqual([a.items[0].start,a.items[0].end],['K2','A4']);
  const b=await call('spawn_timeline',{ref,stage:'UR-1'});
  assert.equal(b.total,38);assert.equal(b.nominalTargets,30);assert.equal(b.duration,162);
  assert.equal(b.items.filter(x=>x.nonTarget).length,8);
  const c=await call('spawn_timeline',{ref,stage:'act56side_ex08',wave:2});
  assert.equal(c.waveCount,2);assert.equal(c.total,19);assert(c.warnings.length>0);
  await assert.rejects(call('spawn_timeline',{ref,stage:'1-7',wave:2}),/波次/);
});
both('批量计算保留歧义和未适配状态，批量复核不会默认修改文件',async()=>{
  const b=await call('solve_batch',{ref:pinned,stages:['1-7','DS-1','act56side_ex08','2-10'],request:{maxOperators:4,maxRarity:3},budget:3,finalists:1});
  assert.equal(b.counts.candidate,1);assert.equal(b.counts.error,1);assert.equal(b.counts.unsupported,1);
  assert.equal(b.counts.not_found,1);assert.equal(b.items[3].stageId,'main_02-10');assert(b.items[3].search.screened>0);
  assert.equal(b.items[0].steps.length,4);assert.equal(b.items[0].saved,null);
  const t=await call('solve_batch',{ref:pinned,group:'act47sre',limit:2,offset:12});
  assert.equal(t.total,17);assert.equal(t.next,14);assert.equal(t.counts.unsupported,2);
  const check=await call('revalidate_batch',{ref:previous,stage:'UR-1'});
  assert.equal(check.matchedBefore,2);assert.equal(check.remaining,2);assert(check.items.every(i=>!i.saved&&i.state==='candidate'));
  await assert.rejects(call('solve_batch',{stages:[],group:'x'}));
});
both('字段级差异可以区分复刻重命名、关卡新增和干员未变',async()=>{
  const p={from:previous,to:pinned};
  const change=await call('compare',{...p,id:'act47side_01'});
  assert(change.items.some(f=>f.path==='metadata.topic'&&f.after.endsWith('复刻')));
  assert(change.items.some(f=>f.path==='options.reachableCheckIgnoreStartTile'&&f.after===false));
  assert.equal(change.sections.waves,undefined);
  assert.equal((await call('compare',{...p,id:'char_103_angel',kind:'operator'})).total,0);
  assert.equal((await call('compare',{...p,id:'act56side_ex01'})).change,'added');
});
exampleTest('完整干员目录可用于名单检查，未建模干员不会进入战斗',async()=>{
  const query=required=>call('solve',{ref,stage:'1-7',request:{required},budget:5});
  await assert.rejects(query(['维什戴尔']),/未建模/);
  await assert.rejects(query(['随便测试名字']),/未知干员/);
  const x=await call('solve',{ref,stage:'1-7',request:{allow:['克洛丝','米格鲁','安德切尔','史都华德','维什戴尔']},budget:2,finalists:1,solutions:1});
  assert.deepEqual(x.unmodeled,['维什戴尔']);assert.equal(x.state,'candidate');
});
exampleTest('指定部署从屏幕坐标准确往返并保存调整时间，允许保存失败案例',async()=>{
  const g=getRecord('example-ur-1'),plan=g.steps.map(p=>({name:p.name,cell:p.cell,facing:p.facing,earliest:p.at+3}));
  const a=await call('simulate',{ref,request:g.request,plan,save:true});
  assert.equal(a.summary.kills,30);assert.equal(a.summary.finish,58);assert.equal(a.steps[2].cell,'F2');
  assert.equal(a.steps[0].at,7);
  assert.deepEqual(a.steps.map(p=>[p.row,p.col]),g.plan.map(p=>[p.row,p.col]));
  const neg=await call('simulate',{ref,stage:'1-7',plan:[{name:'克洛丝',cell:'B3',facing:'E',earliest:90}],save:true});
  assert.equal(neg.state,'failed');assert.equal(getRecord(neg.saved.id).kind,'negative');
  await assert.rejects(call('simulate',{ref,stage:'1-7',plan:[{name:'克洛丝',cell:'Z99',facing:'E'}]}));
  await assert.rejects(call('simulate',{ref,stage:'1-7',plan:[{name:'克洛丝',cell:'B3',facing:'E',skill:2}]}));
});
exampleTest('约束搜索重算存档布局，禁用角色和名单限制有效',async()=>{
  const a=await call('solve',{ref,text:'1-7，最多4人，三星及以下，零漏怪',budget:125,finalists:3,solutions:1});
  assert.equal(a.state,'candidate');assert.equal(a.solutions[0].summary.leaks,0);
  assert(a.solutions[0].steps.length<=4);assert.equal(a.solutions[0].saved,null);
  const b=await call('solve',{ref,stage:'1-7',request:{allow:['芬'],maxOperators:1},budget:25,solutions:1});
  assert.equal(b.solutions.length,0);assert.equal(b.state,'not_found');
  await assert.rejects(call('solve',{ref,stage:'1-7',request:{allowed:true}}),/不支持字段/);
  await assert.rejects(call('solve',{ref,stage:'1-7',text:'1-1，最多4人'}),/不一致/);
  await assert.rejects(call('solve',{stage:'1-7',request:{maxLeaks:1}}));
  await assert.rejects(call('stage_detail',{stage:'DS-1',ref}),/匹配/);
});
exampleTest('任意玩法可保存笔记，修订保护、重复去重、版本反馈和安全导出',async()=>{
  const input={stage:'ro1_b_1',ref,title:'集成战略测试笔记',notes:'隔离环境，无实战',tags:['临时测试'],context:{floor:3,relics:['sample']}};
  const g=saveGuide(db,input);assert.equal(g.revision,1);
  assert(saveGuide(db,input).duplicate);
  const h=saveGuide(db,{...input,prior:{id:g.id,revision:1},notes:'修订'});
  assert.equal(h.revision,2);assert.throws(()=>saveGuide(db,{...input,prior:{id:g.id,revision:1}}),/已变化/);
  assert.equal(getRecord(g.id,1).notes,input.notes);
  assert.equal(listGuides(db,{id:g.id,history:true}).total,2);
  assert.equal(viewRecord(db,h,{ref}).playtest,'unverified');
  recordTrial(db,{ref,id:g.id,revision:1,result:'inconclusive',note:'仅隔离测试'});
  assert.equal(viewRecord(db,g,{ref}).playtest,'inconclusive');assert.equal(viewRecord(db,h,{ref}).playtest,'unverified');
  assert.throws(()=>getRecord('../../outside'));
  assert.throws(()=>recordViewer(db,h),/时间轴/);
  assert.throws(()=>recordTrial(db,{ref,id:'example-ur-1',result:'passed',note:'test',leaks:1}),/冲突/);
  assert.throws(()=>saveGuide(db,{stage:'1-7',ref,title:'test',steps:[{name:'克洛丝',cell:'C4'}]}),/地块/);
  assert.throws(()=>saveGuide(db,{stage:'1-7',ref,title:'test',steps:[{name:'阿米娅',cell:'B3'}]}),/同名/);
  const z=saveGuide(db,{stage:'1-7',ref,title:'test',steps:[{operatorId:'char_002_amiya',cell:'B3',module:'uniequip_002_amiya'}]});
  assert.equal(z.steps[0].name,'阿米娅');
  const r=verifyRecord(db,getRecord('example-1-7-low'),{ref});assert(!r.changed);
  await assert.rejects(call('record_trial',{id:h.id,result:'passed',note:'bad'}),/缺少/);
  const b=backup(),first=process.env.ARK_LIBRARY;
  try{
    process.env.ARK_LIBRARY=join(tmp,'recovery');
    const simulated=restore(db,b.file,{preview:true});assert.equal(simulated.added,0);assert(simulated.planned>=4);
    assert.equal(restore(db,b.file).added,simulated.planned);assert.equal(restore(db,b.file).added,0);
    const wrong=loader(b.file);wrong.guides[0].title='修改';
    writeFileSync(join(tmp,'bad.json'),JSON.stringify(wrong));assert.throws(()=>restore(db,join(tmp,'bad.json')),/摘要/);
  }finally{process.env.ARK_LIBRARY=first;}
});
dataTest('MCP 标准输入输出、版本握手和错误处理均为结构化结果',()=>{
  const modern={'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientInfo':{name:'test',version:'1'},'io.modelcontextprotocol/clientCapabilities':{}};
  const msgs=[['initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}}],['notifications/initialized'],['tools/list'],['tools/call',{name:'stages',arguments:{query:'1-7',limit:1}}],['tools/call',{name:'cli',arguments:{}}],['server/discover',{_meta:modern}],['tools/call',{_meta:modern,name:'stage_detail',arguments:{stage:'1-7'}}],['tools/list',{_meta:{'io.modelcontextprotocol/protocolVersion':'1900-01-01'}}],['ping'],['tools/call',{name:'solve',arguments:{budget:-1}}]];
  const input=msgs.map(([method,params],i)=>JSON.stringify({jsonrpc:'2.0',id:i===1?undefined:i,method,params})).join('\n')+'\n';
  const out=spawnSync(process.execPath,['ai/mcp.mjs'],{cwd:project,env:process.env,input,encoding:'utf8',timeout:30000});
  assert.equal(out.status,0,out.stderr);
  const data=out.stdout.trim().split('\n').map(x=>JSON.parse(x));assert.equal(data.length,9);
  const m=id=>data.find(x=>x.id===id);
  assert.equal(m(0).result.protocolVersion,'2025-11-25');assert.equal(m(2).result.tools.length,tools.length);
  assert.equal(m(3).result.structuredContent.items[0].code,'1-7');
  assert.equal(m(4).error.code,-32602);assert(m(5).result.supportedVersions.includes('2026-07-28'));
  assert.equal(m(6).result.resultType,'complete');assert.equal(m(7).error.code,-32022);assert.deepEqual(m(8).result,{});
  assert(m(9).result.isError);
});
dataTest('本地服务拒绝跨站、伪造令牌与路径越界，正常读取和动态回放有效',async()=>{
  const server=createHub();
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  try{
    const origin='http://127.0.0.1:'+server.address().port;
    const html=await (await fetch(origin)).text(),token=html.match(/name="ark-local" content="([a-f0-9]+)"/)[1];
    const post=(name,args={},override={})=>fetch(origin+'/api/call',{method:'POST',headers:{origin,'x-ark-local':token,'content-type':'application/json',...override},body:JSON.stringify({name,args})});
    for(const route of ['/.git/config','/store/catalog.sqlite','/generated/test.html','/../../package.json','/api/call'])assert.equal((await fetch(origin+route)).status,404);
    assert.equal((await post('status',{}, {origin:'https://example.com'})).status,403);
    assert.equal((await post('status',{}, {'x-ark-local':'bad'})).status,403);
    assert.equal((await post('switch')).status,400);
    assert.equal((await post('guide_save',{stage:'1-7',title:'tmp',path:'bad'})).status,400);
    assert.equal((await (await post('status')).json()).active,version(db));
    if(hasRev(pinned)){
      const res=await fetch(origin+'/replay/example-ds-1/1');assert.equal(res.status,200);
      assert((await res.text()).includes('id="scrubber"'));
    }
  }finally{server.closeAllConnections();await new Promise(ok=>server.close(ok));}
});
