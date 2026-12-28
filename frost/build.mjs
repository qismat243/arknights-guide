// Recompute one portable result without using local search caches or rendering.
import {readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {openDB} from '../catalog/db.mjs';
import {oneStage} from '../catalog/query.mjs';
import {contentId} from '../catalog/source.mjs';
import {buildRecord} from '../library/archive.mjs';
import {FROST,extractFrost} from './data.mjs';
import {frameCheck} from './frame-check.mjs';
import {testPotentials} from './potential.mjs';
import {compileFrost,runFrost} from './engine.mjs';
import {slug,frostTitle,frostNote,frostTags,format} from './planner.mjs';
import {frameGrid,preset,externalPlan,compareTrio,variants,frameVariants,settingsFrost,validateFrost,ordered} from './checks.mjs';
import {interpret} from '../styles/parse.mjs';
import {topicVersion} from '../showcase/headline.js';
const file=path=>new URL('../'+path,import.meta.url);
const read=path=>readFileSync(file(path),'utf8').replaceAll('\r\n','\n');
const json=path=>JSON.parse(read(path));
const verify=process.argv.includes('--verify');
const db=openDB();
const write=(path,x,pretty=2)=>{
  const body=JSON.stringify(x,null,pretty)+'\n';
  if(!verify)writeFileSync(file(path),body);
  else assert.equal(contentId(read(path)),contentId(body),path+' 未能按固定输入复现');
};
try{
  const inp=json('requests/H6-2-hunt.json'),rev=inp.ref;
  const s=oneStage(db,{stage:FROST,ref:rev}),d=extractFrost(db,rev);
  const q=settingsFrost(d,interpret(inp.text));
  const plan=externalPlan(d,preset),r=validateFrost(d,q,plan),controls=compareTrio(d,preset);
  assert(r.eligible&&r.allPassed&&r.headline.ok);
  assert.deepEqual(r.headline.topics.map(x=>x.id),['ninja','profession']);
  assert.deepEqual(r.main.actions.map(x=>[x.name,x.at,x.cell,x.facing,x.dp]),[
    ['白金',10,'H4','W',20],['能天使',32,'C4','S',29],['蓝毒',34,'D4','S',17]
  ]);
  assert(controls.frame.ok&&controls.frame.throwers.length===4&&controls.frame.caught.length===0);
  assert.equal(controls.earlier?.at,30);
  assert(controls.drop.every(a=>a.leaks>0));
  const grid=frameGrid(),miss=[],t0=structuredClone(preset);
  t0.find(o=>o.code==='E').at=30;
  const narrow=grid.map(opt=>frameCheck(d,preset,opt));
  for(const [i,z] of narrow.entries())if(!z.ok)miss.push(i);
  assert.deepEqual(miss,[]);
  function stressGroup(count,seed){
    const failed=[];
    for(const [i,opt] of variants(count,seed).entries()){
      const x=runFrost(compileFrost(d,{...opt,roster:ordered}),preset);
      if(!x.ok)failed.push({index:i,firstLeak:x.firstLeak,kills:x.kills,settings:opt});
    }
    return {seed,total:count,held:count-failed.length,failed};
  }
  const screen=stressGroup(inp.samples,inp.seed),unseen=stressGroup(2048,10012707);
  const early={both:0,onlyRecommended:0,onlyEarly:0,neither:0,withExposure:0,earlyLost33:0};
  const paired=frameVariants(256,210783);
  for(const opt of paired){
    const a=frameCheck(d,preset,opt),b=frameCheck(d,t0,opt);
    early[a.ok?b.ok?'both':'onlyRecommended':b.ok?'onlyEarly':'neither']++;
    if(a.caught.length||b.caught.length)early.withExposure++;
    if(b.lost.some(x=>x.id===33))early.earlyLost33++;
  }
  const full=runFrost(compileFrost(d,{roster:ordered}),preset,{trace:true});
  assert.equal(full.logs.length,36);
  assert.equal(new Set(full.logs.map(x=>x.id)).size,36);
  assert.equal(early.withExposure,0);
  const {workers,text,ref,...options}=inp;
  const spec={format,topicVersion,stage:FROST,ref,scene:d.digest,request:q,
    options:{budget:options.budget,seed:options.seed,finalists:options.finalists,samples:options.samples,profile:options.profile,useLibrary:options.useLibrary}};
  const run='frost-'+contentId(spec).slice(0,16);
  const item=slug(preset);
  const sensitivity={seed:unseen.seed,total:unseen.total,held:unseen.held,misses:unseen.failed.map(x=>x.firstLeak?.i)};
  r.sensitivity=sensitivity;
  const guide=buildRecord(db,s,{title:frostTitle,request:q,tags:[...frostTags,'需复核'],
    notes:frostNote+' 第 32 秒下能天使，让第五轮过载赶上从上路绕到下路的狂暴宿主组长。另查第 3 行右侧出口，混合扰动下曾有漏怪。',
    source:run+' / '+item,context:{run,candidate:item,paired:early,changed:controls.earlier,
      drop:controls.drop,frames:[narrow.length-miss.length,narrow.length],sensitivity,rendered:false}},r);
  const potential=testPotentials(db,d);
  assert.equal(potential.total,216);assert.equal(potential.pass,216);
  const output={stage:d.code,name:d.name,scene:d.digest,model:d.model,ref,run,item,request:q,plan,steps:r.main.steps,
    rendered:false,playtest:'unverified',headline:r.headline,log:{kills:full.kills,leaks:full.leaks,time:full.time,events:full.logs},
    style:r.main.style,controls,potential,checks:{single:[r.held,r.checks.length],cross:[r.grid.held,r.grid.total],
      frames:[narrow.length-miss.length,narrow.length],frameMisses:miss,paired:{total:paired.length,seed:210783,earlyAt:30,heldAt:32,...early},
      screening:screen,holdout:unseen},
    note:'同排开服速射手专项，按当前模组。不同步进共享国服表、路径和主要假设。检查失败单独列出，不能推算实战胜率或证明最少人数。'};
  write('frost/snapshot.json',d,0);
  write('frost/records.json',[{...guide,id:'example-h62-marksmen',revision:1,saved:'2026-12-16T19:13:40.000Z'}]);
  write('results/H6-2-audit.json',output);
  write('requests/H6-2-simulate.json',{stage:d.code,request:q,ref,plan,save:false,exportReplay:false});
  console.log('H6-2 核心挑战复算',run,item,output.checks.single,output.checks.cross,output.checks.frames,
    [screen.held,screen.total],[unseen.held,unseen.total],early);
}finally{db.close();}
