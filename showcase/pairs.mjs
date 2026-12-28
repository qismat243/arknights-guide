// Re-run matched controls. The 96 scenarios deliberately change parameters.
// A count is a description of this grid, never an estimated win rate.
import {readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {layoutH,runH} from '../erebus/core.js';
import {gridH,variationsH,individualH} from '../erebus/checks.js';
import {rngPool} from './pool.mjs';
import {digest} from './generate.mjs';
const file=path=>new URL('../'+path,import.meta.url);
const read=p=>JSON.parse(readFileSync(file(p),'utf8'));
const d=read('erebus/snapshot.json'),study=read('results/H8-4-contrast.json');
const q={...study.request,styles:['no_rng'],noBasicBy:['逻各斯']};
const seed=30169,groups=[['single',individualH().map(([,o])=>o)],['grid',gridH()],['jitter',variationsH(164,seed)]];
const trials=groups.flatMap(([,t])=>t);
const pool=rngPool(d,q,6);
function axis(first,rush){
  const p=structuredClone(study.plan);
  p.findLast(o=>o.name==='斩业星熊').casts=rush?[{after:'open',at:0}]:[];
  p.find(o=>o.name==='逻各斯').casts[0]={after:'first',at:first};
  return p;
}
function details(p){
  const z=runH(d,layoutH(d,p,q),{measure:true,trace:true,includeBonus:true,proc:'all'});
  const l=z.actions.filter(a=>a.kind==='skill'&&a.code==='L');
  return {ok:z.eligible,kills:z.kills,leaks:z.leaks,civil:z.evacuated,injured:z.civHit,lost:z.deadCiv,
    first:z.phases.first,second:z.phases.second,rainStart:z.phases.rain1,
    secondBall:+z.rain[1].first.toFixed(2),cleared:z.rain.map(x=>x.clean),logos:l.map(a=>a.at),
    nextReady:+(l[0].until+d.pool.L.skills.at(-1).cost).toFixed(2),
    fell:z.deaths,fireHits:z.logs.filter(e=>e.detail==='逻各斯'&&e.key==='火雨'),
    basic:z.details.filter(a=>a.code==='L').reduce((n,u)=>n+u.attacks,0),rolls:z.rolls};
}
async function trial(p){
  const parts=Array.from({length:Math.ceil(trials.length/5)},(_,i)=>({id:i,p,trials:trials.slice(i*5,i*5+5)}));
  const pages=await pool.map(parts,{firstFailure:false,observe:false});
  const failed=new Set();
  for(const {id,report}of pages){
    assert.equal(report.passed+report.fails.length,report.total);
    for(const item of report.fails)failed.add(id*5+item.index);
  }
  return failed;
}
const cases=[];
try{
  for(const first of [0,1,4,5]){
    const rush=axis(first,true),hold=axis(first,false);
    const a=await trial(rush),b=await trial(hold);
    let offset=0;const compare={};
    for(const [key,t]of groups){
      const cell={total:t.length,rushOnly:0,holdOnly:0,both:0,neither:0};
      for(let i=offset;i<offset+t.length;i++){
        cell[a.has(i)?b.has(i)?'neither':'holdOnly':b.has(i)?'rushOnly':'both']++;
      }
      compare[key]=cell;offset+=t.length;
    }
    const left=details(rush),right=details(hold);
    assert.equal(left.first,right.first);
    assert.equal(left.logos[0],right.logos[0]);
    assert.equal(left.nextReady,right.nextReady);
    assert.equal(left.basic+left.rolls+right.basic+right.rolls,0);
    assert.equal(right.kills,39);assert.equal(right.civil,12);
    assert(right.ok);
    cases.push({first,rush:left,hold:right,compare});
    console.log('第一条血后',first,'秒',compare.grid);
  }
}finally{await pool.close();}
const baseline=cases.find(a=>a.first===1),visible=cases.find(a=>a.first===5);
assert(cases[0].rush.ok&&cases[0].hold.ok);
assert.equal(baseline.rush.injured,2);assert.equal(baseline.rush.lost,0);
assert.equal(visible.rush.rainStart,visible.rush.logos[0]);
assert.equal(visible.rush.nextReady-visible.rush.fell.find(u=>u.name==='逻各斯').at,1);
assert.equal(visible.rush.lost,6);assert.equal(visible.compare.grid.holdOnly,72);
assert.equal(baseline.compare.grid.both+baseline.compare.grid.holdOnly,96);
const report={stage:d.code,ref:d.rev,scene:d.digest,model:d.model,seed,request:q,plan:study.plan,
  note:'first 为第一条血归零至逻各斯首次开技的设定延迟。rush 在无敌结束立即开斩业星熊三技能。hold 只删去这个动作。两边其余指令规则一致。结果均为模拟。各组使用完全相同的扰动，括号外的总数不代表实战胜率。',
  groups:groups.map(([key,t])=>({key,total:t.length,hash:digest(t)})),cases,rendered:false};
const text=JSON.stringify(report,null,2)+'\n',path=file('results/H8-4-pairs.json');
if(process.argv.includes('--verify'))assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),text);
else writeFileSync(path,text);
