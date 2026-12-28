import {readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {layoutH,runH,contrastH} from '../erebus/core.js';
import {individualH} from '../erebus/checks.js';
import {inspectImpact} from './impact.mjs';
import {measure} from './metrics.mjs';
const file=path=>new URL('../'+path,import.meta.url);
const json=path=>JSON.parse(readFileSync(file(path)));
const d=json('erebus/snapshot.json'),old=json('results/H8-4-selected.json');
assert.equal(d.digest,old.scene);
// Simpler baseline keeps the unit in play *and* preserves the scheduled
// skill. Compare deleting the action with deleting only the extra deployment.
function keep(p){
  const next=structuredClone(p),third=next.pop(),second=next.findLast(x=>x.name===third.name);
  delete second.retire;second.casts.push(...third.casts);return next;
}
function counter(delay){
  const p=keep(old.plan);
  p[4].casts[1]={after:'return',at:1};
  p[5].casts=delay==null?[]:[{after:'open',at:delay}];
  return p;
}
const q={...old.request,minRedeploys:2};
function details(p,opts={}){
  const z=runH(d,layoutH(d,p),{measure:true,trace:true,...opts}),m=measure(z);
  const logic=z.actions.filter(a=>a.code==='L'&&a.kind==='skill');
  return {ok:z.eligible,kills:z.kills,civil:z.evacuated,wounded:z.civHit,lost:z.deadCiv,down:z.deaths.map(x=>x.name),
    leaks:z.leaks,unmodeled:z.stats.remnant,actions:z.actions.length,second:z.phases.second,
    fight:m.active,skill:logic.map(a=>a.at),firstBall:z.rain.map(a=>+a.first.toFixed(2)),
    rows:z.rain.map(a=>({clear:a.clean,defended:a.blocked,civil:a.civil,passed:a.pass})),
    basic:z.details.filter(a=>a.code==='L').reduce((s,o)=>s+o.attacks,0),
    random:z.rolls,earliest:z.events.find(a=>['平民受伤','倒下','漏怪','召唤分支'].includes(a.key)),
    peak:m.burst.value,finisher:m.finisher};
}
const variants=[null,0,1,2,3,4,5,10,20,22].map(delay=>({delay,...details(counter(delay))}));
const noSkill=counter(null);
const handoffs=Object.fromEntries(['stayT','stayCellT','top','stayCellH','hold'].map(mode=>[mode,details(contrastH(noSkill,mode))]));
const settings=[['基准',{}],['60 Hz',{hz:60}],['90 Hz',{hz:90}],['改用表内出怪时间',{raw:true}],
  ['强制追加且优先选最前',{includeBonus:true,proc:'all',target:'front'}],['首发较晚',{firstFire:80/30}],
  ['火球 1.8 格每秒',{bulletSpeed:1.8}],['首列提前',{firstGap:.2}],['指令晚 0.3 秒',{triggerLag:.3}]];
const paired=settings.map(([name,options])=>{
  const three=[0,4,null].map(delay=>details(counter(delay),options));
  return {name,options,wounded:three.map(z=>z.wounded),ok:three.map(z=>z.ok),leaks:three.map(z=>z.leaks)};
});
// Change *only* the time of the first defense. The second cast still
// follows the same trigger and cannot start before the skill is ready.
const cross=[0,1,2,3,4,5,6].map(afterFirst=>{
  const at=(guard,options={})=>{
    const p=counter(guard);
    p.find(u=>u.name==='逻各斯').casts[0].at=afterFirst;
    const a=details(p,{includeBonus:true,proc:'all',...options});
    return {ok:a.ok,cleared:a.rows.map(b=>b.clear),wounded:a.wounded,lost:a.lost,down:a.down,
      skill:a.skill,kill:a.second,firstBall:a.firstBall[1],basics:a.basic,rolls:a.random,leaks:a.leaks};
  };
  const rush=at(0),hold=at(null);
  const paired=settings.map(([name,options])=>({name,rush:at(0,options).ok,hold:at(null,options).ok}));
  return {afterFirst,rush,hold,paired};
});
const z=runH(d,layoutH(d,noSkill),{trace:true,measure:true,contacts:true});
const impact=inspectImpact(d,q,noSkill,z),peak=measure(z).crowd;
const simultaneous=z.outcomes.filter(e=>e.at>=peak.at&&e.at<=peak.end).map(e=>({
  ...e,contributors:[...new Set(z.contacts.filter(h=>h.id===e.id).map(h=>h.code))]
}));
const pressure=individualH().map(([name,opt])=>({name,...details(noSkill,opt)}));
const artifact={model:d.model,ref:d.rev,stage:'H8-4',status:'numerical_only',rendered:false,
  objective:'39 敌全清、12 名平民无伤，无干员倒下',question:'过早击破第二条血会挤掉消火球的回转窗口吗？',
  archived:details(old.plan),retainedWithCast:details(keep(old.plan)),request:q,plan:noSkill,
  variants,handoffs,paired,cross,impact,simultaneous,pressure:{passed:pressure.filter(x=>x.ok).length,total:pressure.length,failed:pressure.filter(x=>!x.ok).map(x=>x.name)}};
assert.equal(artifact.archived.actions-artifact.retainedWithCast.actions,2);
assert(artifact.retainedWithCast.ok&&artifact.retainedWithCast.fight<artifact.archived.fight);
assert.equal(variants[1].wounded,2);assert.equal(variants[1].lost,0);assert(variants[0].ok&&variants.find(v=>v.delay===4).ok);
assert.equal(variants[0].skill[1],variants[1].skill[1]);
assert(variants.every(v=>v.basic===0&&v.kills===39));
assert(impact.axes.chain===0&&impact.leading==='mechanism');
assert.equal(simultaneous.length,5);
assert(simultaneous.every(t=>t.contributors.length===1));
assert(cross[0].rush.ok&&cross[0].hold.ok);
assert(cross.every(v=>v.hold.ok&&v.hold.basics===0&&v.hold.rolls===0));
assert(cross[1].rush.wounded===2&&cross[1].rush.lost===0);
assert(cross[1].hold.skill[1]===cross[1].rush.skill[1]);
assert(cross[4].rush.lost>0&&cross[4].rush.down.includes('逻各斯'));
const out=file('results/H8-4-contrast.json'),body=JSON.stringify(artifact,null,2)+'\n';
if(process.argv.includes('--verify'))assert.equal(readFileSync(out,'utf8').replaceAll('\r\n','\n'),body);
else writeFileSync(out,body);
console.log('双换位反事实',variants.map(z=>[z.delay,z.wounded]),artifact.pressure);
