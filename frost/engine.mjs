import {classifyTeam} from '../showcase/headline.js';
import {styleReport} from '../styles/rules.js';
import {ensure} from '../catalog/source.mjs';
const directions={E:[1,0],W:[-1,0],N:[0,-1],S:[0,1]};
const cell=(x,y)=>String.fromCharCode(65+x)+(y+1);
const fmt=x=>+x.toFixed(3);
const inf=100000000;
function paths(d,opt){
  return d.events.map((a,i)=>{
    const foe=d.foes[a.id],p=d.routes[a.route][opt.other&&a.origin==='A3'?'other':'main'];
    const speed=foe.speed*(opt.speed??1),start=opt.raw?a.raw:a.time,spans=[];
    let t=start,infect=Infinity;
    for(let j=0;j<p.length;j++){
      const v=p[j],w=p[j+1],entry=t;
      const from=j===0?t:spans.at(-1).end;
      if(d.grid[v.y][v.x]==='!')infect=from;
      if(w){
        const dt=1/speed;
        t+=v.wait+dt;
        spans.push({...v,x:v.x,y:v.y,entry,from,end:t-.5*dt,move:entry+v.wait,dx:w.x-v.x,dy:w.y-v.y,remain:p.length-j-1});
      }else{
        spans.push({...v,entry,from,end:t-(opt.exit??.35)/speed,move:entry,dx:0,dy:0,remain:0});
      }
    }
    const deadline=spans.at(-1).end;
    return {id:i,foe,origin:a.origin,name:foe.name,spans,p,start,deadline,speed,infect};
  });
}
function coords(e,t){
  let j=e.spans.length-1;
  while(j>0&&e.spans[j].entry>t)j--;
  const p=e.spans[j],v=Math.max(0,Math.min(1,(t-p.move)*e.speed));
  return [p.x+v*p.dx,p.y+v*p.dy,p.remain-v];
}
function contact(e,tiles,options){
  const extend=(options.padding??.1)/e.speed;
  const intervals=[];
  for(const p of e.spans){
    if(!tiles.has(p.x+12*p.y))continue;
    const prev=intervals.at(-1),begin=Math.max(e.start,p.from-extend),end=Math.min(e.deadline,p.end+extend);
    if(prev&&prev[1]>=begin-1e-6)prev[1]=end;
    else intervals.push([begin,end]);
  }
  return intervals;
}
// Static high tiles: paths, range entry and loss of a safe shot can all be
// compiled once. At row 4 or higher throwers cannot acquire a target.
export function compileFrost(d,opt={}){
  const hz=opt.hz??30,toTicks=s=>Math.ceil(s*hz-1e-7),events=paths(d,opt);
  const masks=new Map(),pads={};
  for(const o of Object.values(d.pool)){
    if(opt.roster&&!opt.roster.includes(o.code))continue;
    const items=pads[o.code]=[];
    for(const [y,row]of d.grid.entries())for(let x=0;x<row.length;x++){
      if(row[x]!=='h')continue;
      const safe=events.filter(e=>e.foe.radius>0).every(e=>
        e.spans.every(v=>Math.abs(y-v.y)>e.foe.radius+.25));
      if(!safe&&!opt.front)continue;
      for(const [face,[dx,dy]] of Object.entries(directions)){
        function mask(list){
          const tiles=new Set();
          for(const [u,v]of list){
            const a=x+u*dx+v*dy,b=y+u*dy-v*dx;
            if(a>=0&&a<12&&b>=0&&b<8)tiles.add(a+b*12);
          }
          const key=[...tiles].sort((a,b)=>a-b).join();
          if(!masks.has(key)){
            const enters=[];
            for(const e of events)for(const [lo,hi] of contact(e,tiles,opt)){
              const a=toTicks(lo),b=toTicks(hi);
              if(a<b)enters.push({id:e.id,a,b});
            }
            enters.sort((a,b)=>a.a-b.a||a.id-b.id);
            const span=Array(events.length).fill(0);
            for(const s of enters)span[s.id]+=(s.b-s.a)/hz;
            const cover={A3:0,A5:0,L7:0};
            for(const [i,v]of span.entries())cover[events[i].origin]+=v;
            masks.set(key,{enters,span,cover});
          }
          return masks.get(key);
        }
        const normal=mask(o.normal),extended=mask(o.extended);
        if(!normal.enters.length&&!extended.enters.length)continue;
        items.push({o,cell:cell(x,y),x,y,facing:face,dx,dy,safe,normal,extended});
      }
    }
  }
  for(const e of events){
    e.birth=toTicks(e.start);e.exit=toTicks(e.deadline);
    e.poison=toTicks(e.infect);e.hp=e.foe.hp*(opt.hp??1);
  }
  return {d,pads,events,opt,hz,toTicks};
}
export function prepareFrost(g,p){
  const names=new Set(),taken=new Set();
  let spent=0,last=-1;
  ensure(Array.isArray(p)&&p.length>=1&&p.length<=g.d.cap,'人数超出上限');
  return p.map((a,i)=>{
    const u=g.pads[a.code]?.find(b=>b.cell===a.cell&&b.facing===a.facing);
    ensure(u&&u.safe,'只能部署于投掷手射程外的合法高台 '+a.cell);
    const o=u.o;
    ensure(!names.has(o.name)&&!taken.has(a.cell),'同一干员或格子重复');
    names.add(o.name);taken.add(a.cell);
    ensure(!['E','e'].includes(o.code)||i<2,'能天使须在至多一名队友在场时落地，避免随机选择');
    spent+=o.cost;
    const at=a.at;
    ensure(Number.isFinite(at)&&at>=last+.5&&at<=320&&at>=Math.max(0,spent-g.d.initial),'部署时刻或费用不符');
    last=at;let next=at+o.delay;
    ensure(Array.isArray(a.casts)&&(!a.casts.length||o.manual),'必须按技能类型开技');
    for(const c of a.casts){
      ensure(Number.isFinite(c)&&c>=next-1e-6&&c<=320,'技能未就绪 '+o.name);
      next=c+o.cycle;
    }
    return {...a,o,u,at,index:i};
  });
}

