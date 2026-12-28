// Recompute the no-module result independently of the search cache.
import {readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {openDB} from '../catalog/db.mjs';
import {oneStage} from '../catalog/query.mjs';
import {contentId} from '../catalog/source.mjs';
import {buildRecord} from '../library/archive.mjs';
import {FROST,extractFrost} from './data.mjs';
import {classicTable,classicScene} from './potential.mjs';
import {frameCheck} from './frame-check.mjs';
import {compileFrost,runFrost} from './engine.mjs';
import {frameGrid,externalPlan,settingsFrost,validateFrost} from './checks.mjs';
import {classicTitle,classicTags,classicPreset,classicNotes,classicVariants,classicVersion,compareClassic} from './classic.mjs';
import {slug} from './planner.mjs';
import {interpret} from '../styles/parse.mjs';
import {topicVersion} from '../showcase/headline.js';

const file=path=>new URL('../'+path,import.meta.url);
const read=path=>readFileSync(file(path),'utf8').replaceAll('\r\n','\n');
const verify=process.argv.includes('--verify');
const write=(path,x)=>{
  const body=JSON.stringify(x,null,2)+'\n';
  if(!verify)writeFileSync(file(path),body);
  else assert.equal(contentId(read(path)),contentId(body),path+' 的数值结果已变化');
};
const db=openDB();
try{
  const inp=JSON.parse(read('requests/H6-2-classic-hunt.json')),ref=inp.ref;
  const s=oneStage(db,{stage:FROST,ref}),base=extractFrost(db,ref),table=classicTable(db,base);
  const d=classicScene(base,table),q=settingsFrost(d,interpret(inp.text)),p=classicPreset;
  const plan=externalPlan(d,p),r=validateFrost(d,q,plan),controls=compareClassic(d,p);
  const {workers,text,ref:version,...opts}=inp;
  const options={budget:opts.budget,seed:opts.seed,finalists:opts.finalists,samples:opts.samples,profile:opts.profile,useLibrary:opts.useLibrary};
  const spec={format:classicVersion,topicVersion,stage:FROST,ref,scene:d.digest,request:q,options};
  const run='frost-'+contentId(spec).slice(0,16),item=slug(p);
  const ids=[...new Set(r.main.steps.map(x=>x.operatorId))];
  assert.equal(ids.length,3);
  assert(r.eligible&&r.headline.ok&&r.checks.at(-1).ok&&r.main.steps.every(x=>x.gear==='none'&&!x.module));
  assert.deepEqual(r.main.actions.map(x=>[x.name,x.at,x.cell,x.facing??null,x.dp??null]),[
    ['蓝毒',12,'F4','E',22],['能天使',37,'H4','S',34],['白金',39,'C4','S',22],
    ['蓝毒',133,'F4',null,null],['蓝毒',204,'F4',null,null]
  ]);
  assert.deepEqual(r.main.style.matched.includes('自忍'),false);
  assert.deepEqual(r.main.style.matched.includes('摆完挂机'),false);
  assert(controls.frame.ok&&!controls.frame.caught.length&&controls.finish.split);
  assert(controls.drop.every(x=>x.leaks>0)&&controls.decisive.at===204);
  assert.deepEqual(controls.remove.map(t=>[t.kills,t.frameKills]),[[36,36],[35,35]]);
  assert.deepEqual(controls.decisive.frameLost.map(t=>t.id),[34]);
  assert.equal(controls.finish.hit.hp,126);assert.equal(controls.finish.frameHit.hp,126);
  const roster='BEP';
  const simulate=(scene,a,opt={})=>runFrost(compileFrost(scene,{...opt,roster}),a,{trace:true});
  const b=simulate(d,p);
  assert.equal(b.logs.length,36);assert.equal(new Set(b.logs.map(t=>t.id)).size,36);
  const pot=[],failures=[];
  for(let P=1;P<=6;P++)for(let E=1;E<=6;E++)for(let t=1;t<=6;t++){
    const scene=classicScene(base,table,{P,E,b:t});
    const a=simulate(scene,p),f=frameCheck(scene,p,{allHits:true});
    const fees=p.map((o,i)=>d.initial+o.at-p.slice(0,i).reduce((v,h)=>v+scene.pool[h.code].cost,0));
    const record={tiers:[t,E,P],fees,kills:a.kills,frame:f.kills,margin:a.margin,
      finish:f.final.filter(x=>[29,34].includes(x.id)),lastHit:f.trace.filter(x=>x.id===29).at(-1)};
    pot.push(record);
    if(!a.ok||!f.ok)failures.push(record);
  }
  const potential={order:p.map(t=>d.pool[t.code].name),total:pot.length,pass:pot.length-failures.length,failures,
    feeRanges:p.map((_,i)=>[Math.min(...pot.map(v=>v.fees[i])),Math.max(...pot.map(v=>v.fees[i]))]),
    sameTiers:pot.filter(o=>new Set(o.tiers).size===1),sameLastHit:pot.filter(o=>o.lastHit?.hp===126&&o.lastHit.src==='白金').length};
  assert.equal(potential.pass,216);
  const frameCases=frameGrid(),miss=[];
  for(const [i,config] of frameCases.entries()){
    const f=frameCheck(d,p,config);if(!f.ok)miss.push({i,lost:f.lost,caught:f.caught});
  }
  function stressGroup(total,seed){
    const failed=[];
    const histogram={};
    for(const [index,opt] of classicVariants(total,seed).entries()){
      const x=runFrost(compileFrost(d,{...opt,roster}),p);
      if(!x.ok){
        failed.push({index,firstLeak:x.firstLeak,kills:x.kills});
        const k=x.firstLeak?.i??'unknown';histogram[k]=(histogram[k]??0)+1;
      }
    }
    return {seed,total,held:total-failed.length,histogram,failed};
  }
  const screen=stressGroup(options.samples,options.seed),holdout=stressGroup(2048,26009101);
  const sensitivity={seed:holdout.seed,total:holdout.total,held:holdout.held,misses:holdout.failed.map(k=>k.firstLeak?.i)};
  r.sensitivity=sensitivity;
  const window=[];
  // Move one input at a time. Shift both skill presses together for
  // a second sweep, preserving the cooldown and never rounding it down.
  for(const input of ['蓝毒','能天使','白金','第一次开技','第二次开技','两次一起'])for(let dt=-5;dt<=5;dt++){
    const a=structuredClone(p);
    if(input==='两次一起')a[0].casts=a[0].casts.map(t=>t+dt);
    else if(input.includes('开技'))a[0].casts[input==='第一次开技'?0:1]+=dt;
    else a.find(v=>d.pool[v.code].name===input).at+=dt;
    if(a[0].casts[1]-a[0].casts[0]<70||a[1].at>=a[2].at||a[2].at<30)continue;
    const v=simulate(d,a),f=frameCheck(d,a);
    window.push({input,dt,kills:v.kills,frameKills:f.kills,first:v.firstLeak?.i??null,frameLosses:f.lost.map(t=>t.id)});
  }
  // Isolate operator timing errors from changes in the combat model.
  // Use the three choices on all five actual inputs, with no resampling.
  const offsets=[-.5,0,.5],timing={offsets,expected:3**5,total:0,both:0,minimumMargin:Infinity,failed:[]};
  for(const blue of offsets)for(const angel of offsets)for(const platinum of offsets)
    for(const first of offsets)for(const last of offsets){
      const x=structuredClone(p);
      x[0].at+=blue;x[1].at+=angel;x[2].at+=platinum;
      x[0].casts[0]+=first;x[0].casts[1]+=last;
      const v=simulate(d,x),f=frameCheck(d,x);
      timing.total++;
      if(v.ok&&f.ok){timing.both++;timing.minimumMargin=Math.min(timing.minimumMargin,v.margin);}
      else timing.failed.push({blue,angel,platinum,first,last,event:v.firstLeak,frame:f.lost});
    }
  assert.equal(timing.total,timing.expected);
  assert.equal(timing.both,timing.total);
  const paired={total:0,both:0,onlyBothCasts:0,onlyLast:0,neither:0};
  const lean=p.map(t=>({...t,casts:t.casts.slice(1)}));
  for(const opt of frameCases){
    const a=frameCheck(d,p,opt),b=frameCheck(d,lean,opt);
    paired.total++;paired[a.ok?b.ok?'both':'onlyBothCasts':b.ok?'onlyLast':'neither']++;
  }
  const sensitivityNote='部分扰动会漏怪。注意第 3 行右侧和第 7 行左侧两处蓝门。';
  const guide=buildRecord(db,s,{title:classicTitle,request:q,tags:[...classicTags,'需复核'],
    notes:classicNotes(d)+' 第 133 秒与第 204 秒开启毒液散射。一潜基准中，约 220 秒蓝毒收右上组长，左下组长被白金打到 126 血后自行流失退场。'+sensitivityNote,
    source:run+' / '+item,context:{run,candidate:item,finish:controls.finish,remove:controls.remove,
      frames:[frameCases.length-miss.length,frameCases.length],sensitivity,rendered:false}},r);
  const doc={stage:d.code,name:d.name,ref,model:d.model,scene:d.digest,run,item,request:q,plan,steps:r.main.steps,actions:r.main.actions,
    headline:r.headline,rendered:false,playtest:'unverified',style:r.main.style,log:{kills:b.kills,leaks:b.leaks,time:b.time,events:b.logs},
    controls,potential,window,checks:{single:[r.held,r.checks.length],failed:r.checks.filter(t=>!t.ok).map(t=>t.name),cross:[r.grid.held,r.grid.total],
      frames:[frameCases.length-miss.length,frameCases.length],miss,paired,timing,screening:screen,holdout},
    note:'仅为两种数值模型的结果。共享底表、基本移动、蓄力与伤害假设。时间、余血随练度和模型变化。不代表实战胜率或全服纪录。'};
  write('frost/classic-records.json',[{...guide,id:'example-h62-classic',revision:1,saved:'2026-12-17T04:37:26.000Z'}]);
  write('results/H6-2-classic-audit.json',doc);
  write('requests/H6-2-classic-simulate.json',{stage:d.code,request:q,ref,plan,save:false,exportReplay:false});
  console.log('H6-2 零模组复算',run,item,doc.checks.single,doc.checks.cross,doc.checks.frames,[screen.held,screen.total],
    [holdout.held,holdout.total],holdout.histogram,paired,potential.sameLastHit);
}finally{db.close();}
