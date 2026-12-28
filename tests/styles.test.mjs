import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdtempSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {project,openDB,store,row} from '../catalog/db.mjs';
import {call} from '../ai/tools.mjs';
import {loadData} from '../src/load.js';
import {roster} from '../src/roster.js';
import {interpret} from '../styles/parse.mjs';
import {rulesFor,styleCatalog,styleGrade,styleReport} from '../styles/rules.js';
import {layoutH,runH} from '../erebus/core.js';
import {assessTheme} from '../showcase/novelty.mjs';
import {inspectImpact,byAngle,simpleReturn} from '../showcase/impact.mjs';
import {setups,lostTargets} from '../showcase/chain.mjs';

const read=k=>JSON.parse(readFileSync(join(project,k),'utf8'));
const d=read('erebus/snapshot.json'),ref=d.rev,proof=read('results/H8-4-contrast.json');
const root=mkdtempSync(join(tmpdir(),'ark-style-'));
process.env.ARK_LIBRARY=join(root,'mine');
process.env.ARK_SHOWCASE=join(root,'runs');
const db=existsSync(join(store,'catalog.sqlite'))?openDB():null;
const useDB=db&&row(db,'SELECT 1 FROM versions WHERE rev=?',ref)?test:test.skip;
after(()=>db?.close());

test('自闭、忍宗、孤岛、禁普攻、仅技能伤害和编队条件的语义独立',()=>{
  assert.equal(styleCatalog.length,19);
  const a=interpret('SK-1，自闭，忍宗，双岛，最多二十次操作，至少十三次重部署，纯狙击');
  assert.equal(a.maxActions,20);assert.equal(a.minRedeploys,13);
  assert.deepEqual(a.onlyClasses,['SNIPER']);
  const r=rulesFor(a);assert(r.ids.includes('relay'));assert.equal(r.slots,1);assert.equal(r.minCells,2);
  assert.equal(rulesFor(interpret('SK-1，单格自忍')).cells,1);
  assert.equal(interpret('SK-1，自忍').challenge,'relay');
  assert.deepEqual(interpret('H8-4，逻各斯零普攻，不凹概率'),{stage:'H8-4',noBasicBy:['逻各斯'],styles:['no_rng']});
  assert.throws(()=>interpret('SK-1，最多三三次操作'),/数量/);
  for(const text of ['SK-1，孤岛，双岛','SK-1，孤岛，必须换位','SK-1，静默，纯技能伤害','SK-1，无A组，快活队',
    'SK-1，单人，白金、能天使零普攻','SK-1，孤岛，最多零格'])
    assert.throws(()=>interpret(text),/冲突/);
  assert.throws(()=>rulesFor({styles:['虚构打法']}),/未知/);
  const e={complete:true,peak:1,damageEvents:0,avoided:0,externalKills:0,
    stints:[{name:'甲',cell:'F4',job:'CASTER',stars:4,basics:0,attacks:1,casts:1,otherDamage:0,skillDamage:90,duration:.3}]};
  const q={styles:['自忍','只用技能','全队零普攻']};
  assert.equal(styleGrade(styleReport(q,e)),'matched');
  assert.equal(styleGrade(styleReport({...q,noBasicBy:['乙']},e)),'failed');
  assert.equal(styleGrade(styleReport(q,{...e,avoided:1})),'failed');
  assert.equal(styleGrade(styleReport(q,{...e,externalKills:1})),'failed');
  assert.equal(styleGrade(styleReport(q,{...e,complete:false})),'unknown');
  assert.equal(styleGrade(styleReport({styles:['no_rng']},e)),'unknown');
  assert.equal(styleGrade(styleReport({styles:['忍宗']},{...e,damageEvents:undefined})),'unknown');
});

test('常规不靠随机按当前练度识别随机天赋，缺失的判定不能自动放行',()=>{
  const data=loadData(),stage=data.stages.find(s=>s.code==='SK-1');
  const pool=elite=>roster(data,stage,{stage:stage.code,elite,level:30,styles:['no_rng']}).ops.map(a=>a.name);
  const mid=pool(1),high=pool(2);
  assert(mid.includes('能天使')&&!high.includes('能天使'));
  for(const name of ['远山','杜林','安赛尔','月见夜','星熊','古米','克洛丝','斑点','红豆'])assert(!mid.includes(name),name);
  assert(high.includes('夜烟'));
});

