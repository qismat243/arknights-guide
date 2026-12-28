import {usingStyles,rulesFor} from '../styles/rules.js';
// Shortlists for a no-damage relay. Use real route coverage and wave timing.
// Kept pure so the same algorithm runs in the browser worker and the CLI.
export function* relayLayouts(ctx,pool,q,choices,limit){
  const {s,events}=ctx;
  const rule=usingStyles(q)?rulesFor(q):null;
  const singleTile=rule?.cells===1;
  const max=Math.min(q.maxOperators,12,pool.length);
  const min=Math.max(q.minOperators,q.required.length);
  if(min>max)return;
  const available=pool.filter(o=>min!==max||q.required.length!==min||q.required.includes(o.name));
  const ranked=[...available].sort((a,b)=>b.stats.atk/b.stats.interval-a.stats.atk/a.stats.interval);
  const starters=ranked.filter(o=>o.stats.cost<=s.options.initialCost+Math.floor(events[0].time)+3);
  const timed=ranked.filter(o=>['阿米娅','白金','炎熔','安德切尔','远山','夜烟'].includes(o.name)&&
    o.skill?.type==='MANUAL'&&o.skill.duration>0&&Object.keys(o.skill.params).every(k=>['atk','attack_speed'].includes(k)));
  const required=available.filter(o=>q.required.includes(o.name));
  const menus=new Map(),baseMenus=new Map(),last=events.at(-1).time;
  // Position of an enemy when it crosses each square, before blocking.
  const travel=events.map(({time,path,waits,enemy})=>{
    let at=time;
    return path.slice(0,-1).map((p,i)=>{
      const interval=(p.distance??1)/(s.options.moveMultiplier*enemy.moveSpeed)+(waits[i]??0);
      const x={id:p.id,at:at+interval/2,interval};at+=interval;return x;
    });
  }).flat();
  const menu=(op,from,to)=>{
    const key=op.name+'@'+from+'-'+to;
    if(!menus.has(key)){
      if(!baseMenus.has(op.name))baseMenus.set(op.name,choices(ctx,op).filter(x=>{
        if(!rule?.onlyCells.length)return true;
        const v=String.fromCharCode(65+x.action.col)+(s.grid.length-x.action.row);
        return rule.onlyCells.includes(v);
      }));
      const ranged=baseMenus.get(op.name),weights=new Float64Array(s.grid.length*s.grid[0].length);
      for(const event of travel)if(event.at>=from&&event.at<=to)weights[event.id]+=event.interval;
      const score=x=>x.cells.reduce((v,k)=>v+weights[k],0)+x.rating;
      menus.set(key,ranged.map(x=>({x,score:score(x)})).sort((a,b)=>b.score-a.score).map(r=>r.x));
    }
    return menus.get(key);
  };
  const sortNames=(p,names)=>[...new Set([...names.map(name=>p.find(x=>x.name===name)).filter(Boolean),...p])];
  const first=sortNames(starters,['克洛丝','白金','能天使','安德切尔']);
  const middle=sortNames(timed,['阿米娅','白金','炎熔','夜烟']);
  const finish=sortNames(ranked,['能天使','艾雅法拉','蓝毒','阿米娅','史都华德']);
  const use=(list,offset,exclude)=>{
    const allowed=list.filter(x=>!exclude.includes(x));
    return allowed[offset%allowed.length];
  };
  const counts=[...new Set([3,2,4,min,max])].filter(x=>x>=min&&x<=max);
  const gap=[2,1,3],seen=new Set();
  // Let the starter return after a different operator has held the lane.
  // The first exit must be early enough to leave one full respawn period.
  function* returnLayouts(target){
    const fastFirst=sortNames(available,['能天使','蓝毒','白金','艾雅法拉','阿米娅','克洛丝','安德切尔']);
    const reserve=sortNames(ranked,['艾雅法拉','能天使','阿米娅','蓝毒','白金','远山','炎熔']);
    const fixed=required.length===2&&max===2;
    const starters=fixed?required:fastFirst;
    const allowedStart=o=>o.stats.cost<=s.options.initialCost+events[0].time+10;
    const pairs=[];
    for(let k=0;k<Math.min(reserve.length,9);k++)for(const a of starters){
      if(!allowedStart(a))continue;
      const b=(fixed?required:reserve).filter(o=>o!==a)[k];
      if(!b||!required.every(o=>o===a||o===b))continue;
      pairs.push([a,b]);
    }
    const unique=new Set();
    for(let attempt=0;attempt<target*12+64&&pairs.length;attempt++){
      const variant=attempt%8,[a,b]=pairs[Math.floor(attempt/8)%pairs.length],round=Math.floor(attempt/8/pairs.length);
      const avail=last-a.respawnTime;
      if(avail<5)continue;
      const offset=[.63,.45,.75,.33,.55,.72,.50,.40][variant];
      const leave=Math.max(6,Math.round(avail*offset));
      const swap=leave+1+variant%2;
      const again=leave+a.respawnTime+[2,3,1,4,3,2,2,5][variant]+round%3;
      if(again>q.finishBy||again>last+6||again<swap+15)continue;
      const initial=menu(a,0,leave),lastMenu=menu(a,again,last+28);
      const hold=menu(b,swap,again);
      if(!initial.length||!hold.length||!lastMenu.length)continue;
      const best=initial[(Math.floor(variant/4)+round)%Math.min(5,initial.length)];
      const end=lastMenu.filter(o=>singleTile?o.loc===best.loc:o.loc!==best.loc);
      if(!end.length)continue;
      const middle=singleTile?hold.filter(o=>o.loc===best.loc):hold;
      if(!middle.length)continue;
      const second=middle[(Math.floor(variant/3)+Math.floor(round/2))%Math.min(6,middle.length)];
      const ending=end[((variant%2)+Math.floor(round/3))%Math.min(5,end.length)];
      const mid={...second.action,earliest:swap,retreatAt:again-1};
      if(timed.includes(b)){
        const full=swap+Math.max(0,b.skill.sp-b.skill.initial-b.initialBoost);
        const skillAt=Math.max(Math.ceil(full+2),Math.round(again-1-b.skill.duration*.75)-variant);
        if(skillAt<again-5)mid.skillAt=skillAt;
      }
      const plan=[{...best.action,earliest:0,retreatAt:leave},mid,{...ending.action,earliest:again}];
      const key=JSON.stringify(plan);if(unique.has(key))continue;
      unique.add(key);yield plan;
      if(unique.size>=target)return;
    }
  }
  const mustReturn=q.requireMove||q.minRedeploys>0;
  if(min<=2&&max>=2&&(q.maxRedeploys??1)>=1&&(q.minRedeploys??0)<=1){
    const reserve=mustReturn?limit:Math.floor(limit*.2);
    if(reserve>0)for(const plan of returnLayouts(reserve)){seen.add(JSON.stringify(plan));yield plan;}
  }
  if(mustReturn)return;
  // Pull transition points towards the larger gaps between spawn clusters.
  const gaps=events.slice(1).map((e,i)=>({at:Math.floor((e.time+events[i].time)*.5),width:e.time-events[i].time}));
  const choicesAt=(k,n,j)=>{
    const center=last*k/n,near=gaps.filter(x=>Math.abs(x.at-center)<=Math.max(15,last*.2))
      .sort((a,b)=>b.width-a.width||Math.abs(a.at-center)-Math.abs(b.at-center));
    const around=[near[0]?.at,Math.round(center),Math.round(center+(k/n-.5)*last*.5),near[1]?.at];
    return Math.max(5,around[j%4]??Math.round(center));
  };
  for(let trial=0;trial<limit*5+20&&seen.size<limit;trial++)for(const n of counts){
    if(seen.size>=limit)return;
    const lineup=[];
    for(let k=0;k<n;k++){
      const must=required.filter(o=>!lineup.includes(o)),role=k===0?first:k===n-1?finish:middle;
      const priority=must.length===n-k?role.filter(o=>must.includes(o)):role;
      const offset=k===0?Math.floor(trial/12)%5:k===n-1?Math.floor(trial/8)%4:Math.floor(trial/4)%5;
      const op=use(priority,offset,lineup)??use(must,offset,lineup)??use(ranked,offset,lineup);
      if(!op)break;
      lineup.push(op);
    }
    if(lineup.length!==n||!required.every(o=>lineup.includes(o)))continue;
    const cut=Array.from({length:n-1},(_,k)=>choicesAt(k+1,n,trial%4));
    if(n===3&&trial%4===0)cut[1]=Math.round(last*.78);
    if(cut.some((v,i)=>v<=5||i&&v<cut[i-1]+6))continue;
    const plan=[];
    for(const [i,o] of lineup.entries()){
      const earliest=i?cut[i-1]+gap[Math.floor(trial/5)%3]:0;
      const until=cut[i]??last+25;
      const options=menu(o,earliest,until).filter(x=>!singleTile||!plan.length||
        x.action.row===plan[0].row&&x.action.col===plan[0].col);
      if(!options.length)break;
      const rank=(trial<12?0:Math.floor(trial/(i+1)))%Math.min(options.length,6);
      const pick=options[rank];
      const step={...pick.action,earliest};
      if(cut[i]!=null)step.retreatAt=cut[i];
      if(timed.includes(o)){
        const full=Math.max(earliest,(o.stats.cost-s.options.initialCost)*s.options.costIncreaseTime)+
          Math.max(0,o.skill.sp-o.skill.initial-o.initialBoost);
        const target=Math.max(Math.ceil(full+2),Math.round(until-o.skill.duration*.75)+(trial%5-2)*2);
        if(target<until-4&&target<last+5)step.skillAt=target;
      }
      plan.push(step);
    }
    if(plan.length!==n)continue;
    const key=JSON.stringify(plan);
    if(seen.has(key))continue;
    seen.add(key);yield plan;
  }
}

