import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {call} from '../ai/tools.mjs';
import {openDB,store,row,project} from '../catalog/db.mjs';
import {contentId} from '../catalog/source.mjs';
import {getRecord,personal} from '../library/archive.mjs';
import {validStamp} from '../library/fast.mjs';
import {FROST,extractFrost} from '../frost/data.mjs';
import {frameCheck} from '../frost/frame-check.mjs';
import {frostPage} from '../frost/replay.mjs';
import {sceneForTrio} from '../frost/potential.mjs';
import {Script} from 'node:vm';
import {compileFrost,runFrost,prepareFrost} from '../frost/engine.mjs';
import {compareTrio,defaultFrost,externalPlan,preset,readTrio,settingsFrost} from '../frost/checks.mjs';
import {refineTimes,slug} from '../frost/planner.mjs';
import {linePlans,runGroups} from '../frost/grid.mjs';
import {knownStress} from '../frost/evidence.mjs';
import {classifyTeam,topicLeaders} from '../showcase/headline.js';
import {topicPolicy} from '../showcase/entry.mjs';
import {decisive} from '../showcase/precision.mjs';
import {layoutH} from '../erebus/core.js';

const dir=mkdtempSync(join(tmpdir(),'ark-frost-tests-'));
process.env.ARK_LIBRARY=join(dir,'mine');
process.env.ARK_SHOWCASE=join(dir,'runs');
const read=name=>JSON.parse(readFileSync(join(project,name),'utf8'));
const d=read('frost/snapshot.json'),ref=d.rev,proof=read('results/H6-2-audit.json');
const db=existsSync(join(store,'catalog.sqlite'))?openDB():null;
const check=db&&row(db,'SELECT 1 FROM versions WHERE rev=?',ref)?test:test.skip;
after(()=>db?.close());

test('核心先于操作。再高的爆发也不能入选，少人按全编队去重，强题目可单独成立',()=>{
  const sniper=n=>({name:String(n),stars:6,job:'SNIPER'}),o={name:'甲',stars:6,job:'MEDIC'};
  const a=classifyTeam({stage:'X',team:[sniper(1),sniper(2),sniper(3),o]});
  const b=classifyTeam({stage:'X',team:[sniper(1),sniper(2),sniper(3)]});
  const c=classifyTeam({stage:'X',team:[sniper(1),sniper(2),sniper(1)]});
  const e=classifyTeam({stage:'X',team:[sniper(1),sniper(2)],bench:[o]});
  assert(!a.ok&&!e.ok&&b.ok&&c.ok);
  assert.equal(c.people,2);assert.equal(e.people,3);
  assert.deepEqual(topicLeaders([{key:'burst',score:1e10,headline:a},{key:'triple',score:500,headline:b},
      {key:'double',score:0,headline:c}]).map(x=>x.key),['double']);
  const x=read('results/H8-4-contrast.json'),scene=read('erebus/snapshot.json');
  assert.equal(topicPolicy(scene.stageId,5).fewMax,2);
  assert.equal(decisive(scene,layoutH(scene,x.plan,x.request),x.request,x.plan),null);
});

test('同排三速射手。射界覆盖三路，投掷手没有命中或规避事件，两种模型逐一检查',()=>{
  const {digest,...body}=d;assert.equal(contentId(body),digest);
  const c=compileFrost(d),a=runFrost(c,preset,{trace:true}),b=frameCheck(d,preset);
  assert(a.ok&&b.ok&&a.style.ok);assert.equal(a.kills,36);assert.equal(b.kills,36);
  assert.equal(a.style.facts.peak,3);assert.equal(a.style.facts.hitsTaken+a.style.facts.blocks,0);
  assert(a.style.matched.includes('忍宗')&&!a.style.matched.includes('自忍'));
  assert.deepEqual(b.caught,[]);assert.equal(b.throwers.length,4);
  assert.equal(c.events.filter(x=>x.foe.radius>0).length,4);
  for(const e of c.events.filter(e=>e.foe.radius>0)){
    assert(e.spans.every(s=>s.y===6&&s.dy===0));
    assert(6-3>e.foe.radius+.25);
  }
  assert.equal(new Set(a.logs.map(h=>h.id)).size,36);
  assert.deepEqual(a.logs,proof.log.events);
  assert.deepEqual(b.spans[1].trigger,[42,87,132,177,222]);
  assert(!a.frames&&!b.frames);
});

