import {rulesFor,styleReport} from './rules.js';
import {ensure} from '../catalog/source.mjs';
import {STYLE_MODEL,infoFor} from './data.mjs';
const rounded=x=>Math.round(x*1000)/1000;
const amount=(o,n)=>Math.floor(o.cost*(1+Math.min(2,n)*.5));
const dm=(o,a,m=1)=>Math.floor(o.phys?Math.max(o.power*m-a.enemy.def,.05*o.power*m):o.power*m*Math.max(.05,1-a.enemy.magicResistance/100));
const timing=(x,rate=30)=>Math.round(x*rate)/rate;
export function includeUnit(o,q,r=rulesFor(q)){
  const override=q.training?.[o.name]??{};
  return (!q.allow?.length||q.allow.includes(o.name))&&!q.exclude?.includes(o.name)&&
    !q.banClasses?.includes(o.job)&&(!r.onlyClasses.length||r.onlyClasses.includes(o.job))&&
    o.stars<=(q.maxRarity??6)&&o.stars>=(q.minRarity??1)&&o.level<=(q.level??90)&&(q.elite??2)===2&&
    (q.skillLevel??10)===10&&(override.elite??2)===2&&(override.level??o.level)===o.level&&
    (override.skillLevel??10)===10&&(override.skill??o.skill)===o.skill&&(override.module??o.gear)===o.gear&&
    (override.trust??q.trust??true)&&(override.potential??1)===1&&(q.allowManualEquipped!==false||o.skillType!=='MANUAL');
}
export function domain(c,pool,q){
  const r=rulesFor(q),isWard=r.ids.includes('no_a_team');
  const valid=pool.filter(o=>includeUnit(o,q,r)&&o.type===(isWard?'phalanx':'drop'));
  const g=infoFor(c,valid);
  g.pads=g.pads.filter(t=>!r.onlyCells.length||r.onlyCells.includes(t.cell));
  g.r=r;g.q=q;g.kind=isWard?'phalanx':'drop';
  return g;
}
// With melee-only enemies and no contact with survivors, every enemy
// follows its precomputed unblocked route. Membership is a union of time
// intervals, including waits, revisits and the exit boundary.
export function windows(g,opt={}){
  const {c}=g,w=c.s.grid[0].length;
  return c.events.map((a,i)=>{
    const time=opt.raw?a.rawTime:a.time,step=1/(a.enemy.moveSpeed*c.s.options.moveMultiplier*(opt.speed??1));
    const segments=[];let at=timing(time),exit=0;
    const travel=opt.ticked?Math.ceil((step-1e-8)*30)/30:step;
    for(let k=0;k<a.path.length-1;k++){
      const p=a.path[k],next=a.path[k+1];
      const wait=a.waits[k]??0;
      const end=at+wait+travel*(k===a.path.length-2?1-(opt.exit??.35):1);
      segments.push({at,wait,end,x:p.col,y:p.row,dx:next.col-p.col,dy:next.row-p.row,travel});
      at=end;
    }
    exit=at;
    const hp=a.enemy.maxHp*(opt.hp??1);
    return {i,a,time,exit,hp,segments,w};
  });
}
function position(e,t){
  if(t<e.time-1e-6||t>=e.exit-1e-6)return null;
  const g=e.segments.find(a=>t>=a.at-1e-6&&t<a.end+1e-6);
  if(!g)return null;
  const u=Math.max(0,(t-g.at-g.wait)/g.travel);
  return [g.x+g.dx*u,g.y+g.dy*u];
}
function inside(e,t,mask,r=.5){
  const xy=position(e,t);if(!xy)return false;
  const [x,y]=xy;
  for(const pos of mask)if(Math.abs(x-pos%e.w)<=r+1e-8&&Math.abs(y-Math.floor(pos/e.w))<=r+1e-8)return true;
  return false;
}
// Small stationary target radius, plus a veto on surviving targets inside
// melee range or on the forward attack tile. No fake "disable basics" switch.
function danger(e,t,pad,face){
  const pos=position(e,t);if(!pos)return false;
  const x=pos[0]-pad.col,y=pos[1]-pad.row;
  if(x*x+y*y<=.708**2)return true;
  const [u,v]=({N:[0,1],S:[0,-1],W:[-1,0],E:[1,0]})[face];
  return Math.abs(x-u)<=.6&&Math.abs(y-v)<=.6;
}
const bit=i=>1n<<BigInt(i);
function choicesAt(g,enemies,unit,pad,t,mask,frameLag=.0,out=.4,opt={}){
  const zone=pad.zones.get(unit.name);if(!zone)return null;
  const victims=[],left=[];
  let kills=0n,contact=0;
  for(const e of enemies){
    if(mask&bit(e.i))continue;
    if(e.exit<=t+frameLag+1e-7)return null;
    if(e.time>t+out+.11)continue;
    const p=position(e,t);if(p&&(p[0]-pad.col)**2+(p[1]-pad.row)**2<=.7071**2)contact++;
    if(inside(e,t+frameLag,zone,opt.radius??.5)){
      if(dm(unit,e.a,opt.power??1)<e.hp)return null;
      victims.push(e.i);kills|=bit(e.i);
    }else left.push(e);
  }
  if(!victims.length)return null;
  // If Texas resets, all enemies still in the area must already be dead.
  // Reject any delayed splash with an extra target so timing never needs it.
  if(unit.name==='缄默德克萨斯'&&left.some(e=>[t,t+.2,t+out].some(v=>inside(e,v,zone,.6))))return null;
  const faces=['W','E','N','S'].filter(face=>!left.some(e=>[t,t+out/2,t+out,t+out+.1].some(v=>danger(e,v,pad,face))));
  return faces.length?{victims,kills,contact,faces}:null;
}
function makeDropMenu(g,enemies,op,pad,step){
  const menu=[];
  for(let f=0;f<=(enemies.at(-1).exit+50)*30;f+=step){
    const t=f/30;
    let kills=0n,bad=0n;
    for(const e of enemies){
      if(e.time>t+1e-6||e.exit<=t||!inside(e,t,pad.zones.get(op.name),.48))continue;
      if(dm(op,e.a)>=e.hp)kills|=bit(e.i);else bad|=bit(e.i);
    }
    if(kills)menu.push({t,kills,bad});
  }
  return menu;
}
export function eventSearch(g,{budget=12000,limit=40,step=6}={}){
  const {q,r,pool,pads,c}=g,enemies=windows(g),n=enemies.length,full=bit(n)-1n,all=[...enemies].sort((a,b)=>a.exit-b.exit);
  const schedules=[],unique=new Set(),metrics={visited:0,generated:0,terminal:0,completed:0,eligible:0,rendered:0};
  if(!pool.length||!pads.length||!r.required.every(name=>pool.some(x=>x.name===name)))return {schedules,metrics};
  const index=(k)=>pool.findIndex(o=>o.name===k),dt=.4,cfg=c.s.options;
  const tables=new Map(),places=[...pads].sort((a,b)=>{
    const cnt=p=>new Set(enemies.flatMap(e=>e.segments.filter(l=>Math.abs(l.x-p.col)+Math.abs(l.y-p.row)<=1).map(v=>v.x+','+v.y))).size;
    return cnt(b)-cnt(a);
  });
  const getMenu=(op,pad)=>{
    const key=op.name+':'+pad.cell;
    if(!tables.has(key))tables.set(key,makeDropMenu(g,enemies,op,pad,step));return tables.get(key);
  };
  const trySearch=(available,maxNodes)=>{
    let local=0;
    const zero=pool.map(()=>-100),count=pool.map(()=>0);
    const tab=available.flatMap(pad=>pool.flatMap((o,i)=>{
      if(!pad.zones.has(o.name))return [];
      const entries=getMenu(o,pad);
      return [{o,i,pad,lines:all.map(e=>entries.filter(a=>a.kills&bit(e.i)))}];
    }));
    let layers=[{used:0n,count,ready:zero,at:0,dp:cfg.initialCost,ticks:0,spent:0,plan:[],quality:0,tiles:new Set()}];
    for(let k=0;k<36&&layers.length&&local<maxNodes&&metrics.visited<budget;k++){
      const next=new Map();
      for(const state of layers){
        if(++metrics.visited>budget||++local>maxNodes)break;
        const head=all.findIndex(e=>!(state.used&bit(e.i)));if(head<0)continue;
        for(const {o,i,pad,lines} of tab){
          const pass=state.count[i]+1,people=state.count.filter(Boolean).length+Number(pass===1);
          if(people>r.limit||pass>1&&state.plan.length+1-people>(q.maxRedeploys??35))continue;
          const fee=amount(o,pass-1),refund=Math.floor(fee*o.refund);
          if(state.spent+fee>(q.maxCost??999)||state.plan.length*2+1>r.maxActions)continue;
          const locations=new Set([...state.tiles,pad.cell]);if(locations.size>r.cells)continue;
          const seen=new Map(),earliest=Math.max(state.at,state.ready[i]);
          for(const option of lines[head]){
            const t=option.t;
            if(t<earliest-1e-6||t>(q.finishBy??600)||t>=all[head].exit-.23||option.bad&~state.used)continue;
            const key=option.kills&~state.used;
            const dp=Math.min(cfg.maxCost,state.dp+Math.floor(t+1e-7)-state.ticks);
            if(dp<fee)continue;
            const pick=choicesAt(g,enemies,o,pad,t,state.used,0,dt,{radius:.5});
            if(!pick||pick.kills!==key)continue;
            if(r.ids.includes('no_block')&&pick.contact)continue;
            metrics.generated++;
            // Central timings matter more than the number of adjacent samples.
            const event={t,dp,pick,key};
            const bucket=seen.get(key)??[];bucket.push(event);seen.set(key,bucket);
          }
          for(const bucket of seen.values()){
            const middle=bucket[Math.floor(bucket.length/2)];
            const early=bucket[Math.min(1,bucket.length-1)];
            for(const {t,dp,pick,key} of new Set([middle,early])){
              const use=state.used|key,ended=use===full;
              const item={name:o.name,cell:pad.cell,facing:pick.faces[0],earliest:rounded(t),skillId:o.skillId,...(!ended?{retreatAt:rounded(t+dt)}:{})};
              const plan=[...state.plan,item];
              const newCount=state.count.slice(),ready=state.ready.slice();newCount[i]++;ready[i]=t+dt+o.cooldown;
              if(ended){
                metrics.terminal++;
                if(people<(q.minOperators??1)||!r.required.every(x=>newCount[index(x)])||plan.length-people<(q.minRedeploys??0)||locations.size<r.minCells)continue;
                const sig=plan.map(a=>a.cell+a.name+a.earliest).join('/');if(unique.has(sig))continue;unique.add(sig);
                schedules.push(plan);metrics.completed++;if(schedules.length>=limit)return;
              }else{
                const v={used:use,count:newCount,ready,at:t+dt+.5,dp:Math.min(cfg.maxCost,dp-fee+refund),
                  ticks:Math.floor(t+1e-7),spent:state.spent+fee,plan,tiles:locations,
                  quality:state.quality+pick.victims.length*9+Math.min(7,bucket.length*.32)-Math.max(0,t-state.at)*.12-fee*.04};
                const stateKey=[use,newCount.join(),ready.map(v=>Math.ceil(v/3)).join(),[...locations].sort().join()].join('|');
                const prev=next.get(stateKey);
                if(!prev||prev.quality<v.quality)next.set(stateKey,v);
              }
            }
          }
        }
      }
      layers=[...next.values()].sort((a,b)=>b.quality-a.quality).slice(0,Math.min(180,Math.max(15,Math.floor(maxNodes/12))));
    }
  };
  if(r.cells<=1||!q.requireMove&&r.minCells===1)for(const pad of places){
    trySearch([pad],Math.max(20,Math.floor(budget/(places.length+1))));
    if(schedules.length>=limit||metrics.visited>=budget)break;
  }
  if(r.cells>1&&schedules.length<limit&&metrics.visited<budget)trySearch(places,budget-metrics.visited);
  return {schedules,metrics};
}

