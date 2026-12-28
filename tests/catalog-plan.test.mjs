// Run in an empty, isolated account. Never depend on a player's saved guides.
import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openDB,reader,version,store} from '../catalog/db.mjs';
import {call} from '../ai/tools.mjs';
import {oneStage,cap} from '../catalog/query.mjs';
import {compileLevel,sceneBook,DYNAMIC} from '../catalog/compile.mjs';
import {prepareStage} from '../src/stage.js';
import {stageRuntime} from '../catalog/runtime.mjs';
import {roster} from '../src/roster.js';
import {saveBox,readBox} from '../crew/store.mjs';
import {runAs} from '../crew/home.mjs';
import {setupRequest} from '../crew/constraints.mjs';
import {getRecord,verifyRecord} from '../library/archive.mjs';
import {rehearsal} from '../guideplay/tracks.mjs';
import {publishTrack} from '../guideplay/shareable.mjs';
import {gallery} from '../showcase/catalog.mjs';

const temp=mkdtempSync(join(tmpdir(),'ark-search-'));
process.env.ARK_HOME=join(temp,'home');
process.env.ARK_LIBRARY=join(temp,'guest');
process.env.ARK_SHOWCASE=join(temp,'runs');
const db=existsSync(join(store,'catalog.sqlite'))?openDB():null;
const check=db?test:test.skip;
const ref=db?version(db):null;
after(()=>{db?.close();rmSync(temp,{maxRetries:3,recursive:true,force:true})});

check('检索覆盖作战数据，关卡详情、出怪、干员技能和模组共享版本',async()=>{
  const opt={kind:'stage',battle:true,ref};
  const found=await call('catalog_search',{...opt,query:'H5-2'});
  assert.equal(found.items[0].id,'hard_05-02');assert.equal(found.items[0].support,'compile');
  assert((await call('catalog_search',{...opt,limit:1})).total>4000);
  const t=await call('catalog_detail',{kind:'stage',ref,id:found.items[0].id});
  assert.equal(t.rev,ref);assert.equal(t.map.symbols.length,8);
  assert(t.waves.total>0&&t.routes.total>0&&t.enemies.length>1);
  const row=(await call('catalog_search',{kind:'operator',query:'链锯延伸模块',ref})).items.find(o=>o.name==='煌');
  assert(row);
  const op=await call('catalog_detail',{kind:'operator',id:row.id,ref});
  assert.equal(op.skills[1].levels.length,10);assert(op.modules.some(o=>o.phases.length===3));
  assert.equal(op.phases.length,3);assert.equal(op.rev,t.rev);
  const twin=await call('catalog_search',{...opt,query:'2-10'});
  assert(twin.items.some(o=>o.code==='2-10'&&o.level==='突袭'));
  assert(twin.items.some(o=>o.code==='2-10'&&o.level==='普通'));
});

check('未登记过的关卡可直接建立模型，临时打开的数据库可重复关闭',async()=>{
  const source=oneStage(db,{ref,stage:'2-10'});
  const fake={...source,code:'LOCAL-42',id:'numeric_only_local_42'};
  assert.equal(cap(fake),'compile');
  const s=compileLevel(fake,reader(db,ref).level(source.level),sceneBook(db,ref));
  const ctx=prepareStage({stages:[s],ranges:{}},s.code);
  assert.deepEqual(s.gaps,[]);assert.equal(ctx.total,36);
  for(const [stage,goal] of [['PS-3',26],['act9mini_03#f#',32],['2-10',36],['H5-2',89]]){
    const info=await call('plan_check',{stage,source:'example',ref});
    assert.equal(info.goal,goal);
    assert.equal(info.gaps.length,0);
  }
});

check('自由编队、专用预设、随机与必上约束各自生效',async()=>{
  const query=(stage,opt={})=>call('plan_check',{stage,source:'example',ref,...opt});
  const plain=await query('H6-2'),line=await query('H6-2',{preset:'line',noModules:true});
  assert(plain.available>line.available);assert.equal(line.available,3);
  assert(plain.candidates.includes('乌尔比安'));assert.equal(line.candidates.includes('乌尔比安'),false);
  const chance=await query('2-10',{required:['能天使'],noRng:true});
  assert(!chance.ready&&chance.issues.some(o=>o.name==='能天使'&&o.reason.includes('随机')));
  assert(!chance.candidates.includes('能天使'));
  const free=await query('H7-4',{exclude:['归溟幽灵鲨'],required:['银灰']});
  assert(free.ready&&free.candidates.includes('银灰')&&!free.candidates.includes('归溟幽灵鲨'));
  assert(!(await query('H7-4',{preset:'idle',required:['玛恩纳']})).ready);
  const v=await call('plan_solve',{stage:'H7-4',source:'example',exclude:['归溟幽灵鲨'],maxOperators:6,save:false});
  assert(v.team?.length<=6&&!v.team.includes('归溟幽灵鲨'));assert.equal(v.kills,96);
  assert.equal(v.search.libraryAttempts,0);assert.equal(v.search.cacheHit,false);
  assert.equal(v.saved,null);assert(!v.rendered);
});

