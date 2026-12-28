import {reader,version,revStats} from '../catalog/db.mjs';
import {ensure} from '../catalog/source.mjs';
import {rangeCells,tileFits,label} from '../src/stage.js';

const bb=s=>Object.fromEntries((s??[]).map(a=>[a.key,a.value]));
const first=(t,p)=>t?.candidates?.filter(a=>a.requiredPotentialRank<p).at(-1);
const spec=[
  ['A','char_103_angel',3,'003'],['B','char_129_bluep',2,'002'],['S','char_456_ash',1,'002'],['P','char_204_platnm',2,'002'],
  ['J','char_235_jesica',1,'002'],['R','char_190_clour',2,'002'],
  ['W','char_344_beewax',1,null],['M','char_388_mint',1,null],['C','char_426_billro',1,null]
];
const mm=new Map();
export const LANE_MODEL='lanes/1.0';
export function laneOps(db,ref,pot=1){
  const rev=version(db,ref),fp=revStats(db,rev).digest+'@'+pot;
  if(mm.has(fp))return mm.get(fp);
  const rd=reader(db,rev),characters=rd.table('character_table'),skills=rd.table('skill_table'),
    mods=rd.table('battle_equip_table'),eq=rd.table('uniequip_table').equipDict;
  const pool=spec.map(([code,id,number,prefix])=>{
    const o=characters[id],ph=o.phases[2],panel=ph.attributesKeyFrames.at(-1).data,trust=o.favorKeyFrames.at(-1).data;
    const mod=prefix?'uniequip_'+prefix+'_'+id.split('_').at(-1):null;
    const equip=mod?mods[mod].phases.at(-1):null;
    const bonus=bb(equip?.attributeBlackboard),stats={};
    const talents=o.talents.map(t=>bb(first(t,pot)?.blackboard));
    const parts=equip?.parts.map(t=>bb(first(t.addOrOverrideTalentDataBundle,pot)?.blackboard??first(t.overrideTraitDataBundle,pot)?.blackboard))??[];
    const skillId=o.skills[number-1].skillId,skill=skills[skillId].levels.at(-1),a=bb(skill.blackboard);
    for(const upgrade of o.potentialRanks.slice(0,pot-1))for(const boost of upgrade.buff?.attributes?.attributeModifiers??[]){
      const k=boost.attributeType.toLowerCase();
      stats[k]=(stats[k]??0)+boost.value;
    }
    const trait=parts.find(x=>x.attack_speed===8)?.attack_speed??0;
    const speed=panel.attackSpeed+(bonus.attack_speed??0)+trait+(code==='J'?parts.at(-1).attack_speed:code==='A'?talents[0].attack_speed:0);
    const attack=panel.atk+trust.atk+(bonus.atk??0)+(stats.atk??0);
    const ward=o.subProfessionId==='phalanx';
    const cost=panel.cost+(stats.cost??0)+(code==='S'?parts.at(-1).runtime_cost:0);
    const input=skill.spData.initSp+(code==='S'?parts.at(-1).sp:0),rate=code==='R'?1+parts.at(-1).sp_recovery_per_sec:1;
    const wait=skill.spData.spCost;
    const manual=skill.skillType==='MANUAL',active=['A','B','R','W','M','C'].includes(code);
    const u={id,code,name:o.name,position:o.position,job:o.profession,stars:+o.rarity.slice(-1),number,skillId,skillName:skill.name,
      level:ph.maxLevel,potential:pot,gear:mod?eq[mod].typeName2+'3':'none',module:mod,
      rangeId:ph.rangeId,skillRange:skill.rangeId??ph.rangeId,base:panel.baseAttackTime,ward,cost,speed,attack,manual,
      delay:(wait-input)/rate,duration:active?skill.duration:Infinity,cycle:active?skill.duration+wait/rate:Infinity,
      charge:wait,skillType:skill.skillType,passive:code==='J',talents,parts,a};
    ensure(o.position==='RANGED'&&panel.baseAttackTime===(ward?2:1)&&cost>0&&speed>0&&
      (!mod||eq[mod].charId===id)&&(!manual||active),'手动狙击专项配置变化 '+o.name);
    return u;
  });
  mm.set(fp,pool);return pool;
}
export function laneRoutes(c,opt={}){
  const phase=[],routes=[];
  const speed=opt.speed??1,scale=c.s.options.moveMultiplier;
  for(const [i,e] of c.events.entries()){
    ensure(!e.enemy.flying&&e.enemy.radius===0&&!e.enemy.bomb&&!e.enemy.doze&&!e.path.some(p=>p.distance),'该模型仅适用于标准近战地面路线');
    const start=opt.raw?e.rawTime:e.time;
    let here=start,until=0;
    const step=1/(speed*scale*e.enemy.moveSpeed);
    const spans=[];
    for(let j=0;j<e.path.length;j++){
      const p=e.path[j],w=e.waits[j]??0;
      const begin=j===0?start:here-step/2;
      const last=j===e.path.length-1;
      const end=last?here-(opt.exit??.35)*step:here+w+step/2;
      spans.push({begin,end,pos:p.id,len:e.path.length-1-j,center:here,wait:w,step});
      until=end;here+=w+step;
    }
    routes.push({i,spans,start,until,step,hp:e.enemy.maxHp*(opt.hp??1),armor:e.enemy.def,res:e.enemy.magicResistance,foe:e.enemy.name});
    phase.push(until);
  }
  return {routes,phase:phase.sort((a,b)=>a-b)};
}
export function laneProblem(c,pool,opt={}){
  const {s}=c,{routes,phase}=laneRoutes(c,opt);
  const lanes=[],keys=new Map(),menus={},pads=[];
  // Cache the exact instants at which an enemy enters or leaves each
  // mask. No movement integration is needed when no unit can block.
  function timeline(mask){
    const key=[...mask].sort((a,b)=>a-b).join();
    if(keys.has(key))return keys.get(key);
    const intervals=[];
    for(const e of routes){
      let current=null;
      for(const a of e.spans){
        if(!mask.has(a.pos)){current=null;continue;}
        if(current){current.end=a.end;continue;}
        current={id:e.i,start:a.begin,end:a.end};intervals.push(current);
      }
    }
    intervals.sort((a,b)=>a.start-b.start||a.id-b.id);
    const id=lanes.length;lanes.push(intervals);keys.set(key,id);return id;
  }
  for(let row=0;row<s.grid.length;row++)for(let col=0;col<s.grid[0].length;col++){
    if(!pool.length||!tileFits(s,pool[0],row,col))continue;
    const cell=label(s,{row,col}),slot=pads.length;
    pads.push({row,col,cell});
    for(const o of pool){
      const choices=menus[o.code]??=[],seen=new Set();
      for(const facing of ['E','N','S','W']){
        const id=timeline(rangeCells(s,c.ranges[o.rangeId],row,col,facing));
        const extended=timeline(rangeCells(s,c.ranges[o.skillRange],row,col,facing));
        if(!lanes[extended].length||seen.has(id+'-'+extended))continue;
        seen.add(id+'-'+extended);
        const value=lanes[extended].reduce((n,v)=>n+Math.min(9,v.end-v.start),0);
        const early=lanes[id].filter(a=>a.start<phase[0]&&routes[a.id].until<=phase[1]+.001);
        choices.push({cell,slot,facing,id,extended,value,early:early.length,first:early[0]?.start??999});
      }
    }
  }
  for(const rows of Object.values(menus))rows.sort((a,b)=>b.value-a.value||a.first-b.first);
  return {c,s,pool,ops:Object.fromEntries(pool.map(o=>[o.code,o])),routes,phase,lanes,menus,pads,opt};
}
const round=x=>Math.round(x*100)/100;
const phys=(x,def)=>Math.max(x*.05,x-def);
const eps=1e-6;
const tick=(t,hz)=>Math.ceil((t-eps)*hz)/hz;
export function runLane(g,plan,{trace=false,cut=true,...override}={}){
  const opt={...g.opt,...override},hz=opt.hz??30;
  const {routes,lanes,ops,s}=g,n=routes.length;
  const hp=Float64Array.from(routes,e=>e.hp);
  const units=[],actions=[],outcomes=[],landings=[],tag=[],stints=[];
  let kills=0,hits=0,miss=0,firstLeak=null,closest=999,finish=0,time=0;
  const poisonUntil=new Float64Array(n),poisonNext=new Float64Array(n),poisonBy=new Int16Array(n);
  let pnext=Infinity;
  const offense=opt.power??1;
  const bslots=[];
  let money=s.options.initialCost,stamp=0;
  const byCell=new Set(),names=new Set();
  for(const [i,p] of plan.entries()){
    const o=ops[p.code];
    if(!o||byCell.has(p.cell)||names.has(p.code))return {error:'重复或缺失干员和地块',eligible:false,kills:0};
    const tile=g.menus[o.code].find(x=>x.cell===p.cell&&x.facing===p.facing);
    if(!tile)return {error:'非法高台或朝向',eligible:false,kills:0};
    const start=tick(p.at+(opt.delay??0),hz),ticks=Math.floor(start/s.options.costIncreaseTime+eps);
    money=Math.min(s.options.maxCost,money+ticks-stamp);stamp=ticks;
    if(money<o.cost||start<finish+(i?.5:0)-eps)return {error:'部署时序或费用不足',eligible:false,kills:0};
    const amps=[...(p.times??[])].map(t=>t+(opt.delay??0)+(opt.skillLag??0));
    if(!o.manual&&amps.length)return {error:'非手动技能',eligible:false,kills:0};
    if(o.manual&&amps.some((a,k)=>a+eps<(k?amps[k-1]+o.cycle:start+o.delay)))return {error:'技力不足',eligible:false,kills:0};
    names.add(o.code);byCell.add(p.cell);
    const aura=o.code==='A'?o.talents[1].atk:0;
    // Exusiai is placed first in the deterministic search. There is no
    // previous ally to receive the random second talent.
    if(o.code==='A'&&i>0)return {error:'排除随机祝福，需能天使首发',eligible:false,kills:0};
    const u={o,i,tile,first:start,next:tick(start+(opt.landing??.45),hz),prev:-99,
      points:0,stacks:0,last:-99,spans:[],id:tile.id,offset:0,active:[],dp:money,
      casts:0,attacks:0,kills:0,primary:0,skill:0,mult:1+aura+(o.code==='J'?o.parts.at(-1).atk:0),on:false};
    if(!o.passive){
      const schedule=o.manual?amps:[];
      if(!o.manual)for(let t=start+o.delay;t<=g.phase.at(-1)+.1;t+=o.cycle)schedule.push(t);
      for(const t of schedule)u.spans.push([tick(t,hz),tick(t+o.duration,hz)]);
    }
    if(trace)actions.push({action:'deploy',index:i,name:o.name,at:round(start),cell:p.cell,facing:p.facing,cost:o.cost,dp:money});
    units.push(u);money-=o.cost;finish=start;
  }
  function lose(e,t){
    miss++;hp[e.i]=-1;
    if(!firstLeak)firstLeak={at:round(t),id:e.i,name:e.foe,row:g.c.events[e.i].path.at(-1).row};
  }
  function hit(u,id,amount,special,t){
    if(hp[id]<=0)return;
    const effective=Math.min(hp[id],amount);
    if(special)u.skill+=effective;else u.primary+=effective;
    hp[id]-=amount;hits++;
    if(hp[id]<=eps){
      hp[id]=0;kills++;u.kills++;
      const left=routes[id].until-t;closest=Math.min(closest,left);
      if(trace)outcomes.push({id:id+1,by:u.o.name,unit:u.i,at:round(t),name:routes[id].foe,margin:round(left)});
    }
  }
  function remaining(id,t){
    const a=routes[id];
    if(!g.c.events[id].waits||!Object.keys(g.c.events[id].waits).length)return (a.until-t)/a.step+(opt.exit??.35);
    for(const p of a.spans)if(t<=p.end+eps)return p.len-Math.max(0,t-p.center-p.wait)/p.step;
    return 0;
  }
  function update(u,t){
    const {o,tile}=u;
    while(u.spans.length&&u.spans[0][1]<=t+eps)u.spans.shift();
    const on=!!u.spans.length&&t+eps>=u.spans[0][0]&&t<u.spans[0][1]-eps;
    if(on&&!u.on){
      u.casts++;
      if(trace&&o.manual)actions.push({action:'skill',name:o.name,index:u.i,cell:tile.cell,skill:o.skillName,at:round(t),until:round(u.spans[0][1])});
    }
    u.on=on;
    const zone=on?tile.extended:tile.id;
    if(u.id!==zone){u.id=zone;u.offset=0;u.active=[];}
    const arr=lanes[zone];
    while(u.offset<arr.length&&arr[u.offset].start<=t+eps){u.active.push(arr[u.offset++]);}
    let j=0,count=0;
    for(const a of u.active)if(hp[a.id]>eps&&a.end>t+eps){u.active[count++]=a;}
    u.active.length=count;
    if((o.ward&&!on)||!count||t+eps<u.next)return;
    const special=o.passive?u.points>=o.charge:on;
    const cap=o.ward?99:special&&o.code==='B'?3:special&&o.code==='R'?2:1;
    let chosen=[];
    if(cap===1){
      let best=Infinity,target=-1;
      for(const a of u.active){
        const v=remaining(a.id,t)+(opt.reverse?-1:1)*a.id*.000001;
        if(v<best){best=v;target=a.id;}
      }
      if(target>=0)chosen=[target];
    }else{
      chosen=u.active.map(v=>v.id).sort((a,b)=>remaining(a,t)-remaining(b,t)||(opt.reverse?b-a:a-b)).slice(0,cap);
    }
    if(!chosen.length)return;
    let times=1,scale=1,atk=o.attack*(u.mult+(special?o.a.atk??0:0));
    if(special){
      times=o.a['attack@times']??1;
      scale=o.a['attack@atk_scale']??o.a.atk_scale??1;
    }
    if(o.passive){if(special){u.casts++;u.points=0;}else u.points++;}
    if(o.code==='P'&&!opt.flatPlat){
      const params=o.parts.at(-1);
      const frac=Math.max(0,Math.min(1,(t-u.prev-1)/1.5));
      scale*=1+frac*(params['attack@max_atk_scale']-1);
    }
    const speed=100/o.speed;
    const interval=Math.round((o.base+(special?(o.a.base_attack_time??0)*(o.code==='A'?2:1):0))*30*100/(o.speed+(special?o.a.attack_speed??0:0)))/30;
    u.prev=t;u.next=tick(t+interval*(opt.slow??1),hz);u.attacks++;
    const landing=tick(t+Math.min(interval*.85,opt.wind??.36),hz);
    landings.push({t:landing,u,chosen,atk:Math.floor(atk)*scale*offense,times,special});
  }
  function resolve(a,t){
    const {u,chosen,atk,times,special}=a,{o}=u;
    for(const [k,id] of chosen.entries()){
      if(hp[id]<=0)continue;
      for(let i=0;i<(k===0?times:1)&&hp[id]>eps;i++){
        const enemy=routes[id];let armor=enemy.armor;
        if(o.code==='A'&&!opt.flatAngel){
          const e=o.parts.at(-1);
          if(t>u.last+e.duration)u.stacks=0;
          armor=Math.max(0,armor-e.def_penetrate_fixed*u.stacks);
          u.stacks=Math.min(e.max_stack_cnt,u.stacks+1);u.last=t;
        }
        hit(u,id,o.ward?atk*(1-enemy.res/100):phys(atk,armor),special,t);
      }
      if(o.code==='B'&&hp[id]>eps&&!opt.noPoison){
        poisonBy[id]=u.i;
        if(poisonUntil[id]<t+eps)poisonNext[id]=tick(t+1,hz);
        poisonUntil[id]=t+o.parts.at(-1).duration;
        pnext=Math.min(pnext,poisonNext[id]);
      }
    }
  }
  const expiration=routes.slice().sort((a,b)=>a.until-b.until);
  let expired=0;
  for(let guard=0;guard<15000;guard++){
    let next=Math.min(expiration[expired]?.until??Infinity,pnext);
    for(const shot of landings)if(shot.t<next)next=shot.t;
    for(const u of units){
      const span=u.spans[0],change=span?(u.on?span[1]:span[0]):Infinity;
      if(change<next)next=change;
      if(u.o.ward&&!u.on)continue;
      const zone=lanes[u.id];
      let a=Infinity;
      if(u.active.some(z=>hp[z.id]>eps&&z.end>time+eps))a=u.next>time+eps?u.next:time;
      else{
        while(u.offset<zone.length&&(zone[u.offset].end<=time+eps||hp[zone[u.offset].id]<=eps))u.offset++;
        if(u.offset<zone.length)a=Math.max(u.next,zone[u.offset].start);
      }
      next=Math.min(next,a);
    }
    if(!Number.isFinite(next))break;
    time=tick(next,hz);
    while(expired<expiration.length&&expiration[expired].until<=time+eps){
      const e=expiration[expired++];
      if(hp[e.i]>eps)lose(e,time);
    }
    if(miss&&cut||expired===n)break;
    if(pnext<=time+eps){
      pnext=Infinity;
      for(let i=0;i<n;i++){
        if(hp[i]<=0||poisonUntil[i]+eps<time)continue;
        if(poisonNext[i]<=time+eps&&poisonNext[i]>0){
          const u=units[poisonBy[i]];hit(u,i,u.o.parts.at(-1).poison_damage*(1-routes[i].res/100)*offense,false,time);poisonNext[i]+=1;
        }
        if(poisonNext[i]>time+eps&&poisonNext[i]<=poisonUntil[i]+eps)pnext=Math.min(pnext,poisonNext[i]);
      }
    }
    for(let j=0;j<landings.length;){
      if(landings[j].t<=time+eps)resolve(landings.splice(j,1)[0],time);else j++;
    }
    if(kills+miss>=n)break;
    for(const u of units)if(time+eps>=u.first)update(u,time);
  }
  const eligible=kills===n&&!miss&&time>=finish&&plan.every(p=>!p.times?.length||p.times.at(-1)<=time+.01);
  const out={eligible,kills,leaks:miss,firstLeak,closest:round(closest),time:round(time),total:n};
  if(trace)Object.assign(out,{actions:actions.filter(a=>a.at<=time+.01).sort((a,b)=>a.at-b.at),outcomes,
    units:units.map(u=>({code:u.o.code,name:u.o.name,cell:u.tile.cell,job:u.o.job,stars:u.o.stars,attacks:u.attacks,basics:u.attacks,
      casts:u.casts,skillDamage:Math.round(u.skill),otherDamage:Math.round(u.primary),duration:round(Math.max(0,time-u.first)),
      noBasicTrait:u.o.ward,fast:false,kills:u.kills,dp:u.dp}))});
  return out;
}
