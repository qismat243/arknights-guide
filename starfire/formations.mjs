// Geometry-first H7-4 search. This module has no library, player, saved
// plan or replay dependency. All candidates below must pass the same model.
import {rulesFor} from '../styles/rules.js';
import {makeTeam,cellName} from '../patriot/engine.js';
import {isHunter} from './roster.mjs';

const directions={E:[1,0],S:[0,-1],W:[-1,0],N:[0,1]};
const ascending=(a,b)=>b.score-a.score;
const ready=delay=>({when:'ready',delay});
const anchors=(hits,delay=.5)=>({when:'hit',hits,delay});
const near=(x,delay=1)=>({when:'entry',x,delay});
const split=delay=>({when:'break',delay});
const awake=lead=>({when:'phase',lead});
export const keyOfPlan=plan=>JSON.stringify(plan);
export const teamKey=plan=>plan.map(p=>p.name).sort().join('/');
export const layoutKey=plan=>plan.map(p=>p.name+p.cell+p.facing).join('/');
export function battlefield(d,q){
  const H=d.grid.length,normal=d.code==='7-18';
  const road=d.routes[d.waves[0].find(e=>d.enemies[e.id].tag==='boss').route];
  const exits=[],tiles=[],allowed=new Set(q.onlyCells??[]);
  d.grid.forEach((row,j)=>[...row].forEach((type,x)=>{
    const y=H-1-j,cell=cellName(x,y,H);
    if(type==='E')exits.push({x,y});
    if((type==='m'||type==='h')&&(!allowed.size||allowed.has(cell)))tiles.push({x,y,cell,high:type==='h'});
  }));
  const mid=exits[Math.floor(exits.length/2)];
  // Identify places where a burst can line up before the march reaches a
  // turn. No individual operator owns a square.
  const front=normal?road.path.map((p,i)=>({x:p.col,y:p.row,wait:road.waits[i]??0})).find(v=>v.y===mid.y&&v.wait>0):road.path.map(({col:x,row:y},k)=>({x,y,wait:road.waits[k]??0}))
    .filter(v=>v.y===mid.y&&v.wait>0&&v.x>=mid.x+2).sort((a,b)=>a.x-b.x)[0];
  const {x,y}=front,back=mid.x+1;
  const home=[back,y-1,'E'],top=[x,y+1,'S'],bottom=[x,y-1,'N'],left=[back,y,'E'];
  const exchange=[x-1,y-1,'N'],safety=[back,y+1,'E'],outer=[back,y-2,'N'];
  const firstHigh=[x-1,y,'S'],farHigh=[x,y-2,'N'];
  const locations={
    start:[home,[back+1,y-1,'E'],[back,y-1,'N'],safety,outer],
    top:[top,[x+1,y+1,'S'],safety,[x,y+1,'E'],bottom],
    bottom:[bottom,[x,y-1,'E'],[x-1,y-1,'E'],[x+1,y-1,'N'],top],
    heavy:[exchange,[x-1,y+1,'S'],left,[x+1,y-1,'N'],[x+1,y+1,'S']],
    reach:[left,[x-1,y+1,'S'],exchange,[x-1,y-1,'E'],safety],
    aura:[[x-1,y+1,'E'],safety,left,outer],
    backup:[safety,[x-1,y+1,'E'],left,outer,[x-1,y-1,'E']],
    side:[outer,[x-1,y-1,'E'],[x-1,y-1,'N'],left,home],
    heal:[firstHigh,[x-1,y,'E'],farHigh,[back,y+2,'S'],[x-1,y+2,'S']],
    aid:[farHigh,[back,y+2,'S'],firstHigh,[x,y+2,'S'],[x+1,y-2,'N']],
    range:[[x,y+2,'S'],[x+1,y+2,'S'],firstHigh,farHigh,[back,y+2,'E']],
    early:[home,safety,[back+1,y+1,'E'],outer],
    flank:[[x-1,y-1,'E'],[x-1,y+1,'E'],safety,[x+1,y-1,'W'],[x+1,y+1,'W']]
  };
  if(normal){
    const lower=[back,y,'E'],edge=[x-1,y,'E'],second=[x-2,y,'E'],rear=[back+1,y,'E'];
    const top=[back,y+3,'E'],approach=[back,y+1,'N'];
    Object.assign(locations,{
      start:[lower,[back,y,'N'],approach,[back+1,y,'W'],edge],
      top:[edge,second,[x-1,y,'W'],[x,y,'N'],[x-2,y,'N']],
      bottom:[top,approach,[x-2,y,'N'],[back+2,y+3,'E'],rear],
      side:[approach,top,rear,second],heavy:[second,[x-2,y+1,'E'],[back+2,y,'E'],[x-2,y+3,'E']],
      reach:[[back+2,y,'E'],second,[back,y+2,'N'],top],backup:[rear,approach,top,[back+1,y+3,'E']],
      aura:[[back,y+2,'N'],top,rear],flank:[rear,top,[back+2,y+3,'E']],early:[lower,approach,rear],
      heal:[[x-1,y+1,'S'],[x-3,y+1,'E'],[back+1,y+2,'W']],
      aid:[[back+1,y+1,'W'],[back+1,y+2,'W'],[x-3,y+1,'E']],
      range:[[x+1,y,'W'],[x-3,y+1,'E'],[x-1,y+1,'S']]
    });
  }
  const offsets={};
  for(const [role,list]of Object.entries(locations)){
    const center=list[0];
    offsets[role]=tiles.flatMap(t=>Object.entries(directions).map(([facing,[dx,dy]])=>{
      const i=list.findIndex(a=>t.x===a[0]&&t.y===a[1]&&facing===a[2]);
      const close=Math.abs(t.x-center[0])+Math.abs(t.y-center[1]),toward=(x-t.x)*dx+(y-t.y)*dy;
      return {...t,facing,score:i>=0?1000-40*i:500-24*close+toward*3+(dx===1?1:0)};
    })).sort(ascending);
  }
  return {x,y,tiles,offsets,normal};
}

