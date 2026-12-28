// Build independent lane defences before global search. Input is limited
// to walkable paths, deadlines, attack ranges, stats and hard requirements.
// No level name, saved step, party or operator name is used to score a tile.
export function laneOpeners(ctx,menu,q,limit,seed=713){
  const {s,events}=ctx,initial=s.options.initialCost;
  const rare=q.challenge==='single_core';
  const maxSize=Math.min(q.maxOperators,s.options.characterLimit,menu.length,q.maxActions??99,q.maxSlots??99);
  const minSize=Math.max(q.minOperators,q.required.length);
  if(maxSize<2||maxSize<minSize||!limit)return [];
  const sum=a=>a.reduce((l,r)=>l+r,0);
  const sort=(a,b)=>b.weight-a.weight;
  const unitCost=v=>v.o.stats.cost;
  const grade=(o,role)=>{
    const {hp,atk,cost,block,interval,def,arts}=o.stats;
    const skill=o.skill,effect=skill?.type==='AUTO'?skill.params:{},multi=o.kind.startsWith('multi'),medic=o.kind==='medic';
    const dps=atk/interval*(1+(effect.times?((effect.atk_scale??1)*effect.times-1)/(skill.sp+1):0))*(multi?1.6:1);
    const toughness=hp/10+def,effort=cost*5;
    const points={
      speed:dps*1.6+o.rarity*12-cost*14,
      arts:dps+(arts?125:0)+(o.kind.startsWith('splash')?135:0)-effort,
      bruiser:dps+toughness*.35+block*96-effort,
      block:toughness+block*55+(o.kind==='food'?450:0)+dps*.28-effort,
      healer:atk/interval*3+(o.healCount===3?135:0)+hp*.03-cost*2,
      mage:dps+atk*.35+(o.kind.startsWith('splash')?300:0)-effort,
      cheap:dps*.55+block*45-cost*18+(o.kind==='charge'?90:0),
      cross:dps*1.35+block*75-effort
    };
    return points[role]??dps+o.rarity*32+block*40-effort;
  };
  const roleFits={
    charge:o=>o.kind==='charge',speed:o=>o.profession==='SNIPER'&&!o.kind.startsWith('splash'),
    arts:o=>o.stats.arts,bruiser:o=>o.stats.block>=2&&o.profession==='WARRIOR',
    block:o=>o.stats.block>=2,healer:o=>o.kind==='medic',
    mage:o=>o.stats.arts||o.kind.startsWith('splash'),cheap:o=>o.stats.cost<=16&&o.kind!=='medic',
    cross:o=>o.kind.startsWith('lord')||o.kind.startsWith('multi')
  };
  const canUse=menu.filter(a=>a.options.length&&unitCost(a)<=s.options.maxCost);
  const available=canUse.filter(a=>a.o.kind!=='medic').sort((a,b)=>grade(b.o)-grade(a.o));
  if(!available.length)return [];
  const categories={};
  for(const [name,fn]of Object.entries(roleFits)){
    const list=canUse.filter(o=>fn(o.o)).sort((a,b)=>grade(b.o,name)-grade(a.o,name));
    if(list.length)categories[name]=list;
  }
  let state=seed>>>0;
  const rand=k=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*k)};
  const placed=new Set(canUse.filter(a=>a.o.position==='MELEE').flatMap(a=>a.options.map(o=>o.loc)));
  const byLane=new Map();
  const info=events.map((e,i)=>{
    const path=e.path,ids=path.map(p=>p.id),last=ids.slice(0,-1).reverse().find(x=>placed.has(x))??ids.at(-2);
    const time=e.time+Math.max(0,ids.length-1)/(Math.max(.1,e.enemy.moveSpeed)*s.options.moveMultiplier)+sum(Object.values(e.waits));
    const exit=ids.at(-1);
    const key=(e.enemy.flying||e.enemy.ghost?'air':'ground')+last;
    let group=byLane.get(key);
    if(!group)byLane.set(key,group={last,exit,order:time,ids:[],hp:0,ranged:0,special:e.enemy.flying||e.enemy.ghost,armor:0});
    group.ids.push(i);group.hp+=e.enemy.maxHp;group.order=Math.min(group.order,time);
    group.armor=Math.max(group.armor,e.enemy.def);
    if(e.enemy.radius>0)group.ranged++;
    return {ids,exit,enemy:e.enemy,time};
  });
  const lanes=[...byLane.values()].sort((a,b)=>a.order-b.order||b.ids.length-a.ids.length);
  const major=lanes.filter(v=>!v.special&&v.ids.length>=Math.min(3,Math.ceil(events.length/8)));
  if(!major.length)major.push(...lanes.filter(v=>!v.special));
  if(!major.length)major.push(...lanes);
  const timeIdx=[...info.keys()].sort((a,b)=>info[a].time-info[b].time).slice(0,5);
  const rich=major.slice().sort((a,b)=>b.hp-a.hp)[0];
  const sky=lanes.filter(a=>a.special).sort((a,b)=>b.hp-a.hp)[0];
  const second=major[1]??sky??major[0],first=major[0];
  const cached=new Map();
  const forbidden=q.onlyCells?.length?new Set(q.onlyCells):null;
  function options(v,lane,early,hold){
    const o=v.o,key=o.name+'_'+lane.last+'_'+!!lane.special+'_'+early+'_'+hold;
    if(cached.has(key))return cached.get(key);
    const near=s.grid[0].length;
    const candidates=[];
    for(const m of v.options){
      if(forbidden&&!forbidden.has(String.fromCharCode(65+m.action.col)+(s.grid.length-m.action.row)))continue;
      const cover=m.cells.includes(lane.last);
      const x=m.loc%near-lane.last%near,y=Math.floor(m.loc/near)-Math.floor(lane.last/near);
      let exposure=0,stops=0,around=0;
      for(const i of lane.ids){
        const p=info[i].ids;
        exposure+=m.vector[i];
        if(p.includes(m.loc))stops++;
        for(let j=Math.max(0,p.length-5);j<p.length-1;j++)if(m.cells.includes(p[j]))around++;
      }
      const n=lane.ids.length;
      let weight=(exposure*1.4+around*1.3)/n+Number(cover)*3-Math.hypot(x,y)*.32+m.rating*.4;
      if(o.stats.block&&!lane.special)weight+=stops/n*5+(m.loc===lane.last?(hold?6:2.3):0);
      if(early)weight+=sum(timeIdx.map(i=>m.vector[i]))*.18;
      if(hold&&o.kind!=='medic')weight+=Number(cover)*2;
      if(o.kind==='medic')weight=major.reduce((z,l)=>z+Number(m.cells.includes(l.last))*4,0)+weight*.35;
      candidates.push({m,weight});
    }
    candidates.sort(sort);cached.set(key,candidates);return candidates;
  }
  const lookup=new Map(canUse.map(a=>[a.o.name,a]));
  const recipes=[
    [['speed',first],['arts',second],['bruiser',second],['block',first],['healer',second],['healer',first],['mage',rich],['speed',sky??rich]],
    [['speed',first],['bruiser',first],['arts',second],['block',second],['healer',rich],['cross',second],['healer',second],['speed',first]],
    [['cheap',first],['bruiser',second],['healer',first],['arts',rich],['block',first],['speed',sky??first],['healer',second],['cross',second]],
    [['bruiser',first],['block',second],['healer',first],['arts',second],['speed',first],['mage',first],['healer',second],['cross',rich]],
    [['speed',first],['speed',second],['arts',first],['bruiser',first],['block',second],['mage',second],['healer',first],['healer',second]],
    [['bruiser',first],['arts',second],['healer',first],['bruiser',second],['healer',second],['speed',rich],['block',first],['cross',rich]],
    [['speed',first],['cross',second],['block',first],['mage',rich],['healer',rich],['bruiser',second],['arts',rich],['healer',second]],
    [['cheap',first],['speed',second],['healer',first],['block',first],['arts',second],['bruiser',second],['healer',second],['mage',rich]],
    [['charge',first],['bruiser',second],['healer',first],['speed',sky??first],['arts',rich],['block',first],['bruiser',second],['healer',second]]
  ];
  if(major.length>=3){
    const [a,b,c]=major;
    recipes.unshift([['speed',a],['bruiser',b],['arts',a],['block',c],['healer',b],['block',a],['mage',c],['cross',c],['healer',a]],
      [['bruiser',a],['cross',b],['healer',b],['speed',a],['arts',b],['block',c],['mage',c],['block',b],['healer',c]]);
  }
  const out=q.fieldKits&&!rare?sharedChokes(ctx,canUse,q,info,Math.ceil(limit*(maxSize<=3 ? .65 : .22))):[],seen=new Set(out.map(p=>p.map(a=>a.name+a.row+'/'+a.col+a.facing).join('/')));
  const sizes=[...new Set([maxSize,5,maxSize-1,4,6,3,7,8,9,10,11,12,2].filter(n=>n>=minSize&&n<=maxSize))];
  for(let j=0;j<Math.max(100,limit*5)&&out.length<limit;j++){
    const layout=recipes[j%recipes.length],units=[],occupied=new Set(),names=new Set();
    const n=sizes[Math.floor(j/recipes.length)%sizes.length];
    const round=Math.floor(j/(recipes.length*sizes.length));
    const must=q.required.map(n=>lookup.get(n));if(must.some(v=>!v))break;
    for(let k=0;k<n;k++){
      const [role,chosen]=layout[k]??['mage',major[k%major.length]];
      let lane=chosen;
      if(round&&rand(8)===0)lane=lanes[rand(lanes.length)];
      const unmet=must.filter(v=>!names.has(v.o.name));
      const available=v=>!names.has(v.o.name)&&(!rare||v.o.rarity!==6||!units.some(m=>m.op.rarity===6));
      const free=canUse.filter(available);
      let pool=unmet.length>=n-k?unmet:(categories[role]??[]).filter(available);
      if(!pool.length)pool=free.sort((a,b)=>grade(b.o,role)-grade(a.o,role));
      if(rare&&!units.some(m=>m.op.rarity===6)&&k===n-1)pool=free.filter(v=>v.o.rarity===6);
      if(!pool.length)break;
      let unit=pool[round&&rand(3)===0?rand(Math.min(5,pool.length)):0];
      const same=unmet.find(v=>roleFits[role]?.(v.o)&&available(v));
      if(same)unit=same;
      const cures=unit.o.kind==='medic';
      const opts=options(unit,lane,k===0,k>0).filter(x=>!occupied.has(x.m.loc));
      if(!opts.length)break;
      let idx=round>0&&rand(3)===0?rand(Math.min(5,opts.length)):0;
      if(cures){
        const healed=units.flatMap(u=>u.op.kind==='medic'?u.cells:[]);
        const score=({m,weight})=>{
          let value=weight*.03;
          for(const u of units)if(m.cells.includes(u.loc)&&u.op.kind!=='medic'){
            value+=(u.op.stats.block>=1?4:1.9)*(healed.includes(u.loc) ? .4 : 1);
            if(u.loc===lane.last)value+=.7;
          }
          return value;
        };
        const matches=opts.map(o=>({m:o.m,weight:score(o)})).sort(sort);
        opts.splice(0,opts.length,...matches);
      }
      const {m}=opts[idx];occupied.add(m.loc);names.add(unit.o.name);units.push(m);
    }
    if(units.length!==n||!q.required.every(a=>names.has(a)))continue;
    if(rare&&units.filter(m=>m.op.rarity===6).length!==1)continue;
    if(sum(units.map(m=>m.op.stats.cost))>Math.min(q.maxCost,initial+Math.floor(q.finishBy/s.options.costIncreaseTime)))continue;
    if(round&&rand(3)===0)units.splice(rand(n),0,...units.splice(rand(n),1));
    const p=units.map(m=>m.action),key=p.map(a=>a.name+a.row+'/'+a.col+a.facing).join('/');
    if(!seen.has(key)){seen.add(key);out.push(p)}
  }
  return out;
}

