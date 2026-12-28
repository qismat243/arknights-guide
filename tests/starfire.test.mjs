import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Script} from 'node:vm';
import {openDB,project,store,row} from '../catalog/db.mjs';
import {contentId} from '../catalog/source.mjs';
import {styleReport,inputRules,damageRule,allRules} from '../styles/rules.js';
import {interpret} from '../styles/parse.mjs';
import {fireSettings,fireRun,fireTeam,focusSignal,resolveSignal,blueprint,controlsFire} from '../starfire/solver.mjs';
import {formations,variations} from '../starfire/search.mjs';
import {call} from '../ai/tools.mjs';
import {getRecord} from '../library/archive.mjs';
import {backup,restore} from '../library/backup.mjs';
import {mobilePage} from '../guideplay/portable.mjs';
import {openTransfer} from '../scripts/share.mjs';
import {pocketAvailable} from '../hub/pocket.js';

const base=mkdtempSync(join(tmpdir(),'ark-starfire-'));
process.env.ARK_LIBRARY=join(base,'local');process.env.ARK_BACKUPS=join(base,'copies');process.env.ARK_SHOWCASE=join(base,'runs');
const read=f=>JSON.parse(readFileSync(join(project,f),'utf8'));
const d=read('starfire/snapshot.json'),proof=read('results/H7-4-audit.json'),input=read('requests/H7-4-hunt.json');
const db=existsSync(join(store,'catalog.sqlite'))?openDB():null;
const using=db&&row(db,'SELECT 1 FROM versions WHERE rev=?',d.rev)?test:test.skip;
after(()=>db?.close());
const id=proof.id,ref=d.rev;

test('三类时间限制单独核验。未知输入、空输入和未通关记录不能授予标签',()=>{
  assert.equal(allRules.length,22);
  const a={name:'甲',at:1,action:'deploy'},b={name:'乙',at:3,action:'deploy'};
  for(const actions of [null,{},[],[null],[a,{action:'other',at:2}],[b,a],[a,{at:2,action:'deploy'}]]){
    const h=inputRules(actions);assert(!h.known);assert.equal(h.idle,null);assert.equal(h.after_setup,null);
  }
  assert.equal(inputRules([a,b]).idle,true);
  for(const op of ['skill','stop','retreat','summon','device','redeploy']){
    const v=inputRules([a,{...a,action:op,at:2},b]);assert(!v.idle);assert(v.after_setup);
    assert.equal(v.no_devices,op!=='device');assert.equal(v.no_manual,!['skill','stop'].includes(op));
  }
  assert.equal(inputRules([a,b,{at:4,action:'device'}]).after_setup,false);
  const r={complete:true,stints:[{name:'甲',cell:'F3',basics:5}],damageEvents:0,avoided:0,peak:1,inputs:[a]};
  const v=styleReport({styles:['自忍','摆完挂机']},r);
  assert(v.ok);assert(v.matched.includes('忍宗'));assert(!v.matched.includes('全队零普攻'));assert(!v.matched.includes('禁医疗'));
  for(const patch of [{remaining:1},{leaks:1},{casualties:['甲']},{eligible:false},{perfect:false}])
    assert.equal(styleReport({}, {...r,...patch}).matched.length,0);
});

test('忍宗检查自损、友伤、召唤物、装置、地形与伤害规避。遗漏事件不能证明无伤',()=>{
  const clean={damageEvents:0,avoided:0};
  assert.equal(damageRule(clean),true);
  for(const k of ['damageEvents','selfDamage','friendlyDamage','terrainDamage','summonDamage','deviceDamage','forcedKills','avoided','dodged','parried','shielded','invulnerableHits'])
    assert.equal(damageRule({...clean,[k]:1}),false,k);
  for(const part of [{damageCoverage:false},{mitigationCoverage:false},{unknownAllies:true},{avoided:null}])
    assert.equal(damageRule({...clean,...part}),null);
});

test('绝境 H7-4 原始图、费用、两条血、两次开技及删除对照可独立复算',()=>{
  const q=fireSettings(d,{...interpret(input.text),fireSignal:focusSignal});
  const p=resolveSignal(d,q,blueprint(),focusSignal);
  assert.equal(d.stageId,'hard_07-04');assert.equal(d.grid.length,9);
  assert.deepEqual(d.waves.map(w=>w.length),[83,13]);
  assert.deepEqual(p,proof.plan);
  const r=fireRun(d,q,p,{signal:focusSignal,trace:true});
  assert(r.eligible);assert.equal(r.kills,96);assert.equal(r.leaks,0);assert.deepEqual(r.casualties,[]);
  assert.deepEqual(r.actions,proof.actions);assert.deepEqual(r.steps.map(o=>o.dp),[14,23,15]);
  assert.equal(r.phases.firstCell,'D4');assert.equal(r.phases.finalCell,'D4');
  assert.deepEqual([r.damage1,r.damage2],[60000,60000]);
  assert.equal(r.actions[3].cueAt,proof.audit.firstStrikes[2].t);assert.equal(r.actions[4].signal,'ready');
  assert.equal(r.style.facts.peak,3);assert(!r.style.matched.includes('忍宗'));assert(!r.style.matched.includes('摆完挂机'));
  const control=controlsFire(d,q,p);
  assert.equal(control.omission[0].leaks,2);assert.deepEqual(control.omission[1].down,['归溟幽灵鲨']);
  const late=fireRun(d,q,p,{signal:focusSignal,extraDelay:[0,2,0]});
  assert.equal(late.leaked[0].name,'游击队猎犬');assert(!late.eligible);
});