check('一张空个人目录直接起算，保存、回放、隐藏和恢复互相独立',async()=>{
  const args={stage:'2-10',source:'example',maxOperators:6,preset:'idle',budget:120,save:true};
  const list=()=>call('guide_directory',{query:args.stage,mine:true});
  assert.equal((await list()).count,0);
  const z=await call('plan_solve',args);
  assert(z.saved?.id);assert.equal(z.model,DYNAMIC);
  assert.equal(z.search.cacheHit,false);assert.equal(z.search.libraryAttempts,0);
  assert(!z.rendered&&z.search.screened>0&&z.search.teams>1);
  assert.equal(z.kills,36);assert.equal(z.audit.counts.manual,0);
  assert.equal(z.steps.length,z.team.length);assert(z.team.length<=6);
  const {id,revision}=z.saved;
  const g=getRecord(id,revision),v=verifyRecord(db,g),play=rehearsal(db,{id,revision});
  assert(v.actual.eligible&&!v.changed);
  assert.equal(play.frames[0][2],0);assert.equal(play.frames.at(-1)[2],36);
  assert.equal(play.annotations.length,g.steps.length);assert(play.frames.length>90);
  assert(play.actions.every(o=>o.dp>=o.cost));assert.equal((await list()).count,1);
  assert.equal((await list()).sections[0].groups[0].stages[0].code,'2-10');
  await call('shelf_set',{id,revision,hidden:true,index:0});
  assert.equal((await list()).count,0);
  assert.equal(gallery(db,{scope:'hidden',stage:args.stage}).items[0].id,id);
  const z2=await call('plan_solve',args);
  assert(z2.saved.duplicate);assert.equal(z2.saved.id,id);assert.equal(z2.search.libraryAttempts,0);
  assert.equal((await list()).count,1);
});

check('缺机制的结果保留为战术草稿，不进入推荐',async()=>{
  const a=await call('plan_solve',{stage:'GT-2',source:'example',preset:'idle',maxOperators:6,budget:120,save:true});
  assert.equal(a.state,'draft');assert(a.gaps?.length);
  assert(a.tags.includes('战术草稿')&&!a.tags.includes('模拟通过'));
  const g=getRecord(a.saved.id);
  assert(g.summary.provisional);
  assert(!gallery(db,{scope:'priority'}).items.some(v=>v.id===g.id));
  assert(gallery(db,{scope:'mine'}).items.some(v=>v.id===g.id&&v.provisional));
});

check('实际出战的技能、信赖与 X 模组按存档还原，禁模组可单独复算',async()=>{
  const make=(name,slot,potential=1)=>({name,elite:2,level:90,potential,trust:160,skillLevel:7,
    mastery:[1,2,3].map(i=>i===slot?3:0),modules:{X:3}});
  const b=saveBox(db,{label:'临时测试勿导出',operators:[make('乌尔比安',2),make('煌',2),make('纯烬艾雅法拉',1),{name:'芬',level:1,elite:0,potential:1}]});
  const args={stage:'H5-2',preset:'idle',maxOperators:3,idea:'不靠随机，零漏怪',assumption:'confirmed',ref};
  const initial=readBox().digest;
  await runAs(b.id,async()=>{
    const left=setupRequest(db,args),bare=setupRequest(db,{...args,noModules:true});
    const use=v=>roster(stageRuntime(db,v.stage,v.q),v.scene,v.q).ops;
    const geared=use(left),base=use(bare);
    assert.equal(geared.length,3);
    for(const o of geared){
      assert.equal(o.slot,o.name==='纯烬艾雅法拉'?1:2);assert.equal(o.skill.level,10);
      assert.equal(o.profileStats.module,'X3');
      const other=base.find(p=>p.name===o.name);
      assert(!other.profileStats.module);assert(o.stats.atk>other.stats.atk);
    }
    assert.equal(geared.find(o=>o.name==='乌尔比安').ability.value1,130);
    assert.equal(geared.find(o=>o.name==='纯烬艾雅法拉').second.max_hp,.08);
    const result=await call('plan_solve',{...args,save:true});
    assert(result.saved?.id);assert.equal(result.kills,89);assert(!result.usesEstimates);
    assert.equal(result.search.libraryAttempts,0);assert.equal(result.steps.length,3);
    assert(result.steps.every(s=>s.skillLevel===10&&s.gear==='X3'&&s.dp>=s.cost));
    const {id,revision}=result.saved,record=getRecord(id,revision);
    assert(!record.request.training['芬']);assert.equal(record.context.skillGrid.enabled[1],48);
    const t=rehearsal(db,{id,revision}),mobile=publishTrack(db,{id,revision});
    assert.equal(t.frames.at(-1)[2],89);assert(t.highlights.some(h=>h.label.includes('技能生效')));
    assert(!mobile.body.includes(b.label)&&!mobile.body.includes(b.id)&&!mobile.body.includes(id));
    assert(!verifyRecord(db,record).changed);assert.equal(readBox().digest,initial);
  });
});