function profiles(d,q,field){
  const units=[];
  for(const name of q.allow){
    const raw=d.pool[name],high=raw.position==='RANGED',at=field.tiles.find(a=>a.high===high);
    if(!at)continue;
    const [u]=makeTeam(d,[{name,cell:at.cell,facing:'E'}],{...q,maxOperators:1,minOperators:1,required:[],finishBy:600,maxCost:999});
    const p=u.skill.params,steady=u.skill.duration<0&&u.skill.type==='AUTO',attack=u.baseAtk*(1+(steady?p.atk??0:0));
    const burst=u.baseAtk*(1+(p.atk??0))*(p['attack@atk_scale']??1),kit=u.kit;
    const span=d.ranges[raw.range].length,dps=attack/u.interval,medic=u.job==='MEDIC',manual=!!(u.skill.type==='MANUAL');
    const hp=u.baseHp,block=u.baseBlock,fast=kit==='charge',regen=kit==='guardian'||kit==='shield';
    // S3 protects a lane by increasing HP and damage during the boss pass.
    const hammer=u.role==='crusher',hook=u.role==='hookmaster',doll=u.role==='dollkeeper',guard=u.role==='centurion';
    const starter=(hook?110:0)+(fast?30:0)+(kit==='stance'?60:0)+block*6+dps/50-u.cost*2+(regen?12:0);
    const affinity=isHunter(name)?1:0;
    const multi=kit==='liberator'||kit==='sweep';
    units.push({...u,high,manual,affinity,medic,fast,scores:{
      early:fast?150-u.cost:starter-20,start:starter,top:attack/18+block*10+hp/200-u.cost+(hammer?65:0),
      bottom:(q.strict?guard?55:0:doll?86:0)+affinity*44+block*7+dps/45+hp/300+(kit==='extend'?20:0)+(kit==='shield'?18:0),
      heavy:(kit==='liberator'?180:0)+(multi?40:0)+burst/50+span+(kit==='arts'?24:0),
      reach:(kit==='sweep'?120:0)+(kit==='wolf'?88:0)+(kit==='thorns'?52:0)+span+burst/60,
      side:(kit==='guardian'?100:0)+(guard?45:0)+(regen?20:0)+block*5+hp/400,
      aura:affinity*100+(doll?50:0)+hp/1000,backup:(u.role==='fearless'&&affinity?110:0)+affinity*22+dps/55+hp/300,
      flank:(guard?50:0)+dps/33+block*7+(regen?20:0),
      heal:(u.role==='ringhealer'?40:0)+(u.name==='白面鸮'?20:0)+attack/30,
      aid:(u.name==='闪灵'?50:0)+attack/25,range:(kit==='ignite'?70:0)+(u.name==='安哲拉'?35:0)+dps/30
    }});
  }
  return units;
}

