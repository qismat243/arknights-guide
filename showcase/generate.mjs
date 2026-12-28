// H8-4 batch generator. A candidate is a sequence of timed deployment stints.
// The entire stream can be regenerated from (scene, seed, budget, request).
import {windowsH,assembleH,geometryH} from '../erebus/search.mjs';
import {layoutH} from '../erebus/core.js';
import {createHash} from 'node:crypto';

export const batchVersion='showcase/3';
export const digest=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
export function groupOf(plan){
  // Collapse minor timing changes as well as shifts inside the same lane.
  const seen=new Set();
  return plan.map(p=>{
    const side=p.cell[0]<'H'?'L':p.cell[0]<'J'?'C':'R';
    const lane=p.cell[1]<=3?'上':p.cell[1]<=5?'中':'下';
    const k=p.name+(seen.has(p.name)?'返':'')+side+lane+(p.skillId??'');
    seen.add(p.name);return k;
  }).join('|');
}
export function geometryOf(plan){return plan.map(p=>p.name+p.cell+p.facing+(p.skillId??'')).join('/');}
export const indexOf=p=>digest(p).slice(0,18);
const at=(v,after='start')=>({after,at:v});
function rng(seed){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
export function* generate(d,q,budget,seed){
  const draw=rng(seed),choose=a=>a[Math.floor(draw()*a.length)],int=(l,h)=>l+Math.floor(draw()*(1+h-l));
  const w=windowsH(d),families=['two','one','three','four','two','rush','three','six','two','fast','one','four','fixed','three','cross','two'];
  const req=new Set(q.required??[]),wanted=['T','L','E','H'];
  const size={two:5,one:5,three:5,four:4,six:6,fixed:5,fast:6,rush:5,cross:5};
  const times={two:2,one:1,three:3,four:2,six:0,fixed:0,fast:3,rush:3,cross:2};
  const specs={two:'U',one:'U',three:'U',four:'',six:'UG',fixed:'U',fast:'UX',rush:'X',cross:'U'};
  const viable=f=>{
    const names=new Set([...wanted,...specs[f]].map(k=>d.pool[k].name));
    if(q.onlyClasses?.length&&[...wanted,...specs[f]].some(k=>!q.onlyClasses.includes(d.pool[k].job)))return false;
    if([...req].some(k=>!names.has(k))||[...names].some(k=>q.allow?.length&&!q.allow.includes(k)||q.exclude?.includes(k)))return false;
    return size[f]>=(q.minOperators??1)&&size[f]<=(q.maxOperators??6)&&
      times[f]>=Math.max(q.minRedeploys??0,q.requireMove?1:0)&&times[f]<=(q.noRetreat?0:q.maxRedeploys??35);
  };
  const options=families.filter(viable);
  if(!options.length)return;
  const exact=new Set();let id=0;
  function* valid(family,p){
    const key=indexOf(p);if(exact.has(key))return;
    try{layoutH(d,p,q);}catch(e){if(e instanceof TypeError||e instanceof ReferenceError)throw e;return;}
    exact.add(key);yield {id:id++,key,family,p};
  }
  // With a last-minute defender, making the boss die earlier may be
  // counterproductive. Include no-cast controls as full candidates.
  function clockPlan({move='I2',lower='J6',end=1,entry=210,second=172,guard=null,exit=125}={}){
    const p=assembleH(d,'two',{lower,up:move,cast:second,exitH:exit},w);
    const [t,l,e,h,u,b,v]=p;
    u.earliest=w.t+d.pool.U.stats[0].cost;
    e.earliest=u.earliest+d.pool.E.stats[0].cost;
    h.earliest=e.earliest+d.pool.H.stats[0].cost;h.casts[0].at=w.h1+2;
    v.earliest=Math.max(w.h2,exit+d.pool.H.stats[0].respawnTime+1);
    v.casts=guard==null?[]:[at(guard,'open')];
    l.earliest=entry;l.casts=[at(1,'first'),at(2,'second')];
    b.casts[1]=at(end,'return');
    return [t,u,e,h,b,v,l].sort((a,b)=>a.earliest-b.earliest);
  }
  if(options.includes('two')){
    yield* valid('clock',clockPlan());if(id>=budget)return;
  }
  // A few central points, then an interleaved random design. No guide files.
  for(const f of ['two','three','one','four','six','fixed']){
    if(!options.includes(f))continue;
    const params=({one:{exitH:w.hOff-5,delayH:-6,open:12,shift:0,rain:5},
      four:{late:'H5',up:'I2',cast:w.boss+12,open:9},six:{lower:'J6',open:10,rain:5},fixed:{tank:'J6',open:10,rain:5}})[f];
    yield* valid(f,assembleH(d,f,params,w));
    if(id>=budget)return;
  }
  const grid=geometryH(d);
  for(let j=0;j<Math.max(5000,budget*15)&&id<budget;j++){
    if(j%6===1&&options.includes('two')){
      yield* valid('clock',clockPlan({move:choose(['H2','I2','J2']),lower:choose(['J6','H6','I6']),end:int(0,14),
        entry:int(204,218),second:int(159,180),guard:choose([null,null,null,0,5,10,18,23]),exit:int(119,166)}));continue;
    }
    if(j%16===0&&options.includes('two')){
      const next=grid.next();
      if(!next.done){yield* valid('two',next.value);continue;}
    }
    const f=options[j%options.length],quiet=draw()<.25;
    const late=f==='four'?choose(['H5','H5','H4','J4']):choose(['J5','J5','J5','J4','J4','H5','I4','H3','J6']);
    const v={
      tank:choose(['H4','H4','H4','H4','H5','H3','I4','J6']),
      lower:choose(['H6','H6','H6','J6','I6','F6','J5']),
      late,up:choose(f==='four'?['H2','I2']:['J2','J2','I2','H2']),
      tower:draw()<.95?'I5':choose(['L5','G6','K6']),
      medic:draw()<.96?'K3':choose(['K2','L4','L3']),
      early:choose(['G6','G6','G6','I5','G2','K6','L5']),
      first:draw()<.87?'J4':choose(['H4','I4','J5','H5']),
      open:int(0,15),cast:f==='four'?w.boss+int(0,14):w.last-int(-3,23),bear:int(0,7),
      exitT:w.tOff+int(-8,9),exitH:w.hOff+int(-10,14),exitL:w.l1+int(17,40),
      logic:choose([0,1,2,2,2,3,4,5,6]),rain:int(0,10)
    };
    if(quiet)Object.assign(v,{lower:'H6',tank:'H4',first:'J4',late:f==='four'?'H5':'J5',tower:'I5',medic:'K3',
      early:'G6',up:f==='four'?'I2':choose(['H2','I2','J2']),logic:choose([1,2,3])});
    v.shift=f==='one'||f==='fixed'||f==='six'?int(-5,11):v.exitT+d.pool.T.stats[0].respawnTime+int(1,13)-w.t2;
    v.delayH=v.exitH+d.pool.H.stats[0].respawnTime+int(1,15)-w.h2;
    v.delayL=int(-2,13);
    if(f==='six'&&!quiet)v.lower=choose(['J6','I6','F6','H6']);
    if(f==='fixed')v.tank=choose(['J6','H4','H6','H5','I6']);
    let p=assembleH(d,['fast','rush','cross'].includes(f)?'two':f,v,w);
    const unit=(k,n=0)=>p.filter(a=>a.name===d.pool[k].name).at(n);
    const t=unit('T'),l=unit('L'),h=unit('H'),t2=unit('T',1),h2=unit('H',1);
    if(f==='cross'){
      // Same roles with a different aggro order. The defender and the
      // frontliner trade early and late placement priority.
      const u=unit('U');u.earliest=w.h-2;h.earliest=w.u;
      h.casts[0].at=w.u+int(8,15);h.retire.at=Math.max(h.retire.at,h.casts[0].at+int(20,35));
      h2.earliest=Math.max(h2.earliest,h.retire.at+72);
    }else if(h2)h.casts[0].at=w.h1+int(-4,12);
    l.casts[0].at=w.l1+int(-7,12);
    t.casts[0].at=w.t1+int(-2,6);
    if(h2&&draw()<.33)h2.facing=choose(['W','E','S']);
    if(f==='three'&&draw()<.25)l.facing=choose(['N','S']);
    if(t2&&draw()<.15)t2.facing=choose(['W','N','S']);
    if(t2&&draw()<.18)t2.casts[0].stop=int(16,32);
    if(t2&&draw()<.15)t2.casts[t2.casts.length-1]=at(int(0,14),'return');
    if(f==='four'&&draw()<.4)h2.casts[0]=at(int(10,16),'return');
    if(f==='fast'||f==='rush'){
      if(f==='rush')p=p.filter(a=>a.name!==d.pool.U.name);
      // Fast-redeploy support before the boss arrives and again during
      // the second HP bar. It must retire voluntarily, never die.
      const a=int(83,105),b=int(4,10);
      const x1={name:d.pool.X.name,cell:choose(['G5','F5','H5','J6','H4','F6','G3']),facing:'W',earliest:a,casts:[],retire:at(a+b)};
      const x2={name:x1.name,cell:choose(['H3','I4','H5','J4','F4','H4','G5']),facing:choose(['S','W','N']),casts:[],earliest:210,
        deployAfter:at(int(0,15),'open'),retire:at(int(16,21),'open')};
      p.push(x1,x2);
    }
    if(q.training?.[d.pool.E.name]?.skill===3){
      const e=unit('E');e.skillId=d.pool.E.extra.skillId;e.casts=[at(int(150,209)),at(int(0,9),'return')];
    }
    p.sort((a,b)=>a.earliest-b.earliest);
    yield* valid(f,p);
  }
}