test('星火不放宽潜能、职业、挂机、格数、技能与概率约束',()=>{
  for(const patch of [{strict:true},{maxOperators:2},{styles:['自忍']},{styles:['禁手动技能']},{noModules:true},{maxActions:4},
    {training:{乌尔比安:{skill:1}}},{onlyClasses:['SNIPER']},{maxSlots:2},{maxStars:17},{exclude:['歌蕾蒂娅']},{bench:['斯卡蒂']},
    {onlyCells:['A1','B5']},{fireSignal:{...focusSignal,hits:0}},{training:{乌尔比安:{potential:7}}}])
    assert.throws(()=>fireSettings(d,patch));
  const q=fireSettings(d,{});
  for(const change of [{cell:'B2'},{facing:'bad'},{cell:'D3'},{casts:[{at:45}]}]){
    const p=blueprint();Object.assign(p[0],change);assert.throws(()=>fireTeam(d,q,p));
  }
  const deck=formations(d,q,300,38);
  assert.deepEqual(deck,formations(d,q,300,38));assert.equal(deck.length,300);
  assert.equal(new Set(deck.map(p=>JSON.stringify(p))).size,300);assert.deepEqual(variations(10,17),variations(10,17));
  assert.equal(proof.training.total,216);assert.equal(proof.training.passed,132);
  assert.equal(proof.audit.stress.passed,972);
  assert.equal(proof.timings[1].above20,126);assert.equal(proof.timings[2].above20,54);
});

using('统一流派和选题入口不把地雷算挂机，不把个人零普攻算忍宗，后备按人计',async()=>{
  const check=(id,text)=>call('style_check',{id,text});
  assert.equal((await check(id,'忍宗，摆完挂机')).state,'mismatch');
  assert.equal((await check(id,'全地面，深海猎人，三人')).state,'matched');
  const m=await check('example-718-device','禁手动技能');
  assert.equal(m.state,'matched');assert.equal(m.controls.counts.devices,4);
  assert.equal((await check('example-718-device','摆完挂机')).state,'mismatch');
  assert.equal((await check('example-718-two-drops','双人')).state,'mismatch');
  assert.equal((await check('example-h62-classic','忍宗')).state,'matched');
  assert.equal((await check('example-h62-classic','自忍')).state,'mismatch');
  assert.equal((await check('example-h62-marksmen','摆完挂机')).state,'matched');
  const s=await call('shortlist',{ref});assert.equal(s.winner.id,id);assert.equal(s.stats.rendered,0);
  const prior=await call('shortlist',{ref,stage:'7-18'});assert.equal(prior.winner,null);
  const g=await call('gallery',{ref,scope:'priority'});
  assert.equal(g.errors.length,0);assert(g.items.every(x=>x.target.eligible));
  assert(!g.items.some(x=>x.stage==='7-18'&&x.featured));assert(g.items.find(x=>x.id===id).kinds.includes('高难首领'));
  const t=await call('challenge_targets',{ref,mode:'hard',bossOnly:true});
  assert.equal(t.total,24);assert(t.items.some(x=>x.stage==='H7-4'&&x.adapted&&x.bosses.includes('爱国者')));
});

using('指定潜能可以复算，失败结果不导出。手机只带当前数值和操作，不带私人数据',async()=>{
  const orig=await call('rehearsal',{id}),max=await call('rehearsal',{id,potential:[6,6,6]});
  const low=await call('rehearsal',{id,potential:[1,1,1]});
  assert(pocketAvailable(orig)&&pocketAvailable(max)&&!pocketAvailable(low));
  assert.equal(orig.frames.at(-1)[2],96);assert.equal(orig.proof.stress[0],972);
  assert.deepEqual(max.units.map(o=>o.dp),[13,22,14]);assert(!max.proof);assert(!max.approval);
  assert(!low.eligible&&low.warnings[0].includes('猎犬'));
  const g=getRecord(id,1);
  assert.throws(()=>mobilePage(db,g,[1,1,1]),/未通过/);
  const html=mobilePage(db,g);
  assert.equal(html,readFileSync(join(project,'H7-4-手机跟打.html'),'utf8').replaceAll('\r\n','\n'));
  assert.equal(html,readFileSync(join(project,'results/H7-4.html'),'utf8').replaceAll('\r\n','\n'));
  assert(!html.includes('ark-local')&&!html.includes('fetch(')&&!html.includes('library/mine')&&!html.includes('XMLHttpRequest'));
  assert(!html.includes(g.notes)&&!html.includes(g.digest));assert(html.includes('打开速查图'));
  new Script(html.split('<script>')[1].split('</script>')[0]);
  const frost=await call('rehearsal',{id:'example-h62-classic'});
  assert.equal(frost.time,frost.frames.at(-1)[0]);assert.equal(frost.frames.at(-1)[2],36);
});