function orders(u,role,field,q,formation,variant){
  const manual=u.manual&&!q.strict&&!q.styles?.includes('no_manual');
  const arch=formation.some(v=>v.role==='crusher'),point=field.normal?{when:'approach',row:field.y,delay:1}:near(field.x+.5,1);
  const atGate=arch?anchors(1,1):near(field.x+.4,.75);
  const n=[3,2,1,4,5][variant%5];
  let casts=[],retreat;
  if(manual){
    if(u.kit==='stance')casts=[ready(.6)];
    else if(u.kit==='thorns')casts=[ready(.5),ready(.6)];
    else if(u.role==='dollkeeper'&&!field.normal)casts=[arch?anchors(n):near(field.x+.3),ready(.7)];
    else if(u.kit==='liberator')casts=[point,field.normal?awake(4):ready(.6)];
    else if(u.kit==='sweep')casts=[field.normal?point:atGate];
    else if(u.kit==='arts')casts=[point,awake(2)];
    else if(u.kit==='medic')casts=[split(role==='heal' ? .7 : 2)];
    else if(u.role==='centurion'&&role==='bottom'&&variant%3===2)casts=[point,ready(1)];
    else if(u.skill.params.atk&&role==='reach'&&variant%3!==0)casts=[atGate];
  }
  if(u.high&&!q.noRetreat&&!q.strict){
    if(role==='heal')retreat={when:'rise'};
    else if(role==='aid')retreat=awake(3);
    else retreat=split(0);
  }
  return {...casts.length?{casts}:{},...retreat?{retreat}:{}};
}

