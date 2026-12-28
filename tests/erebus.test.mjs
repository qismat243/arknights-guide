import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,mkdtempSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDB,store,project,row} from '../catalog/db.mjs';
import {contentId} from '../catalog/source.mjs';
import {getRecord,personal} from '../library/archive.mjs';
import {validStamp} from '../library/fast.mjs';
import {call} from '../ai/tools.mjs';
import {parseRequest} from '../src/request.js';
import {moveControls} from '../src/playback.js';
import {roster} from '../src/roster.js';
import {loadData} from '../src/load.js';
import {prepareStage} from '../src/stage.js';
import {checkPlan} from '../solver.js';
import {simulate} from '../battle-sim.js';
import {H8,extractH8} from '../erebus/data.mjs';
import {layoutH,runH,contrastH,redeployCost} from '../erebus/core.js';
import {restoreH} from '../erebus/adapter.mjs';
import {settingsH} from '../erebus/request.mjs';
import {assembleH,geometryH} from '../erebus/search.mjs';
import {generate,indexOf} from '../showcase/generate.mjs';
import {densest,measure} from '../showcase/metrics.mjs';
import {zeroPlans,assessZero,zeroScore} from '../showcase/zero.mjs';
import {seeds,opposite} from '../showcase/rng.mjs';
import {loadRanked,diversify} from '../showcase/sweep.mjs';
const isolated=mkdtempSync(join(tmpdir(),'ark-hunt-'));
process.env.ARK_LIBRARY=join(isolated,'mine');process.env.ARK_SHOWCASE=join(isolated,'runs');
const read=p=>JSON.parse(readFileSync(join(project,p),'utf8'));
const d=read('erebus/snapshot.json'),pick=read('results/H8-4-selected.json'),sample=read('erebus/plays.json');
const catalog=existsSync(join(store,'catalog.sqlite'))?openDB():null;
const withDB=catalog&&row(catalog,'SELECT 1 FROM versions WHERE rev=?',d.rev)?test:test.skip;
after(()=>catalog?.close());