// The second pass uses a frame-by-frame path traversal. It does not reuse
// the event windows or the coverage masks of the search.
export function runDrop(g,plan,opt={}){
  const {c,q,r,pads,pool}=g,slots=new Map(),cfg=c.s.options,hz=opt.hz??30;
  const frames=s=>Math.round(s*hz),toSec=f=>rounded(f/hz);
  const live=[],targets=c.events.map((a,i)=>({i,a,spawn:frames(opt.raw?a.rawTime:a.time),k:0,
    step:0,hp:a.enemy.maxHp*(opt.hp??1),wait:frames(a.waits[0]??0),speed:a.enemy.moveSpeed*cfg.moveMultiplier*(opt.speed??1)/hz,
    x:a.path[0].col,y:a.path[0].row}));
  const ready=new Map(),steps=[],actions=[],stints=[],kills=[],fail=[];
  let active=null,dp=cfg.initialCost,spent=0,tick=0,idx=0,leaks=0,start=0,blocks=0,basic=0,damage=0,peak=0;
  const commands=plan.map((a,i)=>{
    const unit=pool.find(o=>o.name===a.name),pad=pads.find(p=>p.cell===a.cell);
    ensure(unit&&pad?.zones.has(a.name)&&(!a.skillId||a.skillId===unit.skillId),'技能或地块不匹配 '+a.name);
    ensure(Object.keys(a).every(k=>['name','cell','facing','earliest','skillId','retreatAt'].includes(k))&&
      ['N','S','E','W'].includes(a.facing)&&Number.isFinite(a.earliest)&&a.earliest>=0,'下场信息无效');
    const wait=(opt.shift??0)+(opt.offsets?.[i]??0);
    const at=frames(a.earliest+wait);
    const end=a.retreatAt==null?Infinity:frames(a.retreatAt+wait+(opt.retreat??0));
    ensure(i===plan.length-1||Number.isFinite(end),'同格后续部署需要先撤退');
    ensure(at>=0&&end>at,'撤退早于下场');
    return {unit,pad,a,at,end,i,hit:at+frames(opt.lag??0)};
  });
  ensure(plan.length>=1&&plan.length<=36&&g.kind==='drop'&&cfg.costIncreaseTime===1,'此项需要 1 至 36 个落地技能回合及标准自然回费');
  const problem=(kind,detail)=>fail.push({at:toSec(tick),kind,detail});
  function inZone(e,u,radius=.5){
    const dx=e.x-u.pad.col,dy=e.y-u.pad.row;
    return c.ranges[u.unit.range].some(v=>Math.abs(dx-v.col)<=radius+1e-8&&Math.abs(dy-v.row)<=radius+1e-8);
  }
  function inReach(e,a){
    const dx=e.x-a.pad.col,dy=e.y-a.pad.row;
    const [x,y]=({N:[0,1],S:[0,-1],W:[-1,0],E:[1,0]})[a.a.facing];
    return dx*dx+dy*dy<=.7071**2||Math.abs(dx-x)<=.6&&Math.abs(dy-y)<=.6;
  }
  function burst(u,repeat=false){
    const targets=live.filter(e=>!e.gone&&inZone(e,u,opt.radius??.5));
    if(!repeat)u.stats.casts++;
    else u.stats.recasts++;
    if(!repeat||targets.length)u.stats.attacks++;
    let n=0;
    for(const e of targets){
      const loss=dm(u.unit,e.a,opt.power??1);
      u.stats.skillDamage+=Math.min(e.hp,loss);e.hp-=loss;
      if(e.hp>0){problem('非秒杀','需要额外伤害或控制，模型不作通过判定');continue;}
      e.gone=true;n++;u.stats.kills++;
      kills.push({id:e.i+1,name:e.a.enemy.name,at:toSec(tick),by:u.unit.name,index:u.i});
    }
    if(!repeat&&!n)problem('空放',u.unit.name);
    if(!repeat&&n&&u.unit.name==='缄默德克萨斯')u.repeat=tick+frames(opt.recastLag??.2);
  }
  for(;tick<=frames(c.events.at(-1).time+180);tick++){
    if(tick&&tick%hz===0)dp=Math.min(cfg.maxCost,dp+1);
    if(active&&tick===active.end){
      const {unit,paid,i,pad,stats}=active,refund=Math.floor(unit.refund*paid);
      const end=tick+frames(unit.cooldown);
      ready.set(unit.id,end);dp=Math.min(cfg.maxCost,dp+refund);stats.duration=toSec(tick-active.at);
      actions.push({action:'retreat',index:i,name:unit.name,cell:pad.cell,at:toSec(tick),refund,dp,readyAt:toSec(end),kills:kills.length});
      active=null;
    }
    if(commands[idx]&&tick>=commands[idx].at){
      const a=commands[idx],{unit,pad,at,i}=a,old=slots.get(unit.id),pass=(old?.pass??0)+1,cost=amount(unit,pass-1);
      if(active||at<start){problem('站位重叠',pad.cell);break;}
      if((ready.get(unit.id)??0)>tick){problem('冷却未好',unit.name);break;}
      if(dp<cost){problem('费用不足',unit.name);break;}
      const action=old?'redeploy':'deploy',step={n:i+1,operatorId:unit.id,name:unit.name,cell:pad.cell,row:pad.row,col:pad.col,
        facing:a.a.facing,action,at:toSec(tick),dp,cost,pass,elite:2,level:unit.level,skill:unit.skill,skillId:unit.skillId,skillName:unit.skillName,
        skillType:unit.skillType,skillLevel:10,module:unit.module,gear:unit.gear,trust:true,potential:1};
      const more=old?{cooldown:unit.cooldown,waited:toSec(tick-old.end),from:old.pad.cell}:{};
      steps.push({...step,...more});
      actions.push({action,index:i,name:unit.name,cell:pad.cell,facing:a.a.facing,at:step.at,dp,cost,pass,kills:kills.length,...more});
      dp-=cost;spent+=cost;peak=1;idx++;start=a.end;
      a.stats={name:unit.name,cell:pad.cell,job:unit.job,stars:unit.stars,fast:true,noBasicTrait:false,
        basics:0,casts:0,recasts:0,attacks:0,skillDamage:0,otherDamage:0,kills:0,duration:0};
      stints.push(a.stats);a.pass=pass;a.paid=cost;active=a;slots.set(unit.id,a);
    }
    for(const e of targets)if(e.spawn===tick)live.push(e);
    for(const e of live){
      if(e.gone||tick===e.spawn)continue;
      if(e.wait>0){e.wait--;continue;}
      e.step+=e.speed;
      while(e.step>=1-1e-8&&e.k<e.a.path.length-1){
        e.step=Math.max(0,e.step-1);e.k++;
        if(e.a.waits[e.k]){e.wait=frames(e.a.waits[e.k]);e.step=0;break;}
      }
      const a=e.a.path[e.k],b=e.a.path[e.k+1]??a;
      e.x=a.col+e.step*(b.col-a.col);e.y=a.row+e.step*(b.row-a.row);
      if(e.a.path.length-1-e.k-e.step<=(opt.exit??.35)){e.gone=true;leaks++;problem('漏怪',e.i+1);}
    }
    if(active){
      const a=active;
      if(tick===a.at||tick===a.hit){
        for(const e of live)if(!e.gone&&(e.x-a.pad.col)**2+(e.y-a.pad.row)**2<=.7071**2){
          if(!e.contact){e.contact=true;blocks++;}
        }
      }
      if(tick===a.hit)burst(a);
      if(a.repeat===tick)burst(a,true);
      if(tick>=a.hit){
        for(const e of live)if(!e.gone&&inReach(e,a)){
          if((e.x-a.pad.col)**2+(e.y-a.pad.row)**2<=.7071**2){
            blocks++;damage++;problem('有存活敌人可接敌','拒绝认证无伤');break;
          }
          basic++;a.stats.basics++;problem('普攻风险','拒绝认证禁普攻');break;
        }
      }
    }
    if(fail.length||kills.length===targets.length)break;
  }
  if(active)active.stats.duration=toSec(tick-active.at);
  const time=toSec(tick),total=targets.length,people=[...slots.keys()].length;
  const done=kills.length===total&&idx===commands.length&&!fail.length&&spent<=(q.maxCost??999)&&
    commands.every(a=>a.stats?.casts===1)&&steps.at(-1)?.at<=(q.finishBy??600)&&!basic&&!damage&&
    people>=(q.minOperators??1)&&people<=r.limit&&r.required.every(n=>steps.some(s=>s.name===n))&&
    steps.length-people>=(q.minRedeploys??0)&&steps.length-people<=(q.maxRedeploys??35)&&
    (!q.requireMove||actions.some(a=>a.action==='redeploy'&&a.cell!==a.from))&&(!q.noRetreat||!actions.some(a=>a.action==='retreat'));
  const measured={complete:!!done,stints,peak,inputs:actions,actions:actions.length,time,nonDeploymentActions:actions.filter(a=>a.action==='retreat').length,
    damageEvents:damage,avoided:0,heals:0,externalKills:0,blocks,rolls:0,noRng:true};
  const style=styleReport(q,measured);
  const eligible=!!done&&style.ok;
  return {eligible,perfect:eligible,steps,actions,spent,time,total,used:people,kills:kills.length,leaks,
    casualties:[],remaining:total-kills.length-leaks,units:stints,peakSlots:peak,damageEvents:damage,style,fail,
    results:opt.trace?kills:undefined};
}