// Role schedules allocate lanes, healing, burst and reserve coverage, not
// names. Every slot is drawn from the constrained, trained roster. Roles
// can be replaced, permuted, omitted or filled by user-locked members.
function schedules(size,ground){
  const head=['start','top','bottom'];
  if(size<3)return size===1?[['start'],['top'],['heavy']]:[['start','top'],['top','start'],['bottom','top']];
  const rest=size-3;
  const fills=[
    ['backup','side','flank','reach','heavy','early'],
    ['flank','backup','side','aura','reach','heavy'],
    ['aura','backup','side','flank','reach','heavy'],
    ['flank','backup','aura','side','reach','heavy'],
    ['heavy','backup','side','reach','flank','early'],
    ['heavy','side','backup','flank','reach','early'],
    ['reach','flank','side','backup','heavy','early']
  ];
  if(!ground)fills.push(
    ['heal','heavy','reach','aid','backup','side'],
    ['heavy','reach','aid','backup','side','flank'],
    ['heavy','aid','backup','side','reach','flank'],
    ['heal','heavy','backup','side','reach','flank'],
    ['heal','heavy','aid','backup','side','range'],
    ['heal','reach','backup','side','flank','range'],
    ['aid','flank','heavy','backup','side','reach'],
    ['heal','heavy','range','backup','side','reach'],
    ['range','heal','heavy','reach','side','flank']
  );
  const patterns=fills.map(order=>[...head,...order.slice(0,rest)]);
  if(size>3)patterns.push(['early','top','bottom','start',...fills[0].slice(0,rest-1)]);
  if(size>2)patterns.push(['start','top','flank',...fills[2].slice(0,rest)],['bottom','top','start',...fills[1].slice(0,rest)]);
  return [...new Map(patterns.map(p=>[p.join(':'),p])).values()];
}
function compatible(unit,role){
  if(role==='heal'||role==='aid')return unit.medic;
  if(role==='range')return unit.high&&!unit.medic;
  return !unit.high&&(role==='heavy'||role==='reach'||unit.kit!=='liberator');
}
const selectType=(u,used)=>{
  if(u.medic)return used.includes('heal')?'aid':'heal';
  if(u.high)return 'range';
  if(u.kit==='liberator')return 'heavy';
  if(u.role==='lord')return 'reach';
  if(u.fast)return 'early';
  if(u.kit==='guardian'||u.kit==='shield')return 'side';
  return 'flank';
};
function addMissing(slots,must){
  const missing=must.filter(u=>!slots.find(b=>b.u===u));
  for(const u of missing){
    const find=slots.map(({u:v,role},i)=>({i,v,score:compatible(u,role)?u.scores[role]-v.scores[role]:-1000+i}))
      .filter(x=>!must.includes(x.v)).sort(ascending)[0];
    if(!find)return false;
    const a=slots[find.i];
    if(!compatible(u,a.role))a.role=selectType(u,slots.map(o=>o.role));
    a.u=u;
  }
  return true;
}
const actionCount=plan=>plan.reduce((sum,a)=>sum+1+(a.casts?.length??0)+Number(!!a.retreat),0);
export function generatePlans(d,q,budget){
  const r=rulesFor(q),field=battlefield(d,q),people=profiles(d,q,field);
  const must=r.required.map(n=>people.find(x=>x.name===n));
  if(must.includes(undefined))return [];
  const low=Math.max(r.required.length,q.minOperators??1,r.minCells),hi=Math.min(q.maxOperators,people.length,field.tiles.length,r.maxActions);
  const sizes=[...new Set([3,hi,hi-1,4,5,6,7,8,2,1].filter(n=>n>=low&&n<=hi))];
  const all=sizes.map(k=>schedules(k,!!q.groundOnly));
  if(!all.length)return [];
  const pools={};
  for(const role in field.offsets)pools[role]=people.filter(u=>compatible(u,role)).sort((a,b)=>b.scores[role]-a.scores[role]);
  const list=[],seen=new Set(),byRoster=new Map();
  let seed=74934;
  const rnd=cap=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*cap)};
  function push(plan){
    if(actionCount(plan)>r.maxActions){
      plan=plan.map(p=>({...p,casts:p.casts?.slice(0,1)}));
      if(actionCount(plan)>r.maxActions)plan=plan.map(({name,cell,facing})=>({name,cell,facing}));
    }
    const key=keyOfPlan(plan);
    if(seen.has(key)||list.length>=budget)return;
    seen.add(key);list.push(plan);
  }
  const scheduleCount=Math.max(...all.map(x=>x.length));
  for(let round=0;round<Math.max(14,Math.ceil(6*budget/(all.length*scheduleCount)));round++){
    for(let j=0;j<scheduleCount;j++)for(const patterns of all){
      if(list.length>=budget)return list;
      if(!patterns[j]&&round<1)continue;
      const order=patterns[j%patterns.length],names=[],slots=[];
      // Exploit role fit first, then vary a lane, deployment priority,
      // support skill window, and eventually the entire formation.
      const replace=round===0?-1:round===1?2:round<7?2+rnd(Math.max(1,order.length-2)):rnd(order.length);
      for(const [index,role] of order.entries()){
        const ok=a=>!names.includes(a.name);
        let pool=pools[role].filter(ok);
        if(!pool.length)pool=people.filter(ok).sort((a,b)=>b.scores[role]-a.scores[role]);
        let pick=index===replace?round===1?1:1+rnd(round>8?pool.length:3):0;
        if(round>=10&&rnd(6)===0)pick=rnd(4);
        const u=pool[pick%pool.length];if(!u)break;
        names.push(u.name);slots.push({u,role:compatible(u,role)?role:selectType(u,slots.map(x=>x.role))});
      }
      if(slots.length!==order.length||!addMissing(slots,must))continue;
      if(slots.reduce((a,v)=>a+d.pool[v.u.name].stars,0)>r.maxStars)continue;
      const formation=slots.map(s=>s.u),plan=[];
      const roster=formation.map(v=>v.name).sort().join('/');
      const repeats=byRoster.get(roster)??0;
      byRoster.set(roster,repeats+1);
      const adjust=round>=4||round>=2&&repeats>=3?rnd(slots.length):-1,variant=round>1?rnd(5):0;
      for(const [index,{u,role}]of slots.entries()){
        const viable=field.offsets[role].filter(t=>u.high===t.high&&!plan.some(a=>a.cell===t.cell));
        if(!viable.length)break;
        const i=adjust===index?1+rnd(round>=10?16:3):0;
        const {cell,facing}=viable[i%viable.length];
        plan.push({name:u.name,cell,facing,...orders(u,role,field,q,formation,variant)});
      }
      if(plan.length!==slots.length)continue;
      if(round>=5&&rnd(5)===0){
        const j=rnd(plan.length);plan.unshift(...plan.splice(j,1));
      }
      if(round>2&&rnd(6)===0&&plan.length>=3)plan[2].earliest=30+rnd(20);
      push(plan);
    }
  }
  return list;
}