test('H8-4 只认证逻各斯本人没有常规攻击，全队受伤和常规出手可反证',()=>{
  const {plan}=proof;
  const audit={styles:['ninja','no_basics','no_a_team','no_rng'],noBasicBy:['逻各斯']};
  const a=runH(d,layoutH(d,plan),{measure:true,trace:true,includeBonus:true,proc:'all',audit});
  assert(a.perfect&&!a.eligible);
  assert.deepEqual(a.style.checks.map(k=>k.pass),[false,false,false,true,true]);
  assert.deepEqual([a.style.facts.normalStarts,a.style.facts.hitsTaken,a.rolls,a.procCount],[63,517,0,0]);
  assert.equal(a.style.stints.filter(o=>o.name==='逻各斯').length,1);
  assert.equal(a.contacts,undefined);assert.equal(a.frames,undefined);
  assert(!runH(d,layoutH(d,plan,{maxActions:14})).eligible);
});

test('优先有反例的控伤机制，留场保留开技能打赢时降低多余返场的权重',()=>{
  const old=read('results/H8-4-selected.json');
  const audit=x=>{
    const z=runH(d,layoutH(d,x.plan,x.request),{trace:true,contacts:true,measure:true});
    assert(z.eligible);
    return inspectImpact(d,x.request,x.plan,z);
  };
  const a=audit(old),b=audit(proof);
  assert.equal(a.oversold[0].code,'T');
  assert(runH(d,layoutH(d,simpleReturn(old.plan,7))).eligible);
  assert.equal(simpleReturn(old.plan,0),null);
  assert(b.score>a.score&&b.oldScore<a.oldScore);
  assert.deepEqual(b,proof.impact);
  assert.equal(b.axes.rescue,0);assert.equal(b.axes.chain,0);
  const clock=b.examples.find(o=>o.kind==='clock');
  assert.equal(clock.fasterBy,6);assert(clock.rushBall<clock.sameDefense&&clock.patientBall>clock.sameDefense);
  assert(proof.cross[0].rush.ok&&proof.cross[0].hold.ok);
  assert.equal(proof.cross[1].rush.wounded,2);assert.equal(proof.cross[1].rush.lost,0);
  assert(proof.cross[4].hold.ok&&proof.cross[4].rush.lost===6);
  assert(proof.cross[4].paired.every(k=>!k.rush&&k.hold));
  const entry=(key,impact)=>({key,impact,score:impact.score,metrics:{used:5}});
  const selected=byAngle([entry('b',b),entry('c',b),entry('a',a)],5);
  assert.deepEqual(selected.map(x=>x.key),['b','a']);
});

test('选择时检查公开先例和更早的安全操作，不把主动等到最后当成被迫救场',()=>{
  const q=proof.request,readImpact=p=>{
    const z=runH(d,layoutH(d,p,q),{trace:true,contacts:true,measure:true});
    assert(z.eligible);
    return {p,metrics:{used:z.used,clears:z.rain.map(x=>x.clean)},impact:inspectImpact(d,q,p,z)};
  };
  const candidate=readImpact(proof.plan),theme=assessTheme(d.stageId,candidate);
  assert.equal(theme.status,'study_only');
  assert(theme.sources.some(o=>o.key==='defense-cycle'));
  assert(theme.sources.some(o=>o.key==='projectile'&&o.people===2));
  const tight=readImpact(read('requests/H8-4-tight-control.json'));
  const move=tight.impact.examples.find(x=>x.kind==='move'&&x.code==='H');
  assert.equal(move.lateLoss,239.2);assert.equal(move.safeEarlier,230);
  assert.equal(move.deadline,null);assert.equal(tight.impact.axes.rescue,0);
  const study=read('results/H8-4-pairs.json');
  const [now,one,four,five]=study.cases;
  assert(now.rush.ok&&now.hold.ok&&one.hold.ok);
  assert.equal(one.compare.grid.holdOnly+one.compare.grid.both,96);
  assert.equal(four.compare.grid.holdOnly,72);
  assert.equal(five.rush.nextReady-five.rush.fell[0].at,1);
  assert.equal(five.rush.lost,6);assert.equal(five.hold.civil,12);
});

