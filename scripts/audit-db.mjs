import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {inflateRawSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {openDB,project,indexRevision,model,version,getMeta,row,rows,revStats,snapshotFiles} from '../catalog/db.mjs';
import {gitId,sha256,contentId,levelFile,supportedPath,required} from '../catalog/source.mjs';
import {findStages,findEntities,entityTypes,oneStage,getStage,cap} from '../catalog/query.mjs';
import {makeRuntime} from '../catalog/runtime.mjs';
import {examples,buildRecord} from '../library/archive.mjs';
import {adaptedStages,addedStages,challengeStages,prepareStage} from '../src/stage.js';
import {profiles,extraProfiles,roster} from '../src/roster.js';
import {replay,stress} from '../solver.js';
import {simulate} from '../battle-sim.js';
import {viewer} from '../src/viewer.js';
import {verifyPublished} from './check-published.mjs';
import {guideSVG} from '../src/diagram.js';
const db=openDB(),active=version(db);
const read=name=>readFileSync(join(project,name),'utf8').replaceAll('\r\n','\n');
const json=name=>JSON.parse(read(name));
const lite=json('data/source-status.json');
assert.equal(getMeta(db,'indexRevision'),indexRevision,'请先运行 npm run reindex');
assert.equal(row(db,'PRAGMA quick_check').quick_check,'ok');
assert.equal(rows(db,'PRAGMA foreign_key_check').length,0);
let bytes=0,blobs=0;
for(const b of db.prepare('SELECT hash,size,packed,sha256 FROM blobs').iterate()){
  const buf=inflateRawSync(b.packed,{maxOutputLength:b.size+1});
  assert.equal(buf.length,b.size);
  assert.equal(gitId(buf),b.hash,'损坏的 Git 对象 '+b.hash);
  assert.equal(sha256(buf),b.sha256,'SHA256 不一致 '+b.hash);
  bytes+=b.size;blobs++;
}
console.log('SQLite 完整性与外键通过。逐一核验',blobs,'个对象，原文',bytes,'字节。');
for(const {rev} of rows(db,'SELECT rev FROM versions ORDER BY built')){
  const {digest,stats}=revStats(db,rev);
  const files=snapshotFiles(db,rev),seen=new Set(files.map(f=>f.path));
  assert.equal(digest,contentId(files));
  assert.equal(files.length,seen.size);
  for(const k of required)assert(seen.has(k),k);
  for(const f of files)assert(supportedPath(f.path),f.path);
  assert.equal(files.filter(f=>levelFile(f.path)).length,stats.levelFiles);
  assert.equal(stats.levelFiles,stats.mapsWithNamedRefs+stats.mapOnly);
  assert.equal(row(db,'SELECT count(DISTINCT level) AS n FROM stages WHERE rev=? AND hash IS NOT NULL',rev).n,stats.levelFiles);
  assert.equal(row(db,"SELECT count(*) AS n FROM stages s LEFT JOIN files f ON s.rev=f.rev AND f.path='levels/'||s.level||'.json' LEFT JOIN maps m ON s.hash=m.hash WHERE s.rev=? AND s.hash IS NOT NULL AND (m.hash IS NULL OR f.hash IS NULL OR f.hash<>s.hash)",rev).n,0);
  assert.equal(findStages(db,{ref:rev,limit:1}).total,stats.stageRecords);
  for(const kind of entityTypes)assert.equal(findEntities(db,{ref:rev,kind,limit:1}).total,stats[kind]??0);
  assert.equal(stats.obtainable+stats.special+stats.form,stats.operator);
  console.log(rev.slice(0,10),files.length,'份源文件，',stats.levelFiles,'张关卡文件，',stats.operator,'条干员记录。');
}
const runtime=makeRuntime(db,active),ids=Object.keys(adaptedStages);
const everyName=rows(db,"SELECT name FROM entities WHERE rev=? AND kind='operator' AND category='obtainable'",active).map(t=>t.name);
const allRoster=makeRuntime(db,active,['main_01-07'],{rosterNames:everyName});
assert.equal(allRoster.operators.length,everyName.length);
console.log('已读取全部可获取干员面板与技能',everyName.length,'名。');
assert.equal(runtime.stages.length,ids.length);
assert.equal(findEntities(db,{ref:active,kind:'operator',modeled:true,limit:1}).total,Object.keys({...profiles,...extraProfiles}).length);
for(const id of ids){
  const s=oneStage(db,{stage:id,ref:active});assert.equal(cap(s),'approximate');
  const ctx=prepareStage(runtime,s.code);
  const stage=getStage(db,{stage:id,ref:active});
  assert.equal(stage.summary.nominalTargets,ctx.total,id+' 目标数异常');
}
console.log('内置模型',ids.length,'关，常规个人求解池',Object.keys({...profiles,...extraProfiles}).length,'名干员。');
const list=examples().filter(g=>g.stageId!=='main_07-16'&&!g.request.challenge),reqs=json('requests/collection.json');
assert.equal(new Set(list.map(x=>x.id)).size,list.length);
assert.deepEqual([...new Set(list.map(x=>x.stageId))].sort(),ids.filter(id=>!Object.hasOwn(addedStages,id)).sort());
const challenge=makeRuntime(db,active,Object.keys(challengeStages));
for(const [id,code] of Object.entries(challengeStages)){
  const stage=getStage(db,{ref:active,stage:id}),ctx=prepareStage(challenge,code);
  assert.equal(ctx.s.id,id);
  assert.equal(stage.difficulty,'FOUR_STAR');assert.equal(stage.support,'approximate');
  assert.equal(ctx.s.options.maxLifePoint,1);assert.equal(ctx.total,stage.summary.nominalTargets);
}
assert.equal(list.length,reqs.length);
let checks=0,grids=0,good=0,sky=0;
const dataCache=new Map(),pages={'DS-1':[],'UR-1':[]};
for(const g of list){
  assert.equal(g.model,model);
  const input=reqs.find(x=>x.id===g.id);assert(input);
  assert.deepEqual(g.request,input.request);assert.deepEqual(g.plan,input.plan);
  const original=row(db,'SELECT 1 FROM versions WHERE rev=?',g.rev);
  if(!original){console.log('历史快照未安装，跳过源版本复算',g.id,g.rev);continue;}
  if(!dataCache.has(g.rev))dataCache.set(g.rev,makeRuntime(db,g.rev));
  const data=dataCache.get(g.rev),s=oneStage(db,{stage:g.stageId,ref:g.rev});
  const x=replay(data,g.request,g.plan);
  x.grid=stress(data,g.request,g.plan);
  assert(x.eligible&&x.main.perfect&&x.main.casualties.length===0,g.id);
  assert.equal(buildRecord(db,s,g,x).digest,g.digest,'模拟结果变化 '+g.id);
  checks+=x.checks.length;grids+=x.grid.total;
  if(x.allPassed&&x.grid.held===x.grid.total)good++;
  else assert(g.tags.includes('需复核'));
  if(pages[g.stage])pages[g.stage].push({title:g.title,description:g.notes,request:g.request,solution:x});
  if(g.id==='example-ur-1'){
    const ctx=prepareStage(data,g.stage),{ops}=roster(data,ctx.s,g.request);
    assert.equal(ctx.total,30);assert.equal(ctx.events.at(-1).rawTime,162);
    for(const airRadius of [.42,.62,.89])for(const bombPhase of [0,.3,.8,1.3,1.8,2.3,2.5])
    for(const enemySpeed of [.9,1,1.1])for(const slow of [1,1.1])for(const skipSkills of [false,true]){
      const t=simulate(ctx,ops,g.plan,{airRadius,bombPhase,enemySpeed,slow,skipSkills,delay:4});
      assert(t.perfect&&t.casualties.length===0,'UR-1 投弹时机压力检查失败');sky++;
    }
  }
}
for(const [code,cards] of Object.entries(pages)){
  if(!cards.length)continue;
  const rev=list.find(g=>g.stage===code).rev,db=dataCache.get(rev);
  const stage=db.stages.find(s=>s.code===code);
  verifyPublished('results/'+code+'.html',rev,cards);
  if(process.argv.includes('--check-renderer'))assert(read('results/'+code+'.html').trim()===viewer(db,stage,cards,{request:cards[0].request}).trim(),'活动动态页与源码不一致 '+code);
  assert(read('results/'+code+'.svg').trim()===guideSVG(stage,cards[0].solution,{commit:rev}).trim(),'布阵图与源码不一致 '+code);
}
if(dataCache.has(lite.commit))assert.equal(revStats(db,lite.commit).digest,lite.manifest);
console.log('已复算',checks,'项专项检查，',grids,'组交叉测试，额外投弹时机',sky,'组。全部通过的方案',good,'/ 库内示例',list.length);
db.close();