// Phalanx S1 is modeled only on all-melee routes. The caster does not
// attack between activations. During S1 the ordinary attack mechanism is
// active, so an "all normal attacks forbidden" request still fails.
export function runWard(g,plan,opt={}){
  const {q,r,pads,pool,c}=g,foes=windows(g,opt),cfg=c.s.options;
  const intervals=[],steps=[],actions=[],stints=[],fail=[],taken=new Set(),names=new Set();
  let at=-1,spent=0,last=0,dp=cfg.initialCost;
  for(const [i,a] of plan.entries()){
    const o=pool.find(x=>x.name===a.name),pad=pads.find(t=>t.cell===a.cell);
    ensure(o?.noBasicTrait&&pad?.zones.has(o.name)&&!taken.has(a.cell)&&!names.has(a.name),'阵法术师或地块不可用');
    ensure(!a.skillId||a.skillId===o.skillId,'阵法术师仅实现一技能');
    ensure(Object.keys(a).every(k=>['name','cell','facing','earliest','skillId','casts'].includes(k))&&['N','S','E','W'].includes(a.facing),'无A组操作字段无效');
    const start=timing(a.earliest??0);
    ensure(start>=0&&start>=at+.5,'部署顺序不符');
    dp=Math.min(cfg.maxCost,dp+Math.floor(start/cfg.costIncreaseTime)-last);last=Math.floor(start/cfg.costIncreaseTime);
    ensure(dp>=o.cost,'费用不足');
    steps.push({n:i+1,operatorId:o.id,name:o.name,cell:a.cell,row:pad.row,col:pad.col,facing:a.facing,action:'deploy',
      at:start,dp,cost:o.cost,elite:2,level:o.level,skill:o.skill,skillId:o.skillId,skillName:o.skillName,skillType:o.skillType,
      skillLevel:10,module:null,gear:'none',trust:true,potential:1});
    taken.add(a.cell);names.add(o.name);dp-=o.cost;spent+=o.cost;at=start;
    actions.push({action:'deploy',name:o.name,at:start,index:i,cell:a.cell,facing:a.facing,cost:o.cost});
    const stats={name:o.name,job:o.job,stars:o.stars,cell:a.cell,fast:false,noBasicTrait:true,
      casts:0,kills:0,attacks:0,basics:0,otherDamage:0,skillDamage:0,duration:0};
    stints.push(stats);
    let ready=start+o.sp-o.initial;
    ensure(Array.isArray(a.casts)&&a.casts.length>0,'无A组需要明确开技时刻');
    for(const b of a.casts){
      ensure((b.after??'start')==='start'&&Number.isFinite(b.at)&&b.at+(opt.shift??0)>=ready-1e-6&&b.stop==null,'无效开技时间或技力不足');
      const begin=timing(b.at)+(opt.shift??0);
      if(begin<ready-1e-6){fail.push({at:begin,kind:'技力不足'});break;}
      const end=begin+o.duration;
      actions.push({action:'skill',index:i,name:o.name,at:begin,cell:a.cell,skill:o.skillName,until:end});
      intervals.push({o,stats,begin,end,zone:pad.zones.get(o.name),pad});
      ready=end+o.sp;stats.casts++;
    }
  }
  actions.sort((a,b)=>a.at-b.at);
  const left=new Set(foes),shots=[],killed=[],hz=opt.hz??30;
  // At a ready instant without a target, wait until a unit enters the
  // attack mask. The next cast cannot shorten an active attack interval.
  let time=0;
  const cutoff=Math.max(...foes.map(x=>x.exit))+2;
  const firstContact=intervals.map(o=>({...o,ready:o.begin+(opt.startLag??.1)}));
  for(let tick=0;tick<=Math.ceil(cutoff*hz)&&left.size;tick++){
    const t=tick/hz;time=rounded(t);
    const leaked=[...left].find(e=>e.exit<t-1e-6);
    if(leaked){fail.push({at:time,kind:'漏怪',detail:leaked.i+1});break;}
    for(const k of firstContact){
      if(t<k.ready-1e-6||t>=k.end-1e-6)continue;
      const targets=[];
      for(const e of left)if(inside(e,t,k.zone,opt.radius??.5))targets.push(e);
      if(!targets.length)continue;
      k.stats.attacks++;k.stats.basics++;
      shots.push({at:t+(opt.wind??.45),targets,k});
      k.ready=t+timing(k.o.interval*(opt.slow??1));
    }
    while(shots[0]?.at<=t+1e-6){
      const {k,targets}=shots.shift();
      for(const e of targets){
        if(!left.has(e))continue;
        const hit=Math.min(e.hp,dm(k.o,e.a,opt.power??1));
        k.stats.skillDamage+=hit;e.hp-=hit;
        if(e.hp<=1e-5){
          k.stats.kills++;left.delete(e);killed.push({id:e.i+1,at:time,by:k.o.name});
        }
      }
    }
  }
  for(const [i,unit] of stints.entries())unit.duration=rounded(time-steps[i].at);
  const complete=!left.size&&!fail.length&&actions.at(-1)?.at<=time&&spent<=(q.maxCost??999)&&steps.at(-1)?.at<=(q.finishBy??600)&&
    r.required.every(n=>names.has(n))&&names.size>=(q.minOperators??1)&&names.size<=r.limit&&names.size<=cfg.characterLimit&&
    !q.requireMove&&!q.minRedeploys;
  const record={complete:!!complete,stints,peak:steps.length,inputs:actions,actions:actions.length,time,nonDeploymentActions:actions.length-steps.length,
    damageEvents:0,avoided:0,heals:0,externalKills:0,blocks:0,rolls:0,noRng:true};
  const style=styleReport(q,record),eligible=style.ok;
  return {eligible,perfect:eligible,steps,actions,spent,time,total:foes.length,used:names.size,kills:killed.length,
    leaks:fail.filter(a=>a.kind==='漏怪').length,casualties:[],remaining:left.size,units:stints,peakSlots:steps.length,damageEvents:0,style,fail,
    results:opt.trace?killed:undefined};
}
function arrangements(list,n){
  if(n===0)return [[]];
  return list.flatMap(a=>arrangements(list.filter(x=>x!==a),n-1).map(xs=>[a,...xs]));
}
export function wardSearch(g,{budget=1000,limit=12}={}){
  const {c,r,pool,pads,q}=g,ss=c.s;
  const schedules=[],metrics={visited:0,generated:0,terminal:0,completed:0,eligible:0,rendered:0};
  const reach=windows(g),targets=[];
  for(const o of pool)for(const pad of pads){
    const zone=pad.zones.get(o.name);if(!zone)continue;
    const times=[];
    for(const e of reach){
      const v=[];
      for(let j=Math.ceil(e.time);j<e.exit;j++)if(inside(e,j,zone))v.push(j);
      if(v.length)times.push([e.i,v[0],v.at(-1),v.length]);
    }
    const weight=times.reduce((s,a)=>s+a[3],0);
    targets.push({o,pad,times,weight});
  }
  const cutoff=Math.max(...reach.map(e=>e.exit));
  const batches=[];
  for(let n=Math.max(1,q.minOperators??1);n<=Math.min(r.limit,r.slots,r.cells,pool.length,pads.length);n++){
    for(const team of arrangements(pool,n)){
      if(!r.required.every(k=>team.some(o=>o.name===k)))continue;
      let beam=[{scores:new Array(reach.length).fill(0),used:[],rank:0}];
      for(const o of team){
        const next=[];
        for(const parent of beam)for(const item of targets.filter(a=>a.o===o)){
          if(parent.used.some(k=>k.pad===item.pad))continue;
          const scores=parent.scores.slice();
          for(const [i,a,b,len] of item.times)scores[i]+=len;
          const rank=scores.reduce((v,k)=>v+Math.min(22,k)+Math.min(8,k)*3,0);
          next.push({scores,rank,used:[...parent.used,item]});
        }
        beam=next.sort((a,b)=>b.rank-a.rank).slice(0,30);
      }
      for(const partial of beam){
        if(partial.scores.some(v=>v===0))continue;
        let spent=0;
        const planned=partial.used.map(({o,pad,times})=>{
          spent+=o.cost;
          const earliest=Math.max(0,(spent-ss.options.initialCost)*ss.options.costIncreaseTime);
          const starts=times.map(t=>t[1]);
          return {o,pad,earliest,ready:earliest+o.sp-o.initial,starts};
        });
        if(planned.some(a=>a.ready>=cutoff))continue;
        const useful=partial.used[0].times.find(t=>t[0]===0);
        if(!useful||planned[0].ready>useful[2])continue;
        batches.push(planned);
      }
    }
  }
  const seen=new Set();
  for(let attempt=0;attempt<28&&metrics.visited<budget;attempt++){
    for(const batch of batches){
      if(metrics.visited>=budget||schedules.length>=limit)break;
      const plan=batch.map(({o,pad,earliest,ready,starts},i)=>{
        let t=ready+(attempt===0?0:i===0?attempt%6:Math.floor((attempt*7+3*i)%17));
        const casts=[];
        while(t<cutoff-1){
          const hit=starts.find(s=>s>=t&&s<=t+o.duration+3);
          if(attempt%4===3&&hit!=null&&hit-t>7)t=hit-2;
          casts.push({after:'start',at:t});t+=o.duration+o.sp+Math.floor(attempt/9);
        }
        return {name:o.name,cell:pad.cell,facing:'W',earliest,casts,skillId:o.skillId};
      });
      const key=JSON.stringify(plan);if(seen.has(key))continue;seen.add(key);metrics.visited++;
      for(let k=0;k<5;k++){
        const z=runWard(g,plan,{hz:10});metrics.generated++;
        if(z.eligible){schedules.push(plan);metrics.terminal++;metrics.completed++;break;}
        if(z.remaining||z.fail.length)break;
        let removed=false;
        for(const step of plan)if(step.casts.length>1&&step.casts.at(-1).at>z.time){step.casts.pop();removed=true;}
        if(!removed)break;
      }
    }
    if(schedules.length>=limit)break;
  }
  return {schedules,metrics};
}