// Time-dependent positions for ordinary multi-operator play. Start with a
// legal static skeleton, then give one or more operators two separate jobs.
// Score the lanes by time spent by hostile units near each tile, using route
// waits. The simulation (not this scheduling heuristic) decides feasibility.
export function* maneuverLayouts(ctx,ops,q,choices,initial,budget){
  const {s,events}=ctx,horizon=events.at(-1).time;
  const cap=Math.min(q.maxOperators,s.options.characterLimit);
  const lo=Math.max(1,q.minRedeploys??0),hi=Math.min(q.maxRedeploys??35,cap,3);
  const cache=new Map(),byName=new Map(ops.map(o=>[o.name,o]));
  const demand=events.flatMap(({path,time,waits,enemy})=>{
    let at=time;
    return path.slice(0,-1).map((p,i)=>{
      const width=(p.distance??1)/(s.options.moveMultiplier*enemy.moveSpeed)+(waits[i]??0);
      const item={pos:p.id,mid:at+width/2,air:enemy.flying,width};at+=width;return item;
    });
  });
  const options=(op,from,to)=>{
    const key=op.name+'@'+Math.round(from/4)+','+Math.round(to/4);
    if(!cache.has(key)){
      if(!cache.has(op.name))cache.set(op.name,choices(ctx,op));
      const heat=new Float64Array(s.grid.length*s.grid[0].length);
      for(const d of demand)if(d.mid>=from&&d.mid<to&&(!d.air||op.antiAir))heat[d.pos]+=d.width;
      cache.set(key,cache.get(op.name).map(o=>({o,score:o.cells.reduce((v,i)=>v+heat[i],0)+
        o.hold+o.rating+(op.stats.block?1.25*heat[o.loc]:0)})).sort((a,b)=>b.score-a.score).map(v=>v.o));
    }
    return cache.get(key);
  };
  const manual=(op,begin,end)=>{
    if(!['安德切尔','炎熔','阿米娅','白金','夜烟','远山'].includes(op.name)||!op.skill?.duration)return {};
    const first=begin+Math.max(0,op.skill.sp-op.skill.initial-op.initialBoost)+1;
    const time=Math.ceil(Math.max(first,end-op.skill.duration*.8));
    return time<end-4?{skillAt:time}:{};
  };
  const seen=new Set(),free=!q.minRedeploys&&!q.requireMove;
  // Round-robin among team sizes. A moving operator must have left the
  // field long enough to be ready for the last wave. Never duplicate a
  // nonmoving teammate or move the same operator twice in a single pass.
  const skeletons=initial.filter(p=>p.length>=lo&&p.length<=cap);
  if(!skeletons.length||hi<lo){
    if(free)yield* initial.slice(0,budget);
    return;
  }
  for(let trial=0;trial<budget*9&&seen.size<budget;trial++){
    const source=skeletons[Math.floor(trial/3)%skeletons.length];
    const turn=trial%3+3*Math.floor(trial/3/skeletons.length);
    const m=lo+(Math.floor(trial/5)%Math.max(1,Math.min(hi,source.length)-lo+1));
    const next=source.map(x=>({...x})),back=[],deps=new Set();
    let spend=-s.options.initialCost;
    for(const a of next){
      const op=byName.get(a.name);
      spend+=op.stats.cost;
      const arrive=Math.max(0,spend*s.options.costIncreaseTime);
      if(back.length>=m||op.kind==='medic'||!op.respawnTime)continue;
      const space=horizon-op.respawnTime-arrive;
      if(space<9)continue;
      const leave=Math.ceil(arrive+space*[.55,.75,.4,.6,.84,.33][turn%6]);
      const again=leave+op.respawnTime+2;
      if(again>q.finishBy)continue;
      const blocked=new Set(next.filter(p=>p!==a).map(p=>p.col+','+p.row));
      const legal=p=>!blocked.has(p.action.col+','+p.action.row)&&!deps.has(p.action.col+','+p.action.row);
      const start=options(op,arrive,leave).filter(legal);
      const useOld=turn%3===1;
      const first=useOld?a:start[Math.floor(turn/2)%Math.min(4,start.length)]?.action;
      if(!first)continue;
      const end=options(op,again,horizon+30).filter(o=>legal(o)&&!(first.col===o.action.col&&first.row===o.action.row));
      if(!end.length)continue;
      const old=end.find(o=>o.action.col===a.col&&o.action.row===a.row&&a.facing===o.action.facing);
      const target=turn%3===0&&old?old.action:end[(turn+Math.floor(trial/10))%Math.min(5,end.length)].action;
      Object.assign(a,first,{retreatAt:leave},manual(op,arrive,leave));
      back.push({...target,earliest:again,...manual(op,again,horizon+9)});
      deps.add(target.col+','+target.row);
    }
    if(back.length<m)continue;
    // Insert each return as soon as its requested time permits. The
    // subsequent DP and slot checks may delay the actual deployment.
    let time=0,balance=s.options.initialCost;
    const schedule=next.map(p=>{
      const cost=byName.get(p.name).stats.cost;time=Math.max(time,(cost-balance)*s.options.costIncreaseTime);
      balance-=cost;
      return {p,at:time};
    });
    for(const p of back)schedule.push({p,at:p.earliest});
    const plan=schedule.sort((a,b)=>a.at-b.at).map(x=>x.p);
    const key=JSON.stringify(plan);
    if(!seen.has(key)){seen.add(key);yield plan;}
    if(free&&trial%4===0&&seen.size<budget){seen.add(JSON.stringify(source));yield source;}
  }
}