export function runFrost(g,plan,{trace=false,stop=false}={}){
  const {d,events,opt,hz,toTicks}=g;
  const data=prepareFrost(g,plan);
  const hp=events.map(e=>e.hp),last=events.map(e=>e.birth),venom=events.map(()=>-1),poisonScale=events.map(()=>1),
    toxinTick=events.map(()=>inf),naturals=events.map(()=>inf),
    enemies=events.map(e=>e.exit),logs=[],actions=[],hits=[],inflight=[];
  const attackDelay=opt.first??.5,skillLag=opt.skillLag??0;
  const poisonDamage=data.find(a=>a.code==='b'||a.code==='B')?.o.parts[2].poison_damage??0;
  const angel=data.findIndex(a=>a.o.id===d.pool.E.id);
  const blessed=angel>=0&&data.length>1?1-angel:-1;
  const members=data.map(({o,u,at,casts,index})=>{
    const when=toTicks(at+(opt.delay??0)+(opt.deployOffsets?.[index]??0));
    const times=casts.map(t=>toTicks(t+(opt.delay??0)+skillLag));
    if(['G','P','E'].includes(o.code)){
      const begin=when+toTicks(o.delay+(opt.autoLag??0)),gap=toTicks(o.cycle+(opt.cycleLag??0));
      times.push(begin);
      if(o.code==='E')for(let j=begin+gap;j<315*hz;j+=gap)times.push(j);
    }
    if(trace)actions.push({kind:'deploy',at:fmt(when/hz),name:o.name,cell:u.cell,facing:u.facing});
    return {o,u,index,when,ready:when+toTicks(attackDelay),times,k:0,until:-1,on:false,used:0,shots:0,
      since:when-1000*hz,stacks:0,charged:0,cursors:[0,0],damage:0,kills:0,skillKills:0,normalDamage:0,skillDamage:0,casts:0};
  });
  let tick=0,defeated=0,leaks=0,alive=events.length,firstLeak,prior=0,margin=inf,final=0,external=0;
  function remove(i,by,type,at){
    const e=events[i];hp[i]=0;alive--;final=at;
    if(type==='leak'){
      leaks++;firstLeak??={i:i+1,at:fmt(at/hz),name:e.name,hp:Math.round(prior),origin:e.origin};
    }else{
      defeated++;margin=Math.min(margin,e.exit-at);
      if(by){by.kills++;if(type==='skill')by.skillKills++;}
      else external++;
    }
    if(trace){
      const [x,y]=coords(e,at/hz);
      logs.push({id:i+1,name:e.name,spawn:e.origin,at:fmt(at/hz),by:by?.o.name??type,kind:type,
        cell:cell(Math.round(x),Math.round(y)),margin:fmt((e.exit-at)/hz)});
    }
  }
  function refresh(i){
    const e=events[i],from=last[i];
    if(tick<=from||hp[i]<=0)return;
    const dt=(tick-from)/hz;
    const dots=Math.floor((tick-e.birth)/hz)-Math.floor((from-e.birth)/hz);
    const oreTicks=e.poison<=tick?Math.floor((tick-e.poison)/hz)-Math.floor(Math.max(0,from-e.poison)/hz):0;
    const loss=opt.drain==='continuous'?dt*e.foe.dot+Math.max(0,tick-Math.max(from,e.poison))/hz*d.ore.damage:
      e.foe.dot*dots+oreTicks*d.ore.damage;
    let poisoned=0;
    if(opt.poisonContinuous)poisoned=Math.max(0,Math.min(venom[i],tick)-from)/hz;
    else while(toxinTick[i]<=Math.min(venom[i],tick)){
      poisoned++;toxinTick[i]+=hz;
    }
    hp[i]=Math.min(e.hp,hp[i]+e.foe.regen*dt-loss-poisoned*poisonScale[i]*(poisonDamage*(1-e.foe.res/100))*(opt.venom??1));
    if(hp[i]<=0)remove(i,null,'持续伤害',tick);
    last[i]=tick;
  }
  // For a damaging status, schedule the next possible death tick instead
  // of reporting the next retarget/exit check as the time of the defeat.
  function statusDue(i){
    const e=events[i],now=last[i];
    const next=base=>base>now?base+hz:base+(Math.floor((now-base)/hz)+1)*hz;
    const p=!opt.poisonContinuous&&toxinTick[i]<=venom[i]?Math.max(now+1,toxinTick[i]):inf;
    const natural=e.foe.dot?next(e.birth):inf;
    const ore=e.poison===Infinity?inf:next(e.poison);
    naturals[i]=opt.drain==='continuous'||opt.poisonContinuous?
      Math.min(natural,ore,p,e.foe.dot||venom[i]>now||e.poison<=now?now+Math.ceil(hz/10):inf):
      Math.min(natural,ore,p);
  }
  function strike(b){
    const {i,u}=b;
    if(hp[i]<=0)return;
    refresh(i);
    if(hp[i]<=0)return;
    const e=events[i],c=u.o.code,o=u.o;
    let sum=0;
    for(let n=0;n<b.times&&hp[i]>0;n++){
      const pierce=c.toUpperCase()==='E'?Math.min(o.parts[1].max_stack_cnt,u.stacks)*o.parts[1].def_penetrate_fixed*(opt.pierce??1):0;
      if(n===0||opt.stackPerAttack!==true)u.stacks++;
      const damage=Math.floor(Math.max(b.atk*.05,b.atk-Math.max(0,e.foe.armor-pierce))*b.bonus*(opt.output??1));
      sum+=Math.min(damage,hp[i]);hp[i]-=damage;
    }
    if(c==='B'||c==='b'){
      if(venom[i]<tick){
        poisonScale[i]=b.on&&c==='b'&&opt.doublePoison!==false?o.params.atk_scale:1;
        toxinTick[i]=tick+hz;
      }
      venom[i]=tick+toTicks(o.parts[2].duration);
    }
    u.damage+=sum;
    if(b.on)u.skillDamage+=sum;else u.normalDamage+=sum;
    if(trace)hits.push({at:fmt(tick/hz),id:i+1,by:o.name,skill:b.on,damage:Math.round(sum),hp:Math.max(0,Math.ceil(hp[i]))});
    if(hp[i]<=0)remove(i,u,b.on?'skill':'basic',tick);
    else statusDue(i);
  }
  function fire(a){
    const {o,u}=a,k=o.code,idx=a.on?1:0,zone=a.on?u.extended:u.normal;
    const list=zone.enters;
    let n=a.cursors[idx];while(n<list.length&&(list[n].b<=tick||hp[list[n].id]<=0))n++;
    a.cursors[idx]=n;
    const nextToggle=a.on?a.until:a.times[a.k]??inf;
    const candidates=[];
    for(let j=n;j<list.length&&list[j].a<=tick;j++){
      const s=list[j],i=s.id;
      if(hp[i]<=0||s.b<=tick)continue;
      refresh(i);if(hp[i]<=0)continue;
      const e=events[i],[x,y,dist]=coords(e,tick/hz);
      const priority=(k==='R'||k==='t'||k==='T'?-e.foe.weight*1000:k==='A'||k==='F'?e.foe.armor*1000:0);
      const key=priority+(opt.target==='timer'?(e.exit-tick)/hz:dist)+(opt.reverse?-i:i)*1e-6;
      candidates.push({i,x,y,key});
    }
    if(!candidates.length){
      while(n<list.length&&list[n].a<=tick)n++;
      a.ready=Math.min(list[n]?.a??inf,nextToggle);
      if(a.ready<=tick)a.ready=tick+1;
      return;
    }
    candidates.sort((s,t)=>s.key-t.key);
    if(tick-a.since>5*hz)a.stacks=0;
    let on=a.on;
    if(k==='J'||k==='t'||k==='b'){
      if(a.charged>=o.sp){on=true;a.charged=0;a.casts++;}
      else a.charged++;
    }
    const v=on?o.params:{},dt=tick-a.since;
    const speed=o.speed+(on?v.attack_speed??0:0)+(k.toUpperCase()==='E'?opt.angelSpeed??0:0);
    // Overloading Mode applies its -0.11 interval entry twice. The
    // raw single application is retained only as a sensitivity check.
    const interval=(o.interval+(v.base_attack_time??0)*(k==='E'&&!opt.rawInterval?2:1))*100/speed;
    a.ready=tick+Math.max(1,Math.round(interval*hz*(opt.slow??1)));
    a.since=tick;
    const count=k==='B'&&on?3:k==='b'&&on?2:v.max_target??v['attack@max_target']??v['attack@s2n.max_target']??1;
    a.shots++;
    let gain=v.atk??0;
    if(k==='R')gain+=o.parts[1].atk+(on?o.parts[2].init_atk:0);
    if(k==='F'&&tick-a.when>=o.parts[1].delay*hz)gain+=o.parts[1].atk;
    if(k==='J')gain+=o.parts[2].atk;
    if(k==='e'||k==='E')gain+=o.talents[1].atk;
    else if(a.index===blessed&&tick>=members[angel].when&&opt.bless!==false)gain+=d.pool.E.talents[1].atk;
    for(let n=0;n<Math.min(count,candidates.length);n++){
      const {i,x,y}=candidates[n];
      const range=Math.hypot(x-u.x,y-u.y);
      let times=n===0||k!=='B'?v['attack@times']??1:1;
      let scale=v['attack@atk_scale']??v.atk_scale??1,bonus=1;
      if(k==='T'&&on&&candidates.length===1)scale=v['attack@s2c.atk_scale'];
      if(k==='P')scale*=1+Math.max(0,Math.min(1,(dt/hz-31/30)/1.5))*(o.parts[1]['attack@max_atk_scale']-1)*(opt.charge??1);
      if(k==='H'&&Math.abs((x-u.x)*u.dy-(y-u.y)*u.dx)<.6){
        if(on)scale=v['bgsnow_s_3[atk_up].atk_scale'];scale*=o.parts[0].atk_scale;
      }
      if(['A','R','F'].includes(k)){
        const w=o.parts[0];
        bonus=1+(opt.rangeBonus??1)*w.damage_scale*Math.max(0,Math.min(1,(range-w.min_dist)/(w.max_dist-w.min_dist)));
      }
      const amount=Math.floor(o.atk*(1+gain))*scale;
      const t=tick+toTicks((opt.wind??.36)+range/(opt.flight??9));
      inflight.push({i,u:a,on,t,times,atk:amount,bonus});
    }
  }
  let guard=0;
  while(alive&&guard++<16000){
    let next=inf;
    for(let i=0;i<events.length;i++)if(hp[i]>0)next=Math.min(next,naturals[i],enemies[i]);
    for(const a of members){
      next=Math.min(next,a.ready,a.times[a.k]??inf,a.on?a.until:inf);
    }
    for(const b of inflight)next=Math.min(next,b.t);
    if(next===inf||next<tick)throw Error('时序异常');
    tick=next;
    for(let i=0;i<events.length;i++)if(hp[i]>0&&naturals[i]<=tick){
      refresh(i);statusDue(i);
    }
    for(const e of events)if(hp[e.id]>0&&e.exit<=tick){
      refresh(e.id);
      if(hp[e.id]>0){prior=hp[e.id];remove(e.id,null,'leak',tick);if(stop)break;}
    }
    if(stop&&leaks||!alive)break;
    for(let j=0;j<inflight.length;){
      if(inflight[j].t<=tick)strike(inflight.splice(j,1)[0]);else j++;
    }
    if(!alive)break;
    for(const a of members){
      if(a.on&&a.until<=tick)a.on=false;
      if(!a.on&&a.times[a.k]<=tick){
        a.k++;a.casts++;a.on=true;
        a.until=a.o.duration<=0?inf:tick+toTicks(a.o.duration);
        if(trace&&a.o.manual)actions.push({kind:'skill',name:a.o.name,at:fmt(tick/hz),until:fmt(a.until/hz)});
        if(opt.reset)a.ready=tick;
      }
      if(a.ready<=tick)fire(a);
    }
  }
  if(guard>=16000)throw Error('数值事件未推进');
  const active=members.every(u=>u.when<final&&u.shots>0&&(!u.o.manual||u.k===u.times.length));
  const ok=!leaks&&defeated===events.length&&active&&alive===0;
  const simple={ok,kills:defeated,leaks,external,firstLeak,margin:fmt(margin/hz),time:fmt(final/hz)};
  if(!trace)return simple;
  actions.sort((a,b)=>a.at-b.at);
  const stints=members.map(u=>({name:u.o.name,cell:u.u.cell,stars:u.o.stars,job:u.o.job,kills:u.kills,skillKills:u.skillKills,
    basics:u.shots,attacks:u.shots,casts:u.casts,duration:fmt((final-u.when)/hz),otherDamage:Math.round(u.normalDamage),
    skillDamage:Math.round(u.skillDamage),damage:Math.round(u.damage),fast:false,noBasicTrait:false}));
  const style=styleReport({styles:['ninja','no_block','no_rng'],onlyClasses:['SNIPER']},{complete:ok,
    peak:members.length,time:simple.time,actions:actions.length,stints,damageEvents:0,avoided:0,blocks:0,heals:0,
    rolls:0,noRng:true,externalKills:external,nonDeploymentActions:actions.filter(a=>a.kind==='skill').length});
  const headline=classifyTeam({stage:d.code,team:stints,audit:style,complete:ok,fewMax:1});
  return {...simple,headline,actions,logs,hits,style};
}