// A test battery with fixed controls and a separate timing perturbation grid.
export function testCases(g){
  const ward=g.kind==='phalanx';
  const checks=[
    ['基准',{}],['两倍步频',{hz:60}],['原始出怪时间',{raw:true}],['敌速 +1%',{speed:1.01}],
    ['敌速 -1%',{speed:.99}],['伤害 -3%',{power:.97}],['敌人生命 +3%',{hp:1.03}],
    ['判定边界 0.45',{radius:.45}],['判定边界 0.60',{radius:.6}],
    ...(ward?[['前摇延后',{wind:.63}],['间隔 +5%',{slow:1.05}],['开技晚 1 秒',{shift:1}]]:
      [['落地效果延后 3 帧',{lag:.1}],['落地效果延后 6 帧',{lag:.2}],['撤退晚 3 帧',{retreat:.1}],
       ['提前 3 帧',{shift:-.1}],['整体晚 3 帧',{shift:.1}]])
  ];
  const grid=[];
  if(ward){
    for(const raw of [false,true])for(const speed of [.99,1,1.01])for(const shift of [0,.5,1])for(const wind of [.42,.6])grid.push({raw,speed,shift,wind});
  }else{
    for(const radius of [.45,.5,.6])for(const lag of [0,.1,.2])for(const shift of [-.1,0,.1])for(const retreat of [0,.1])grid.push({radius,lag,shift,retreat});
  }
  return {checks,grid};
}
const simSpecial=(g,p,opt)=>g.kind==='phalanx'?runWard(g,p,opt):runDrop(g,p,opt);
export function validateSpecial(g,plan){
  const main=simSpecial(g,plan,{trace:true}),matrix=testCases(g);
  const calc=([name,settings])=>{
    const a=simSpecial(g,plan,settings);
    return {name,settings,ok:a.eligible,kills:a.kills,leaks:a.leaks,first:a.fail[0]??null};
  };
  const checks=matrix.checks.map(calc),cases=matrix.grid.map((o,i)=>calc(['时序 '+(i+1),o]));
  const held=checks.filter(x=>x.ok).length,grid={held:cases.filter(x=>x.ok).length,total:cases.length,cases};
  return {model:STYLE_MODEL,engine:g.kind,main,plan,eligible:main.eligible,checks,held,grid,minimum:main.damageEvents?0:1,
    allPassed:main.eligible&&held===checks.length&&grid.held===grid.total,manualActions:main.actions.filter(a=>!['deploy','redeploy'].includes(a.action)).length};
}
function grade(g,x){
  const a=x.main,m=a.style.facts;
  const peak=Math.max(0,...a.units.map(v=>v.kills));
  const heat=a.units.filter(u=>u.kills>0).length;
  const tidy=10*x.grid.held/x.grid.total+4*x.held/x.checks.length;
  const objective=g.q.objective;
  if(objective==='few_actions')return -1000*m.actions+tidy;
  if(objective==='fast_clear')return -1000*a.time+tidy;
  if(objective==='low_stars')return -1000*m.stars+tidy;
  if(g.q.prefer==='few')return -1000*a.used+tidy;
  if(g.q.prefer==='safe')return 100*tidy-m.actions;
  return 1.5*peak+tidy+Math.min(7,heat)-m.people-.15*m.actions;
}
function safeWindow(g,src){
  const p=structuredClone(src),shift=(j,dt)=>{
    const a=p[j];a.earliest=rounded(a.earliest+dt);
    if(a.retreatAt!=null)a.retreatAt=rounded(a.retreatAt+dt);
  };
  for(let i=0;i<p.length;i++){
    let high=0,low=0;
    const ok=t=>{shift(i,t);let good;try{good=runDrop(g,p).eligible;}catch{good=false;}shift(i,-t);return good;};
    for(let v=.2;v<=2.01&&ok(v);v+=.2)high=v;
    for(let v=-.2;v>=-2.01&&ok(v);v-=.2)low=v;
    const adjust=timing((low+high)/2);
    if(Math.abs(adjust)>.05&&ok(adjust))shift(i,adjust);
  }
  return p;
}
export function searchSpecial(g,{budget=8000,finalists=12,solutions=1,gate}={}){
  const ward=g.kind==='phalanx',limit=Math.max(16,Math.min(250,finalists*6));
  const {schedules,metrics}=ward?wardSearch(g,{budget,limit}):eventSearch(g,{budget,limit,step:3});
  let verified=0;
  const rough=schedules.map(p=>{
    const z=simSpecial(g,p,{});
    if(!z.eligible||gate&&!gate(z,p))return null;
    const n=ward?[{raw:true},{wind:.6},{shift:.35}]:[{raw:true},{shift:-.15},{lag:.2},{radius:.45},{radius:.60}];
    const rating=n.reduce((v,o)=>v+Number(simSpecial(g,p,o).eligible),0)+Math.max(...z.units.map(x=>x.kills))*.1-z.actions.length*.012;
    metrics.eligible++;
    return {p,rating,people:z.style.facts.people};
  }).filter(Boolean).sort((a,b)=>(g.q.prefer==='show'?a.people-b.people:0)||b.rating-a.rating);
  const result=[],seen=new Set();
  const add=p=>{
    const key=JSON.stringify(p);if(seen.has(key))return;
    seen.add(key);const v=validateSpecial(g,p);verified++;
    if(v.eligible&&(!gate||gate(v.main,p)))result.push(v);
  };
  for(const {p} of rough.slice(0,finalists)){
    add(p);
    if(!ward)add(safeWindow(g,p));
  }
  result.sort((a,b)=>(g.q.prefer==='show'&&!g.q.objective?a.main.used-b.main.used:0)||grade(g,b)-grade(g,a));
  return {results:result.slice(0,solutions),search:{...metrics,screened:metrics.visited,checked:verified,
    stressRuns:verified*(testCases(g).checks.length+testCases(g).grid.length),libraryAttempts:0,cacheHit:false}};
}
