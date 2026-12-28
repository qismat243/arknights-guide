import {layoutH,runH} from './core.js';
import {validateH,restoreH} from './adapter.mjs';

// Derive the windows from the pinned map. Lanes and formation families
// below are H8-4 tactics; these are not a universal tower-defense search.
export function windowsH(d){
  const sp=d.waves[0].spawns,cost=k=>d.pool[k].stats[0].cost;
  const ready=k=>d.pool[k].skills.at(-1).cost-d.pool[k].skills.at(-1).initial;
  const save=names=>([...names].reduce((v,k)=>v+cost(k),0)-d.options.initialCost)*d.options.costIncreaseTime;
  const troops=k=>sp.filter(e=>e.kind===k),boss=Math.floor(troops('boss')[0].time);
  const last=Math.floor(sp.at(-1).time),caster=Math.floor(troops('caster')[0].time);
  const t=save('T'),l=save('TL'),e=save('TLE'),h=save('TLEH'),u=save('TLEHU');
  const t1=t+ready('T')+2,l1=Math.round(troops('hound')[0].time)+5,h1=Math.max(h+ready('H')+3,caster-4);
  const tOff=t1+d.pool.T.skills.at(-1).duration+1,hOff=h1+d.pool.H.skills.at(-1).duration+4;
  const t2=Math.max(boss-8,tOff+d.pool.T.stats[0].respawnTime+5);
  const h2=hOff+d.pool.H.stats[0].respawnTime+3;
  return {t,l,e,h,u,t1,l1,h1,tOff,hOff,t2,h2,boss,last,caster};
}
const at=(t,after='start',stop)=>({after,at:t,...(stop?{stop}:{})});
const defense=gap=>[at(gap,'first'),at(gap,'second')];
const mk=(d,k,cell,earliest,casts=[],off,facing='W')=>({name:d.pool[k].name,cell,facing,earliest,casts,...(off?{retire:at(off)}:{})});