test('第四行的合法费用、模组、天使祝福和时序都能反证，提前两秒会失去最后一轮输出',()=>{
  const g=compileFrost(d),p=structuredClone(preset);
  p[1].at-=2;
  const a=runFrost(g,p,{trace:true}),b=frameCheck(d,p);
  assert.equal(a.kills,35);assert.deepEqual(b.lost.map(t=>t.id),[33]);
  assert.equal(a.firstLeak.i,33);assert.equal(a.firstLeak.origin,'A3');
  assert.equal(compareTrio(d,preset).earlier.at,30);
  assert.deepEqual(proof.controls.drop.map(t=>t.leaks),[11,12,6]);
  assert(proof.checks.holdout.failed.length>0&&proof.checks.holdout.failed.every(x=>x.firstLeak.i===34));
  const invalid=edit=>{const q=structuredClone(preset);edit(q);assert.throws(()=>prepareFrost(g,q));};
  invalid(q=>q[1].at=12);invalid(q=>q[2].cell=q[1].cell);invalid(q=>q[2].cell='C6');
  invalid(q=>{[q[1],q[2]]=[q[2],q[1]];q[1].at=32;q[2].at=34;});
  assert.throws(()=>readTrio(d,externalPlan(d,preset).map((v,i)=>i===2?{...v,skillAt:60}:v)));
  assert.throws(()=>settingsFrost(d,{...defaultFrost,training:{蓝毒:{skill:2}}}));
  assert.throws(()=>settingsFrost(d,{minRedeploys:1}));
  assert.throws(()=>settingsFrost(d,{maxOperators:2}));
  const near=structuredClone(preset);[31,33,35].forEach((at,i)=>near[i].at=at);
  assert(refineTimes(d,[near],defaultFrost).some(p=>slug(p)===slug(preset)));
});

test('同排数值枚举固定三人和三种自动技能，粗筛不直接复用入选时间轴',()=>{
  let n=0,hit=false;const plans=new Set();
  for(const p of linePlans(d)){
    n++;assert.equal(p.length,3);assert(p.every(a=>a.cell.endsWith('4')&&!a.casts.length));
    const key=p.map(t=>t.code+t.cell+t.facing+t.at).join('|');
    if(key==='PH4W10|EC4S32|bD4S34')hit=true;
    plans.add(key);
  }
  assert.equal(n,110784);assert.equal(n,plans.size);assert(!hit);
});

check('AI 选题先看高难、人数、流派和职业，兼容存档、复算与不渲染',async()=>{
  assert.deepEqual(extractFrost(db,ref),d);
  const record=getRecord('example-h62-marksmen');assert(validStamp(record));
  const input=read('requests/H6-2-simulate.json');
  const sim=await call('simulate',input);
  assert.equal(sim.state,'fragile');assert(!sim.robust&&!sim.rendered&&!sim.replay);
  assert.equal(sim.summary.sensitivity.held,2044);
  assert.equal(knownStress({...d,digest:'different'},sim.plan),null);
  assert.deepEqual(sim.summary.grid,[96,96]);assert.deepEqual(sim.summary.checks,[24,24]);
  const ans=await call('solve',{ref,text:'H6-2，三人，全狙击，同排忍宗，三步，老干员，不凹概率'});
  assert.equal(ans.state,'fragile');
  assert.equal(ans.solutions[0].summary.sensitivity.held,2044);
  assert.deepEqual(ans.solutions[0].plan,record.plan);
  const ranked=await call('shortlist',{ref,topics:['忍宗','全狙击']});
  assert.equal(ranked.winner.id,'example-h62-classic');
  assert.equal(ranked.state,'fragile');assert(ranked.winner.title.includes('零模组'));
  assert.equal(ranked.winner.evidence.extra.held,1936);
  assert.equal((await call('shortlist',{ref,stage:'H8-4'})).winner,null);
  assert.equal((await call('shortlist',{ref,topics:['自忍'],stage:'H6-2'})).winner,null);
  assert.equal((await call('style_check',{id:record.id,text:'全狙击，忍宗，零阻挡，三步'})).state,'matched');
  assert.equal((await call('style_check',{id:record.id,text:'自忍'})).state,'mismatch');
  assert.equal((await call('revalidate',{id:record.id,original:true})).changed,false);
  assert.equal((await call('guide_read',{id:record.id})).playtest,'unverified');
  for(const text of ['H6-2，自忍','H6-2，禁用能天使','H6-2，至少一次再部署','H6-2，纯近卫','H6-2，最多2人']){
    assert.equal((await call('solve',{ref,text})).state,'unsupported',text);
  }
  await assert.rejects(call('shortlist',{topics:['临时编造的规则']}));
  const exported=await call('export_replay',{id:record.id});
  const mobile=readFileSync(exported.file,'utf8');
  assert(mobile.includes('战斗进度')&&mobile.includes('三狙同排')&&!mobile.includes('ark-local'));
  assert.equal(personal('guides').length,0);
});