test('硬条件区分同人返场、换格、禁止撤退与自忍',()=>{
  assert.deepEqual(parseRequest('H8-4，平民无伤，至少两次重部署，必须换位，观赏优先'),
    {stage:'H8-4',challenge:'rescue',minRedeploys:2,requireMove:true,prefer:'show'});
  assert.throws(()=>parseRequest('H8-4，不撤退，必须换位'),/冲突/);
  assert.throws(()=>settingsH(d,{noRetreat:true,minRedeploys:1}),/冲突/);
  const p=structuredClone(pick.plan);
  assert.deepEqual([1,2,3,4].map(k=>redeployCost(23,k)),[23,34,46,46]);
  const m=layoutH(d,p,pick.request);
  assert.deepEqual(m.map(a=>a.pass),[1,1,1,1,2,2,1,3]);
  assert.deepEqual(m.filter(a=>a.pass>1).map(a=>a.cooldown),[70,70,70]);
  for(const opt of [{noRetreat:true},{minRedeploys:4},{maxRedeploys:2},{maxOperators:4},{finishBy:270},{maxCost:228},{exclude:['乌尔比安']}])
    assert.throws(()=>layoutH(d,p,opt));
  p[7].earliest=p[4].retire.at+69;
  assert.throws(()=>layoutH(d,p),/再部署/);
  delete p[0].retire;assert.throws(()=>layoutH(d,p),/先撤/);
});
test('H8-4 费用实扣、退费、三次换位和相同干员冷却',()=>{
  const tm=layoutH(d,pick.plan,pick.request),z=runH(d,tm,{trace:true,measure:true});
  assert(z.eligible&&z.redeployed===3&&z.movements===3&&z.used===5);
  assert.deepEqual(z.actions.filter(a=>a.kind==='retreat').map(a=>a.refund),[11,13,17]);
  assert.deepEqual(z.actions.filter(a=>a.kind==='redeploy').map(a=>a.cost),[34,39,46]);
  const action=z.actions.filter(a=>a.kind==='redeploy');
  assert(action.every(a=>a.waited>=a.cooldown&&a.dp>=a.cost));
  assert.deepEqual(JSON.parse(JSON.stringify(z.actions)),pick.actions);
  assert.equal(z.stats.castDelay,0);assert.equal(z.time>z.phases.end,true);
  const delayed=runH(d,tm,{retreatDelay:5,trace:true});
  for(const a of delayed.actions.filter(a=>a.kind==='redeploy'))assert(a.waited>=70);
  assert.equal(delayed.actions.find(a=>a.pass===3&&a.kind==='redeploy').at,274);
});
test('所有普通索敌均未触发逻各斯普攻，火球和击杀守恒',()=>{
  assert.equal(pick.scene,d.digest);assert.equal(indexOf(pick.plan),pick.key);
  const {digest,...body}=d;assert.equal(contentId(body),digest);
  const tm=layoutH(d,pick.plan,pick.request);
  for(const v of [{},{hz:60},{includeBonus:true,proc:'all',target:'front'},...seeds(3,2451)]){
    const z=runH(d,tm,{...v,trace:true,measure:true});
    assert.equal(z.eligible,true);assert.equal(z.kills,39);assert.equal(z.evacuated,12);
    assert.equal(z.stats.projectiles,120);assert.equal(z.stats.hitAlly,20);assert.equal(z.stats.swallowed,100);
    assert.equal(z.stats.remnant,0);assert.equal(z.details.find(u=>u.code==='L').attacks,0);
    assert.equal(z.rolls,0);assert.equal(z.procCount,0);
    assert.equal(z.outcomes.length,39);assert.equal(new Set(z.outcomes.map(x=>x.id)).size,39);
    assert.equal(measure(z).finisher,'塔露拉');
    if(!v.hz){
      assert.equal(measure(z).burst.value,49472);
      assert.deepEqual(z.logs.filter(a=>a.key==='命中黑蛇').slice(-2),pick.proof.last.slice(-2));
    }
  }
  assert.equal(opposite().length,35);
  const base=assessZero(d,pick.request,pick.plan);
  assert.equal(zeroScore(base),pick.score);
  assert.equal(pick.proof.tests.risk.passed,pick.proof.tests.risk.total);
  assert.equal(pick.proof.tests.boundary.passed,100);
});
test('换位对照和聚合体分支不能伪装成达标',()=>{
  const q=sample[0],run=k=>runH(d,layoutH(d,contrastH(q.plan,k)));
  assert.equal(run('hold').deadCiv,3);assert.equal(run('top').leaks,3);
  assert.equal(run('stayT').leaks,2);
  const y=runH(d,layoutH(d,q.plan),{summonShift:-50});
  assert(y.stats.remnant>0&&!y.eligible);
  const z=structuredClone(pick.plan);z[5].cell=z[3].cell;z[5].facing=z[3].facing;
  assert.equal(runH(d,layoutH(d,z)).deadCiv,3);
  const noLast=runH(d,layoutH(d,pick.plan.slice(0,7)),{measure:true});
  assert(noLast.eligible&&measure(noLast).burst.value<pick.metrics.burst.value);
});
test('批次可重放、组合不重复、观赏计分只数实际扣血',()=>{
  assert.equal(densest([[0,1],[1,3],[1.9,4],[2,5],[3,2]],1,true).value,12);
  const stream=x=>Array.from(generate(d,settingsH(d,{}),60,x)).map(v=>v.key);
  assert.deepEqual(stream(2),stream(2));assert.notDeepEqual(stream(2),stream(3));
  assert.equal(new Set(stream(1)).size,60);
  const entries=new Set();let matching;
  for(const x of zeroPlans(d)){entries.add(x.key);if(x.key===pick.key)matching=x;}
  assert.equal(entries.size,19440);assert.deepEqual(matching.p,pick.plan);
  assert.deepEqual(assembleH(d,'two'),sample[0].plan);
  assert.equal(Array.from(geometryH(d)).length,3240);
  const sorted=diversify([{key:'a',v:1,type:'L'},{key:'b',v:2,type:'L'},{key:'c',v:1,type:'R'}],3,r=>r.v,r=>r.type);
  assert.deepEqual(sorted.map(x=>x.key),['b','c']);
});
test('多人换位和自忍都按去重编队数、部署费和上场顺序复核',()=>{
  const data=loadData();
  for(const key of ['example-sk1-return','example-26-motion','example-26-pair']){
    const g=getRecord(key),ctx=prepareStage(data,g.stage),{q,ops}=roster(data,ctx.s,g.request);
    const units=checkPlan(ctx,ops,q,g.plan);
    const z=simulate(ctx,ops,g.plan,{trace:true});
    assert(z.perfect);assert.deepEqual(z.actions,g.summary.actions);
    assert.equal(g.summary.team,new Set(g.plan.map(o=>o.name)).size);
    assert(units.length>g.summary.team);
    const moved=z.actions.filter(a=>a.action==='redeploy');
    assert(moved.every(a=>a.cooldown===70&&a.waited>=70&&a.from!==a.cell));
    assert.throws(()=>checkPlan(ctx,ops,{...q,maxRedeploys:0},g.plan),/再部署/);
    assert.throws(()=>checkPlan(ctx,ops,{...q,maxOperators:g.summary.team-1},g.plan),/人数/);
    const wrong=structuredClone(g.plan);wrong[moved[0].index].earliest-=4;
    assert.throws(()=>checkPlan(ctx,ops,q,wrong),/冷却/);
    if(q.challenge==='relay')assert(z.peakSlots===1&&z.damageEvents===0);
    else assert.deepEqual(moveControls(g.plan).map(x=>simulate(ctx,ops,x.plan).leaks),
      key.endsWith('motion')?[3,4,12]:[4,4,27]);
  }
});
withDB('同版本基准复核与批量入口默认不渲染',async()=>{
  assert.deepEqual(extractH8(catalog,d.rev),d);
  const g=getRecord('example-h84-duet');
  assert(validStamp(g)&&restoreH(d,g,g.request));
  assert.equal(restoreH(d,{...g,model:'old'},g.request),null);
  assert.equal(restoreH(d,{...g,notes:'changed'},g.request),null);
  for(const [text,id] of [['H8-4，必须换位，至少2次重部署','example-h84-duet'],['H8-4，不撤退','example-h84-six'],
    ['SK-1，自忍，至少一次再部署','example-sk1-return']]){
    const answer=await call('solve',{ref:d.rev,text});
    assert.equal(answer.state,'candidate');assert.equal(answer.solutions[0].origin.id,id);
    assert.equal(answer.replay,undefined);assert.equal(answer.search.cacheHit,true);
  }
  for(const text of ['H8-4，摆完挂机','7-18，必须换位'])assert.equal((await call('solve',{ref:d.rev,text})).state,'unsupported');
  const before=personal('guides').length;
  const r=await call('hunt',{profile:'stable',ref:d.rev,request:{maxOperators:1},workers:1,budget:2,finalists:1,trials:2});
  assert.equal(r.state,'no_verified');assert.equal(r.stats.rendered,0);
  assert.equal(r.stats.generated,0);assert.equal(loadRanked(r.id).view.state,r.state);
  assert.equal(personal('guides').length,before);
  assert(!readdirSync(join(isolated,'runs',r.id)).some(p=>p.endsWith('.html')));
  assert.throws(()=>loadRanked('../../other'),/编号/);
  await assert.rejects(call('hunt_read',{run:'../../other'}),/编号/);
  await assert.rejects(call('hunt',{profile:'stable',workers:0}),/越界|范围/);
  await assert.rejects(call('hunt',{stage:'1-7'}),/H8-4/);
});