// Alternative families share the early anti-air and healing schedule.
// A re-entry must have a previous retirement, valid cooldown, DP and tile.
export function assembleH(d,family,v={},w=windowsH(d)){
  const {t,l,e,h,u,t1,l1,h1,tOff,hOff,t2,h2,boss,last,caster}=w;
  const {lower='H6',late='J5',tank='H4',up='J2',first='J4',tower='I5',medic='K3',early='G6',
    open=6,cast=last-3,exitT=tOff,exitH=hOff,exitL=l1+29,shift=0,rain=6,logic=2,delayL=0,delayH=0}=v;
  const T=(cell,time,casts,off)=>mk(d,'T',cell,time,casts,off);
  const L=(cell,time,casts,off)=>mk(d,'L',cell,time,casts,off);
  const E=mk(d,'E',medic,e),U=mk(d,'U',tank,u),earlyH=mk(d,'H',lower,h,[at(h1)],exitH);
  const stayL=L(tower,l,[at(l1),...defense(logic)]);
  const topH=mk(d,'H',up,h2+delayH,defense(rain),null,'S');
  const again=T(late,t2+shift,[at(cast),at(open,'open')]);
  const lead=T(first,t,[at(t1)],exitT);
  if(family==='one')return [T(first,t,[at(t1),at(boss+20+shift),at(open,'open')]),stayL,E,earlyH,U,topH];
  if(family==='two')return [lead,stayL,E,earlyH,U,again,topH];
  if(family==='three')return [lead,L(early,l,[at(l1)],exitL),E,earlyH,U,again,
    L(tower,exitL+d.pool.L.stats[0].respawnTime+3+delayL,defense(logic)),topH];
  if(family==='four')return [lead,stayL,E,earlyH,again,{...topH,casts:[at(v.bear??3,'open')]}];
  if(family==='six'||family==='fixed'){
    const plus=family==='six';
    const start=T(first,t,[at(t1),at(caster+12,'start',plus?null:22),at(last+(plus?8:-5)+shift),at(open,'open')]);
    const lineup=[start,stayL,E,mk(d,'H',up,h,defense(rain),null,plus?'W':'S'),U];
    if(plus)lineup.push(mk(d,'G',lower,u+d.pool.G.stats[0].cost));
    return lineup;
  }
  throw Error('未知编排 '+family);
}
export function* geometryH(d){
  const w=windowsH(d);
  for(const lower of ['H6','J6','I6','F6','H5','J5'])
    for(const late of ['J4','J5','H5','I4','J3','F4','G5','H3','G3'])
      for(const tank of ['H4','H3','H5','J6','I4'])
        for(const delta of [-22,-17,-13,-9,-6,-3])for(const open of [6,11])
          yield assembleH(d,'two',{lower,late,tank,open,cast:w.last+delta},w);
}
function* families(d,q){
  const w=windowsH(d),lo=q.minOperators??1,hi=q.maxOperators??6;
  const min=Math.max(q.minRedeploys??0,q.requireMove?1:0),max=q.noRetreat?0:q.maxRedeploys??35;
  const accept=(n,m)=>n>=lo&&n<=hi&&m>=min&&m<=max;
  // Spend the first few trials on different formation types. Deeper runs
  // vary the casting windows, both old and new positions and departure times.
  const layout=(f,v)=>({family:f,plan:assembleH(d,f,v,w)});
  if(accept(5,2)&&(q.noBasicBy?.includes(d.pool.L.name)||q.styles?.includes('no_rng'))){
    for(const upper of ['I2','J2','H2']){
      const [t,l,e,h,u,b,v]=assembleH(d,'two',{lower:'J6',up:upper,cast:w.last-6},w);
      u.earliest=w.t+d.pool.U.stats[0].cost;e.earliest=u.earliest+d.pool.E.stats[0].cost;
      h.earliest=e.earliest+d.pool.H.stats[0].cost;h.casts[0].at=w.h1+2;v.casts=[];
      b.casts[1]=at(1,'return');l.earliest=w.last+32;l.casts=defense(1);l.casts[1].at=2;
      yield {family:'clock',plan:[t,u,e,h,b,v,l]};
    }
  }
  const gaps=[-3,-9,-17,-6,-13,-22],slots=['J5','I4','H5','J4','H3','I6','J6','F4','G5'];
  for(let j=0;j<6*6*5*slots.length*3;j++){
    const lower=['H6','J6','I6','F6','H5','J5'][Math.floor(j/6)%6];
    const tank=['H4','H5','H3','I4','J6'][Math.floor(j/36)%5],late=slots[Math.floor(j/180)%slots.length];
    const index=Math.floor(j/(180*slots.length));
    const base={lower,tank,late,cast:w.last+gaps[j%6],open:[6,11,8][index]};
    if(accept(5,2))yield layout('two',base);
    if(accept(5,1))yield layout('one',{...base,open:[12,6,9][index],rain:5,exitH:w.hOff-5,delayH:-6,shift:[0,3,-3,7,4,2][j%6]});
    if(accept(6,0))yield layout('six',{...base,lower:j<6?'J6':lower,open:10,rain:5,shift:j%6});
    if(accept(5,0))yield layout('fixed',{...base,tank:j<6?'J6':tank,open:10,rain:5,shift:j%6});
    if(accept(5,3))yield layout('three',{...base,early:['G6','K6','G2'][index]});
    if(accept(4,2)&&(hi===4||q.prefer==='few'||min===2&&j%6===5||q.exclude?.includes(d.pool.U.name)))
      yield layout('four',{...base,late:['H5','H4','J4','I4','F4','J5'][Math.floor(j/36)%6],
        cast:w.boss+[12,10,6,8,4,2][j%6],open:j%2?3:9,up:Math.floor(j/6)%2?'H2':'I2'});
    if(accept(5,2)&&j%2===0)yield layout('two',{...base,exitH:w.hOff+(j%4?2:-4),delayH:2,
      exitT:w.tOff+((j%5)-1),shift:2,logic:1+j%3,rain:4+j%4});
  }
}
const sizes=p=>{const used=new Map();let moved=0;
  for(const {cell,name} of p){if(used.has(name)&&used.get(name)!==cell)moved++;used.set(name,cell);}
  return {people:used.size,moved,redeploy:p.length-used.size};
};
const lex=(a,b)=>{for(let i=0;i<a.length;i++){const dif=a[i]-b[i];if(dif)return dif;}return 0;};
function priority(plan,goal,low,finish){
  const {people,moved,redeploy}=sizes(plan);
  const common=[-low,people,finish];
  if(goal==='safe')return common;
  if(goal==='early')return [finish,...common];
  if(goal==='few'||goal==='low')return [people,...common];
  // Prefer two distinct relocations. More commands alone have no reward.
  return [people,-Math.min(2,moved),-low,redeploy,finish];
}
export function reuseH(d,q,stored,n,gate){
  const sorted=[...stored].sort((a,b)=>lex(...[a,b].map(g=>priority(g.plan,q.prefer,g.summary.minHp,g.summary.finish))));
  const results=[],seen=new Set();
  let checked=0;
  for(const g of sorted){
    const key=JSON.stringify(g.plan);
    if(seen.has(key))continue;
    try{
      const result=restoreH(d,g,q);
      if(!result)continue;
      if(gate){
        const evidence=runH(d,layoutH(d,g.plan,q),{audit:q});
        if(!gate(evidence,g.plan))continue;
        result.main.showHeadline=evidence.showHeadline;
      }
      checked++;seen.add(key);results.push({g,result});
    }catch{continue;}
    if(results.length===n)break;
  }
  return {results,search:{cacheHit:true,screened:0,checked,libraryAttempts:stored.length,stressRuns:0,
    reusedTests:results.reduce((s,{result:r})=>s+r.checkCount+r.grid.total+(r.sensitivity?.total??0),0)}};
}
export function searchH(d,q,{budget=30,finalists=3,solutions=1,fast=true,gate}={}){
  const seen=new Set(),ranked=[],results=[],perFamily={};
  const search={budget,screened:0,screenPass:0,checked:0,stressRuns:0,cacheHit:false,libraryAttempts:0,perFamily};
  let attempted=0;
  for(const {family,plan} of families(d,q)){
    if(search.screened>=budget||++attempted>Math.max(1500,budget*20))break;
    const key=JSON.stringify(plan);if(seen.has(key))continue;seen.add(key);
    let team;try{team=layoutH(d,plan,q);}catch{continue;}
    search.screened++;perFamily[family]=(perFamily[family]??0)+1;
    const coarse=runH(d,team,{hz:family==='four'?15:10,stopLoss:true});if(!coarse.eligible&&family!=='four')continue;
    const hard=runH(d,team,{hz:10,raw:true,includeBonus:true,firstFire:80/30,speed:1.08,triggerLag:1,stopLoss:true});
    if(!hard.eligible&&fast&&family!=='four')continue;
    const nominal=runH(d,team,{stopLoss:true,...(gate?{audit:q}:{})});if(!nominal.eligible||gate&&!gate(nominal,plan))continue;
    search.screenPass++;
    const finish=team.at(-1).at,low=family==='four'?nominal.low:Math.min(coarse.low,hard.low,nominal.low);
    ranked.push({family,plan,headline:nominal.showHeadline,score:[Number(!hard.eligible),...priority(plan,q.prefer,low,finish)]});
  }
  // One slot for each strategy family before nearby timing variants.
  const groups=new Set();
  for(const entry of ranked.sort((a,b)=>lex(a.score,b.score))){
    entry.duplicate=groups.has(entry.family);groups.add(entry.family);
  }
  for(const {plan,family,headline} of ranked.sort((a,b)=>a.duplicate-b.duplicate||lex(a.score,b.score)).slice(0,finalists)){
    const result=validateH(d,q,plan,{n:fast?16:96});
    search.checked++;search.stressRuns+=result.checks.length+result.grid.total+result.sensitivity.total;
    if(headline)result.main.showHeadline=headline;
    if(result.eligible)results.push({result,family});
    if(fast&&results.filter(o=>o.result.allPassed).length>=solutions)break;
  }
  const score=({result:r})=>[Number(!r.allPassed),...priority(r.plan,q.prefer,r.minimum,r.main.steps.at(-1).at)];
  results.sort((a,b)=>lex(score(a),score(b)));
  search.qualifying=results.length;search.robust=results.filter(o=>o.result.allPassed).length;
  return {results:results.slice(0,solutions),search};
}