using('个人标签与流派分开，收藏事件随备份恢复，旧备份继续兼容',async()=>{
  const previous=process.env.ARK_LIBRARY;
  try{
    process.env.ARK_LIBRARY=join(base,'tags');
    const a=await call('shelf_set',{id,revision:1,saved:true,labels:['自忍','录制候选'],index:0});
    await assert.rejects(call('shelf_set',{id,saved:false,index:0}),/刷新/);
    assert.equal(a.index,1);
    assert.equal((await call('gallery',{scope:'saved',tags:['自忍']})).total,0);
    assert.equal((await call('gallery',{scope:'saved',query:'录制候选'})).total,1);
    const b=backup();assert.equal(b.shelf,1);
    process.env.ARK_LIBRARY=join(base,'restore');
    assert.equal(restore(db,b.file,{preview:true}).planned,1);assert.equal(restore(db,b.file).added,1);
    assert.equal(restore(db,b.file).added,0);
    const v=await call('gallery',{scope:'saved'});assert.deepEqual(v.items[0].shelf.labels,['自忍','录制候选']);
    const {digest,shelf,...old}=JSON.parse(readFileSync(b.file,'utf8')),path=join(base,'old.json');
    writeFileSync(path,JSON.stringify({...old,digest:contentId(old)}));assert.equal(restore(db,path).planned,0);
    const {digest:was,...item}=shelf[0];item.event='../abc';const bad={...old,shelf:[{...item,digest:contentId(item)}]};
    writeFileSync(path,JSON.stringify({...bad,digest:contentId(bad)}));assert.throws(()=>restore(db,path),/收藏事件/);
  }finally{process.env.ARK_LIBRARY=previous;}
});

test('只在确认后为单文件提供一个临时地址，其余路径、写入和过期链接均不可用',async()=>{
  const page=await openTransfer('<html>H7-4</html>','127.0.0.1',1);
  try{
    assert.equal(await (await fetch(page.url)).text(),'<html>H7-4</html>');
    for(const path of ['/','/manage','/api/call','/starfire/records.json','/H7-4.html'])
      assert.equal((await fetch(new URL(path,page.url))).status,404);
    assert.equal((await fetch(page.url,{method:'POST'})).status,404);
    assert.equal((await fetch(page.url,{method:'HEAD'})).headers.get('cache-control'),'no-store');
    if(page.qr)assert(page.qr.length>=21&&page.qr.every(row=>row.length===page.qr.length));
  }finally{page.stop()}
  assert(!page.open());
  await assert.rejects(openTransfer('','0.0.0.0'),/网卡/);
  const expired=await openTransfer('H7-4','127.0.0.1',0);
  try{const status=await fetch(expired.url).then(o=>o.status,()=>0);assert.notEqual(status,200);}
  finally{expired.stop()}
});

test('增量下载限制并发，遇到内容校验错误不自动切换传输方式',async()=>{
  const {fetchObjects}=await import('../catalog/sync.mjs');
  let active=0,max=0;const seen=[];
  await fetchObjects([1,2,3,4,5,6,7],async i=>{
    max=Math.max(max,++active);await Promise.resolve();seen.push(i);--active;
  },3);
  assert.equal(max,3);assert.deepEqual(seen,[1,2,3,4,5,6,7]);
  let last=0;
  await assert.rejects(fetchObjects([1,2,3,4],async i=>{
    last=i;if(i===1)throw Error('连接超时');if(i===2)throw Error('校验失败');
  },2),/校验/);assert.equal(last,2);
});

using('当前包的版本复算不影响历史反馈，规则冲突只对有证据的记录放行',async t=>{
  const lock=read('catalog.lock.json');
  if(!row(db,'SELECT 1 FROM versions WHERE rev=?',lock.active))return t.skip('尚未安装对照版');
  const {examples,freshness}=await import('../library/archive.mjs');
  const {signature}=await import('../library/compatibility.mjs');
  const {digest,...data}=read('results/update-comparison.json');
  assert.equal(contentId(data),digest);assert.equal(data.code,signature());assert.equal(data.to,lock.active);
  const states=examples().map(g=>({stage:g.stage,...freshness(db,g,lock.active)}));
  assert.equal(states.filter(x=>x.state==='revalidated').length,63);
  assert.deepEqual(states.filter(x=>x.state==='review').map(x=>x.stage),['UR-1','UR-1']);
  assert.equal(freshness(db,{...getRecord(id),revision:2},lock.active).state,'review');
  assert.equal(freshness(db,{...getRecord(id),title:'篡改'},lock.active).state,'review');
  const latest=await call('shortlist',{ref:lock.active});
  assert.equal(latest.winner.id,id);assert.equal(latest.state,'fragile');
  const g=await call('gallery',{ref:lock.active,scope:'featured'});
  assert.deepEqual(g.items.map(c=>c.id),[id,'example-h62-classic']);
  const q=await call('hunt',{stage:'H7-4',fewMax:2,ref:lock.active,budget:1});assert.equal(q.state,'unsupported');
});