check('三人满潜的费用和数值来自当前数据，不沿用一潜的额外复核结果',async()=>{
  const input=read('requests/H6-2-simulate.json');
  input.request.training=Object.fromEntries(input.plan.map(a=>[a.name,{potential:6}]));
  const sim=await call('simulate',input);
  assert.equal(sim.summary.kills,36);
  assert.deepEqual(sim.steps.map(a=>a.dp),[20,31,21]);
  assert(sim.steps.every(a=>a.potential===6));
  assert.equal(sim.summary.sensitivity,undefined);
  assert.equal(proof.potential.total,216);assert.equal(proof.potential.pass,216);
  const p=structuredClone(input.plan);p[1].earliest=31;
  assert.equal(knownStress(d,p),null);
});

test('跨计算批次复核时保留失败下标，基准失败直接剔除',async()=>{
  const checks=Array.from({length:66},(_,i)=>[32,33,65].includes(i)?{output:.1}:{});
  const weak=structuredClone(preset);weak[1].at=30;
  const v=await runGroups(d,[weak,preset],checks,{workers:1,detail:true});
  assert.equal(v.passes,1);assert.equal(v.best.length,1);
  assert.equal(v.best[0].score,63);assert.deepEqual(v.best[0].fail,[32,33,65]);
  assert.deepEqual((await runGroups(d,[preset],checks,{workers:1})).best,[]);
});

check('观赏优先在求解和批算时先选题，原始模拟入口仍能诊断未入选的操作轴',async()=>{
  const before=personal('guides').length;
  const n=await call('solve',{ref,text:'H8-4，最多5人，平民无伤，观赏优先',save:true});
  assert(n.search.topics.noHeadline>0&&n.search.topics.passed===0);
  assert.equal(n.state,'no_headline');assert.deepEqual(n.solutions,[]);
  assert.equal(personal('guides').length,before);
  const x=await call('solve',{ref,text:'SK-1，自忍，观赏优先'});
  assert.equal(x.state,'candidate');assert(x.solutions[0].headline.topics.some(t=>t.id==='relay'));
  assert.equal(x.solutions[0].headline.people,2);
  assert.equal((await call('style_check',{id:'example-sk1-return',text:'自忍，不凹概率'})).state,'matched');
  const b=await call('solve_batch',{ref,stages:['H8-4','H6-2'],request:{objective:'show'}});
  assert.deepEqual(b.items.map(i=>i.state),['no_headline','fragile']);
  assert.equal(b.items[1].headline.people,3);
  assert(!b.items.some(i=>i.replay));
  for(const text of ['SK-1，自忍，观赏优先','1-7，煌单人，观赏优先']){
    const fresh=await call('solve',{ref,text,useLibrary:false,save:true});
    const saved=fresh.solutions[0].saved;
    assert.equal((await call('revalidate',{id:saved.id,original:true})).changed,false);
  }
  const raw=await call('solve',{ref,text:'H8-4，最多5人，平民无伤'});
  assert(raw.solutions[0].summary.eligible);
});

check('零模组是整局限制。相同编队时先看限制，再看技能次数、时序和余血',async()=>{
  const record=getRecord('example-h62-classic');assert(validStamp(record));
  const input=read('requests/H6-2-classic-simulate.json'),proof=read('results/H6-2-classic-audit.json');
  const ans=await call('simulate',input);
  assert.equal(ans.state,'fragile');assert(!ans.rendered&&!ans.replay);
  assert.equal(ans.summary.sensitivity.held,1936);
  assert.deepEqual(ans.summary.actions.map(x=>x.at),[12,37,39,133,204]);
  assert.equal(ans.summary.manualActions,2);assert.equal(ans.summary.kills,36);
  assert.equal(proof.potential.pass,216);
  assert(proof.controls.finish.split&&proof.controls.finish.hit.hp===126);
  assert.deepEqual(proof.controls.decisive.frameLost.map(a=>a.id),[34]);
  assert.equal(proof.checks.paired.onlyBothCasts,48);
  assert.equal(proof.checks.timing.both,243);
  assert.equal((await call('revalidate',{id:record.id,original:true})).changed,false);
  const check=await call('style_check',{id:record.id,text:'零模组，忍宗，全狙击，不凹概率'});
  assert.equal(check.state,'matched');assert(!check.matched.includes('自忍')&&!check.matched.includes('摆完挂机'));
  for(const text of ['自忍','三步','挂机','全队零普攻'])assert.equal((await call('style_check',{id:record.id,text})).state,'mismatch');
  assert.equal((await call('style_check',{id:'example-h62-marksmen',text:'无模组'})).state,'mismatch');
  const r=await call('shortlist',{ref,stage:'H6-2',fewMax:6});
  assert.equal(r.winner.id,record.id);assert.equal(r.stats.finalists,1);
  assert(!r.winner.headline.topics.some(t=>t.id==='few'));assert.equal(topicPolicy(d.stageId,6).fewMax,1);
  assert.equal((await call('shortlist',{ref,stage:'H6-2',topics:['无模组']})).winner.id,record.id);
  const sol=await call('solve',{ref,text:'H6-2，观赏优先，纯狙，同排忍宗'});
  assert.deepEqual(sol.solutions[0].plan,record.plan);
  const omit=structuredClone(input);omit.plan[0].casts.pop();
  const failed=await call('simulate',omit);assert.equal(failed.state,'failed');assert.equal(failed.summary.kills,35);
  const invalid=structuredClone(input);invalid.plan[0].casts[1].at=202;
  await assert.rejects(call('simulate',invalid),/就绪/);
  assert.equal((await call('solve',{ref,text:'H6-2，零模组，摆完挂机'})).state,'unsupported');
  const x=await call('hunt',{ref,text:'H6-2，零模组，忍宗',budget:1,workers:1,finalists:1,samples:64});
  assert.equal(x.winner.title,record.title);assert(x.winner.needsReview&&x.winner.finish.split);
  assert.equal((await call('hunt_read',{run:x.run})).item.actions.length,5);
  const archived=await call('hunt_save',{run:x.run});
  assert.equal((await call('revalidate',{id:archived.id,original:true})).changed,false);
  assert.equal((await call('hunt',{ref,profile:'stable',text:'H6-2，零模组，忍宗',budget:1,workers:1,finalists:1,samples:64})).winner,null);
  assert(!readdirSync(dir,{recursive:true}).some(a=>a.endsWith('.html')));
});