// If a small number of ground cells cover every route, consider each
// hold point together with the other lanes. A medic can cover the entire
// line, and neighbouring guards can face inward to share blocked enemies.
function sharedChokes(ctx,menu,q,info,limit){
  const foot=menu.filter(x=>x.o.stats.block>=2),n=info.length,W=ctx.s.grid[0].length;
  if(!foot.length||!n||info.some(e=>e.enemy.flying||e.enemy.ghost))return [];
  const points=new Map(),early=ctx.s.options.initialCost;
  for(const x of foot)for(const m of x.options)if(!points.has(m.loc)){
    const hits=new Set();let first=Infinity,steps=0;
    for(let i=0;i<n;i++){
      const e=info[i],j=e.ids.lastIndexOf(m.loc);
      if(j<0)continue;
      const left=e.ids.length-1-j;
      hits.add(i);first=Math.min(first,e.time-left/Math.max(.01,e.enemy.moveSpeed*ctx.s.options.moveMultiplier));
      steps+=left;
    }
    if(hits.size)points.set(m.loc,{loc:m.loc,hits,first,steps:steps/hits.size});
  }
  const out=[],pairs=[];
  const distance=(i,j)=>Math.abs(i%W-j%W)+Math.abs(Math.floor(i/W)-Math.floor(j/W));
  const sites=[...points.values()].sort((a,b)=>b.hits.size-a.hits.size||a.steps-b.steps).slice(0,48);
  for(let i=0;i<sites.length;i++)for(let j=i+1;j<sites.length;j++){
    const a=sites[i],b=sites[j];
    if(a.hits.size+b.hits.size<n||a.hits.size===n||b.hits.size===n)continue;
    if(new Set([...a.hits,...b.hits]).size!==n)continue;
    const [x,y]=a.first<=b.first?[a,b]:[b,a];
    const score=1/(1+distance(x.loc,y.loc))*30-Math.abs(x.steps-2)*.4-Math.abs(y.steps-2)*.4+
      Math.min(12,Math.max(-20,x.first+early-18))*.3+Math.min(12,Math.max(-20,y.first+early-41))*.35;
    pairs.push({x,y,score});
  }
  if(!pairs.length)return out;
  const hitRate=o=>o.stats.atk/o.stats.interval*(o.kind==='retaliate'?2.4:1+Math.max(0,o.permanent?o.skill.params.atk:0))*
    (['multi','saw','crusher','multiStrike'].includes(o.kind)?1.8:1);
  const value=o=>hitRate(o)+o.stats.hp*.06+o.stats.def*.5+(o.kind==='food'?480:0)-o.stats.cost*7;
  const rank=x=>value(x.o)+(q.required.includes(x.o.name)?1e5:0);
  const core=foot.sort((a,b)=>rank(b)-rank(a)).slice(0,7);
  const docs=menu.filter(v=>v.o.kind==='medic').sort((a,b)=>{
    const pace=o=>o.stats.atk/o.stats.interval*(o.healCount+(o.permanent?1:0))*(1+(o.permanent?o.skill.params.atk:0))+
      (q.required.includes(o.name)?1e5:0);
    return pace(b.o)-pace(a.o);
  });
  const candidates=[],scored=new Map();
  function hold(v,x,y){
    const k=[v.o.id,x.loc,y.loc].join('/');
    if(scored.has(k))return scored.get(k);
    const list=v.options.filter(m=>m.loc===x.loc);
    const score=m=>m.rating+4*Number(m.cells.includes(y.loc));
    const m=list.sort((a,b)=>score(b)-score(a))[0];scored.set(k,m);return m;
  }
  for(const {x,y,score} of pairs.sort((a,b)=>b.score-a.score).slice(0,4)){
    const incoming=new Map();
    for(const [k,e] of info.entries())if(e.enemy.radius>0)for(const id of new Set(e.ids)){
      incoming.set(id,(incoming.get(id)??0)+e.enemy.atk/100*(x.hits.has(k)?1.3:1));
    }
    const heals=docs.flatMap(v=>{
      const angle=m=>m.cells.length*.05+Math.min(3,distance(m.loc,x.loc))*.4-
        [...incoming].reduce((r,[j,f])=>r+(distance(m.loc,j)<=2?f*.005:0),0);
      return v.options.filter(m=>m.cells.includes(x.loc)&&m.cells.includes(y.loc)).sort((a,b)=>angle(b)-angle(a)).slice(0,2);
    }).slice(0,8);
    for(const a of core)for(const b of core){
      if(a===b)continue;
      const l=hold(a,x,y),r=hold(b,y,x);if(!l||!r)continue;
      const weight=score+value(a.o)*.006+value(b.o)*.004;
      const add=(seq,bonus)=>{
        if(seq.length>q.maxOperators||seq.length<q.minOperators||seq.length>(q.maxActions??99)||seq.length>ctx.s.options.characterLimit||
          !q.required.every(n=>seq.some(m=>m.op.name===n)))return;
        let cost=-early;
        for(const m of seq){
          cost+=m.op.stats.cost;
          if(m.op.stats.cost>ctx.s.options.maxCost||m===l&&cost*ctx.s.options.costIncreaseTime>=x.first||m===r&&cost*ctx.s.options.costIncreaseTime>=y.first)return;
        }
        candidates.push({seq:seq.map(m=>m.action),weight:weight+bonus});
      };
      add([l,r],-1);
      if(q.maxOperators>=3)for(const [k,h]of heals.entries()){
        add([l,r,h],-k*1.9);
        add([l,h,r],-k*1.9-.3);
      }
    }
  }
  const repeats=new Map(),bySize=new Map();
  for(const a of candidates.sort((a,b)=>b.weight-a.weight)){
    const key=a.seq.map(v=>v.name).sort().join('/');
    a.penalty=(repeats.get(key)??0)*3+(bySize.get(a.seq.length)??0)*.15;
    repeats.set(key,(repeats.get(key)??0)+1);bySize.set(a.seq.length,(bySize.get(a.seq.length)??0)+1);
  }
  for(const p of candidates.sort((a,b)=>b.weight-b.penalty-a.weight+a.penalty).slice(0,limit))out.push(p.seq);
  return out;
}
