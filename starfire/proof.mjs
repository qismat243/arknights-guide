import {openDB} from '../catalog/db.mjs';
import {oneStage} from '../catalog/query.mjs';
import {contentId} from '../catalog/source.mjs';
import {extractFire,FIRE} from './data.mjs';
import {keys,blueprint,fireSettings,focusSignal,resolveSignal,validateFire,fireRun,controlsFire,fireTags,fireTitle,describeFire} from './solver.mjs';
import {fireGroups,variations} from './search.mjs';
import {interpret} from '../styles/parse.mjs';
import {buildRecord} from '../library/archive.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const uri=p=>new URL('../'+p,import.meta.url),verify=process.argv.includes('--verify');
const read=p=>JSON.parse(readFileSync(uri(p),'utf8'));
function persist(path,val,compact=false){
  const body=JSON.stringify(val,null,compact?0:2)+'\n';
  if(verify)assert.equal(contentId(read(path)),contentId(JSON.parse(body)),path+' 复算不一致');
  else writeFileSync(uri(path),body);
}
const db=openDB();
try{
  const input=read('requests/H7-4-hunt.json'),d=extractFire(db,input.ref),s=oneStage(db,{ref:d.rev,stage:FIRE});
  const q=fireSettings(d,{...interpret(input.text),fireSignal:focusSignal}),plan=resolveSignal(d,q,blueprint(),focusSignal);
  assert(plan);
  const sim=validateFire(d,q,plan),z=sim.main,proof=controlsFire(d,q,plan);
  assert(sim.eligible&&z.kills===96&&!z.leaks&&!z.casualties.length);
  assert.deepEqual(z.steps.map(o=>[o.name,o.cell,o.dp,o.cost]),[['歌蕾蒂娅','B5',14,14],['乌尔比安','D3',23,23],['归溟幽灵鲨','D5',15,15]]);
  assert(z.actions.length===5&&z.manualActions===2&&z.phases.end>z.phases.first);
  assert(Math.abs(z.phases.rise-z.phases.first-30)<.05&&Math.abs(z.phases.vulnerable-z.phases.rise-15)<.05);
  assert.equal(z.outcomes.filter(o=>o.tag==='shield').length,8);
  assert.equal(z.outcomes.filter(o=>o.tag==='boss').length,1);
  assert.equal(new Set(z.outcomes.map(o=>o.id)).size,96);
  assert(!z.style.matched.includes('忍宗')&&!z.style.matched.includes('摆完挂机')&&z.style.matched.includes('不靠随机'));
  assert(proof.fixed.ok&&proof.omission.every(t=>!t.ok));
  const t0=performance.now();
  const results=async rows=>(await fireGroups(d,q,rows.map((x,i)=>({i,plan,signal:focusSignal,...x})),'sampleFire',5)).flat().sort((a,b)=>a.i-b.i);
  const timing=[];
  for(const hits of [2,3,4,5])for(const react of [.1,.4,.7,1,1.3,1.6,2,2.4])
    for(const ready of [.15,.5,1,1.5,2,3])for(const extraDelay of [[0,0,0],[.4,.6,.9],[.9,1.1,1.5]])
      timing.push({signal:{hits,atGate:true,react,ready},opts:{extraDelay}});
  const a=await results(timing);
  const timings=[2,3,4,5].map(hits=>{
    const c=a.filter(t=>timing[t.i].signal.hits===hits);
    return {hits,total:c.length,passed:c.filter(t=>t.ok).length,above20:c.filter(t=>t.ok&&t.minHp>.2).length,
      byReaction:[...new Set(timing.map(t=>t.signal.react))].map(react=>{
        const rows=c.filter(t=>timing[t.i].signal.react===react);
        return {react,count:rows.length,passed:rows.filter(t=>t.ok).length,minHp:Math.min(...rows.map(t=>t.minHp))};
      })};
  });
  const potential=[];
  for(let g=1;g<=6;g++)for(let u=1;u<=6;u++)for(let p=1;p<=6;p++){
    const trial=structuredClone(q);
    keys.forEach((k,i)=>trial.training[k].potential=[g,u,p][i]);
    const r=fireRun(d,trial,plan,{signal:focusSignal});
    potential.push({levels:[g,u,p],ok:r.eligible,fees:r.steps.map(t=>t.dp),firstLeak:r.leaked[0]?.route??null,down:r.casualties,
      low:r.minHpFraction,kills:r.kills,casts:r.actions.slice(3).map(o=>o.kills)});
  }
  const deployment=[];
  for(const a of [0,.5,1,1.5])for(const b of [0,.5,1,1.5,2])for(const c of [0,1,2,4,6])
    deployment.push({opts:{extraDelay:[a,b,c]}});
  const delayResult=await results(deployment);
  const delays={total:delayResult.length,passed:delayResult.filter(t=>t.ok).length,minimum:Math.min(...delayResult.map(t=>t.minHp)),
    inputs:deployment.map((p,i)=>({lag:p.opts.extraDelay,ok:delayResult[i].ok}))};
  const count=1024,seed=720436;
  const configs=variations(count,seed),holdout=await results(configs.map(opts=>({opts})));
  const totals=rows=>({total:rows.length,passed:rows.filter(t=>t.ok).length,
    misses:rows.filter(t=>!t.ok).map(t=>({i:t.i,leaks:t.leaks,down:t.down,first:t.first}))});
  const stress={...totals(holdout),seed};
  const compare=await results(configs.slice(0,128).map(opts=>({opts,signal:null})));
  const both={total:compare.length,same:0,visualOnly:0,secondsOnly:0,neither:0};
  for(const [i,t] of compare.entries())both[holdout[i].ok?t.ok?'same':'visualOnly':t.ok?'secondsOnly':'neither']++;
  const key=contentId({plan,signal:focusSignal}).slice(0,18);
  const t=z.log.filter(o=>o.key==='命中首领'&&o.phase===1&&o.detail===keys[1]).slice(0,5);
  assert.equal(t[2].t,z.actions[3].cueAt);
  const packet={id:'example-h74-hunters',key,stage:s.id,code:d.code,rev:d.rev,scene:d.digest,model:d.model,
    playtest:'unverified',request:q,plan,actions:z.actions,phases:z.phases,
    thematics:{members:3,groundOnly:true,bench:0,manual:2,targets:96,defenders:8},
    classification:{facts:z.style.facts,observed:z.style.matched},timings,delays,controls:proof,
    training:{order:keys,passed:potential.filter(t=>t.ok).length,total:potential.length,profiles:potential},
    audit:{checks:[sim.held,sim.checks.length],issues:sim.checks.filter(c=>!c.ok).map(c=>c.name),grid:[sim.grid.held,sim.grid.total],
      firstStrikes:t,damage:z.units.map(u=>[u.name,u.boss1,u.boss2]),shields:z.outcomes.filter(x=>x.tag==='shield'),stress,paired:both},
    caveat:'编队限定三名深海猎人，模型复算。位移、地形、选敌、同帧结算与技能数值敏感，替身触发或干员倒下均按失败计。检查通过数不能当成客户端胜率。'};
  const record=buildRecord(db,s,{request:q,title:fireTitle,notes:describeFire(q),
    tags:[...fireTags,'需复核'],source:'starfire/1 · '+key,
    context:{key,scene:d.digest,holdout:{passed:stress.passed,total:stress.total,seed},timings,controls:proof}},sim);
  persist('starfire/snapshot.json',d,true);
  persist('results/H7-4-audit.json',packet);
  persist('requests/H7-4-simulate.json',{stage:d.code,ref:d.rev,request:q,plan,save:false,exportReplay:false});
  persist('starfire/records.json',[{...record,id:packet.id,revision:1,saved:'2026-12-27T05:33:15.000Z'}]);
  console.log('H7-4',key,sim.held,sim.grid.held,'potential',packet.training.passed,'timings',timings.map(t=>[t.hits,t.passed,t.above20]),
    'delays',delays.passed,'stress',stress.passed,stress.total,both,'ms',Math.round(performance.now()-t0));
}finally{db.close()}