check('零模组回放取自同一份数值计划，操作前后费用、退场时刻和残血一致',async()=>{
  const record=getRecord('example-h62-classic'),scene=sceneForTrio(db,ref,record.request);
  const body=frostPage(scene,record);
  assert.equal(body,readFileSync(join(project,'results/H6-2-classic.html'),'utf8').replaceAll('\r\n','\n'));
  assert(!/<script[^>]* src=|<link[^>]*stylesheet/.test(body));
  const data=JSON.parse(body.match(/id="payload">(.+?)<\/script>/s)[1]);
  new Script(body.match(/<script>([\s\S]+?)<\/script>/)[1]);
  assert.equal(data.tracks.length,36);assert.equal(data.ends.length,36);
  assert.deepEqual(data.events.map(o=>[o.at,o.count]),[[12,0],[37,1],[39,1],[133,14],[204,29]]);
  assert.deepEqual(data.events.slice(0,3).map(a=>data.fund.findLast(v=>v[0]<=a.at*data.hz)[1]+a.cost),[22,34,22]);
  assert.equal(data.labels[0].hp,126);
  assert.equal(Math.max(...data.ends),data.last);
  assert.equal(data.tracks[28].points.at(-1),126);
  assert.equal((await call('guide_read',{id:record.id})).canReplay,true);
  assert.equal((await call('guide_read',{id:'example-h62-marksmen'})).canReplay,true);
  assert.throws(()=>frostPage(scene,{...record,summary:{actions:[]}}),/存档/);
});

check('批次逐级筛选、只返回一条，存档复算并拒绝不一致的标识',async()=>{
  const settings={ref,text:'H6-2，全狙击，忍宗，三步',budget:1,workers:1,finalists:1,samples:64,seed:3141};
  const a=await call('hunt',settings);
  assert.equal(a.state,'precision_candidate');assert.equal(a.stats.seeded,1);
  assert(a.winner.headline.ok&&a.winner.usedPreset&&!a.rendered);
  assert(a.winner.needsReview);assert.equal(a.winner.extra.held,2044);
  const stable=await call('hunt',{...settings,profile:'stable'});
  assert.equal(stable.winner,null);
  assert.equal((await call('hunt',settings)).alreadyRanked,true);
  const r=await call('hunt_read',{run:a.run});assert.equal(r.item.key,a.winner.key);
  const g=await call('hunt_save',{run:a.run});assert(!g.rendered);
  assert.equal(g.summary.sensitivity.held,2044);
  assert.equal((await call('hunt_save',{run:a.run})).duplicate,true);
  assert.equal((await call('revalidate',{id:g.id,original:true})).changed,false);
  assert.equal((await call('guide_read',{id:g.id})).summary.headless,true);
  assert(!readdirSync(dir,{recursive:true}).some(a=>a.endsWith('.html')));
  await assert.rejects(call('hunt_read',{run:a.run,key:'wrong'}));
  await assert.rejects(call('hunt_read',{run:'frost-../other'}));
  await assert.rejects(call('hunt',{stage:'H6-2',text:'H8-4，忍宗'}));
  const empty=await call('hunt',{...settings,stage:'H6-2',text:'H6-2，最多2人'});
  assert.equal(empty.state,'unsupported');assert.equal(empty.winner,null);
  const alt=await call('hunt',{...settings,useLibrary:false});
  assert.equal(alt.stats.seeded,0);assert.notEqual(alt.run,a.run);
});