test('连锁候选须有共同目标、不同出手者，删除前招后目标未在同一时段被击杀',()=>{
  const finish=[1,2,3,4].map(id=>({id,at:10+id*.25,code:'T',lethal:true}));
  const setup=[1,2].map(id=>({id,at:9,code:'H',cast:0,index:2,lethal:false}));
  assert.equal(setups(finish).length,0);
  assert.equal(setups([...setup.map(x=>({...x,code:'T'})),...finish]).length,0);
  assert.equal(setups([...setup.map(x=>({...x,at:0})),...finish]).length,0);
  const [one]=setups([...setup,...finish]);assert.equal(one.targets.length,2);
  const other={outcomes:finish.slice(2),time:30,stats:{remnant:0}};
  assert.deepEqual(lostTargets(one,other),[1,2]);
  assert.deepEqual(lostTargets(one,{...other,outcomes:finish}),[]);
  assert.deepEqual(lostTargets(one,{...other,deaths:[{at:9}]}),[]);
  assert.deepEqual(lostTargets(one,{...other,stats:{remnant:1}}),[]);
  assert.deepEqual(lostTargets(one,{...other,time:9}),[]);
});

useDB('复合条件经 AI 接口、归档和独立复算往返，专项无虚假的播放链接',async()=>{
  const list=await call('styles');assert.equal(list.items.length,19);assert.equal(list.pool.length,6);
  const first=await call('style_check',{id:'example-h84-duet',text:'忍宗，逻各斯零普攻'});
  assert.equal(first.state,'mismatch');assert.equal(first.checks.at(-1).actual,29);
  const run=async(text,budget=8500)=>{
    const a=await call('solve',{ref,text,budget,finalists:3,save:true});
    assert(['candidate','fragile'].includes(a.state),text+' '+a.state);assert(!a.replay);
    const z=a.solutions[0],f=z.summary.style;assert(f.ok);assert(z.saved.id);
    return {z,f:f.facts,id:z.saved.id};
  };
  const snipers=await run('SK-1，忍宗，纯狙击，双岛');
  assert.equal(snipers.f.tiles.length,2);assert.equal(snipers.f.hitsTaken,0);
  assert.equal((await call('style_check',{id:snipers.id,text:'忍宗，双岛，纯狙击'})).state,'matched');
  const single=await run('SK-1，自闭');
  assert.equal(single.f.peak,1);
  const island=await run('SK-1，孤岛忍宗');assert.equal(island.f.tiles.length,1);
  const ward=await run('SK-2，无A组，忍宗，双岛，纯术师');
  assert(ward.f.normalStarts>0&&ward.f.nonSkillDamage===0);assert.equal(ward.z.saved.url,null);
  assert.equal((await call('style_check',{id:ward.id,text:'无A组，只用技能'})).state,'matched');
  assert.equal((await call('style_check',{id:ward.id,text:'禁普攻'})).state,'mismatch');
  const drop=await run('0-8，孤岛忍宗，快活队，禁普攻，一秒流，只用F4，最多3人');
  assert.deepEqual(drop.f.tiles,['F4']);assert.equal(drop.f.peak,1);assert.equal(drop.f.normalStarts,0);
  assert(drop.f.redeploys>0&&drop.f.longest<=1&&drop.z.saved.url===null);
  const f=await call('style_check',{id:drop.id,text:'孤岛忍宗，一秒流，禁普攻，快活队'});
  assert.equal(f.state,'matched');
  const v=await call('revalidate',{id:drop.id,original:true});assert.equal(v.changed,false);
  assert(!readdirSync(root,{recursive:true}).some(name=>name.endsWith('.html')));
  const ambiguous=await call('solve',{stage:'act56side_01',request:{styles:['ninja']},ref,budget:1});
  assert.equal(ambiguous.state,'unsupported');
  for(const text of ['SK-1，无A组，禁止普攻','7-18，禁普攻','H8-4，摆完挂机，忍宗'])
    assert.equal((await call('solve',{ref,text,budget:1})).state,'unsupported');
});
