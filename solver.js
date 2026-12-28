import {prepareStage,rangeCells,tileFits,cellId,arrows} from './src/stage.js';
import {roster} from './src/roster.js';
import {simulate,planUnits,naturalSchedule} from './battle-sim.js';
import {scenarios,stressGrid} from './src/checks.js';
import {laneOpeners} from './src/lanes.js';
import {refineLayouts} from './src/refine.js';
import {rulesFor,usingStyles} from './styles/rules.js';
import {relayLayouts,maneuverLayouts} from './src/relay.js';

const sum=a=>a.reduce((x,y)=>x+y,0);
const signature=plan=>plan.map(p=>p.name+'@'+p.row+','+p.col+p.facing+'@'+[p.earliest,p.skillAt,p.retreatAt].join('/')).join('|');
const uniqueTeam=plan=>new Set(plan.map(p=>p.name));
const teamKey=plan=>[...uniqueTeam(plan)].sort().join('/')+'#'+plan.length;
export const accept=(q,r)=>r.perfect&&(!usingStyles(q)||r.style?.ok===true)&&(!q.noDeaths||r.casualties.length===0)&&r.steps.at(-1)?.at<=q.finishBy&&
  (q.challenge!=='relay'||r.peakSlots===1&&r.damageEvents===0&&r.performed);
export function checkPlan(ctx,ops,q,plan){
  const count=uniqueTeam(plan).size,repeated=plan.length-count;
  if(count<q.minOperators||count>q.maxOperators)throw Error('人数超出限制');
  if(repeated<(q.minRedeploys??0)||repeated>(q.maxRedeploys??35))throw Error('再部署次数不符');
  if(q.noRetreat&&plan.some(p=>p.retreatAt!=null))throw Error('禁止撤退');
  if(!q.required.every(n=>plan.some(x=>x.name===n)))throw Error('未满足必带条件');
  const units=planUnits(ctx,ops,plan);
  if(usingStyles(q)){
    const r=rulesFor(q),cells=new Set(units.map(o=>o.cell));
    if(cells.size>r.cells||cells.size<r.minCells||r.onlyCells.length&&units.some(u=>!r.onlyCells.includes(u.cell)))throw Error('部署格不符合限制');
    if(sum(units.filter(u=>u.previous==null).map(u=>u.rarity))>r.maxStars)throw Error('编队总星数超限');
    if(plan.length+plan.filter(o=>o.retreatAt!=null).length+plan.filter(o=>o.skillAt!=null).length>r.maxActions)throw Error('操作次数超限');
  }
  if(q.requireMove&&!units.some(u=>u.previous!=null&&units[u.previous].loc!==u.loc))throw Error('未发生撤退换位');
  if(q.challenge==='single_core'&&units.filter(o=>o.rarity===6).length!==1)throw Error('必须恰好一名六星核心');
  if(sum(units.map(u=>u.stats.cost))>q.maxCost)throw Error('超过总费用');
  if(naturalSchedule(ctx.s,units).at(-1)>q.finishBy)throw Error('超过摆完时间');
  return units;
}
function confirm(ctx,ops,q,plan,audit=false){
  const units=checkPlan(ctx,ops,q,plan);
  const main=simulate(ctx,ops,plan,{trace:true,...(audit?{audit:q}:{})});
  let minimum=1,margin=Infinity;
  const checks=scenarios(plan,ctx.s).map(([name,settings],i)=>{
    const a=i?simulate(ctx,ops,plan,settings):main;
    minimum=Math.min(minimum,a.minHpFraction);
    margin=Math.min(margin,a.closest);
    return {name,settings,ok:accept(q,a),kills:a.kills,leaks:a.leaks,remaining:a.remaining,
      down:a.casualties,minHp:a.minHpFraction,closest:a.closest,finish:a.steps.at(-1)?.at??null,
      ...(a.actions?{peakSlots:a.peakSlots,damageEvents:a.damageEvents,performed:a.performed}:{})};
  });
  return {plan,main,checks,held:checks.filter(x=>x.ok).length,minimum,margin,
    eligible:accept(q,main),allPassed:checks.every(x=>x.ok),cost:sum(units.map(x=>x.stats.cost)),
    stars:units.filter(u=>u.previous==null).map(x=>x.rarity),manualActions:main.actions?.filter(x=>!['deploy','redeploy'].includes(x.action)).length??0};
}
export function replay(db,request,plan,audit=false){
  const ctx=prepareStage(db,request.stage),{ops,q}=roster(db,ctx.s,request);
  return confirm(ctx,ops,q,plan,audit);
}
export function stress(db,request,plan){
  const ctx=prepareStage(db,request.stage),{ops,q}=roster(db,ctx.s,request);
  checkPlan(ctx,ops,q,plan);
  const cases=stressGrid(ctx.s).map(settings=>{
    const r=simulate(ctx,ops,plan,settings);
    return {settings,ok:accept(q,r),kills:r.kills,leaks:r.leaks,down:r.casualties,minHp:r.minHpFraction,
      ...(r.actions?{peakSlots:r.peakSlots,damageEvents:r.damageEvents,performed:r.performed}:{})};
  });
  return {held:cases.filter(c=>c.ok).length,total:cases.length,cases};
}

export function choices(ctx,op){
  const {s,events,ranges}=ctx, choices=[];
  const grid=ranges[op.rangeId],seen=new Set();
  // Each route is represented by all tiles between checkpoints, not just endpoints.
  for(let row=0;row<s.grid.length;row++)for(let col=0;col<s.grid[0].length;col++){
    if(!tileFits(s,op,row,col))continue;
    const loc=cellId(s,row,col);
    for(const facing of Object.keys(arrows)){
      const mask=rangeCells(s,grid,row,col,facing);
      const code=loc+'@'+[...mask].sort((a,b)=>a-b).join(',');
      if(seen.has(code))continue;
      seen.add(code);
      let hold=0;
      const vector=events.map(({path,enemy})=>{
        const airborne=!!s.sky&&op.airBlock>0&&s.tiles[s.grid[s.grid.length-row-1][col]].tileKey==='tile_balloon';
        if(enemy.flying&&!op.antiAir&&!airborne)return 0;
        let exposure=0;
        for(let i=0;i<path.length-1;i++){
          const rem=path.length-i-1,id=path[i].id;
          if(mask.has(id)&&(!enemy.flying||op.antiAir||airborne&&loc===id))exposure+=rem===1 ? .65 : rem===2 ? 1.22 : rem<=6 ? 1.15 : 1;
          if((!enemy.flying&&op.stats.block||enemy.flying&&airborne)&&loc===id)hold+=rem===1 ? .75 : 1;
        }
        return exposure;
      });
      const cells=Array.from(mask);
      const n=sum(vector);
      if(!n&&op.kind!=='medic')continue;
      const air=events.filter(e=>e.enemy.flying).length;
      const antiAir=air&&op.antiAir?sum(vector.filter((_,i)=>events[i].enemy.flying))/air*.38:0;
      const rating=n/ctx.total+antiAir+hold/ctx.total*op.stats.block*1.15+(op.kind==='medic'?cells.length*.02:0);
      choices.push({op,loc,cells,vector,hold:hold/ctx.total,rating,action:{name:op.name,row,col,facing}});
    }
  }
  return choices.sort((a,b)=>b.rating-a.rating);
}
function rankOp(o){
  const {atk,def,hp,interval,block,cost}=o.stats;
  const damage=o.kind==='medic'?0:atk/interval;
  const auto=o.skill?.type==='AUTO'?1.18:1;
  if(o.position==='MELEE')return block*75+def*.48+hp*.033+damage*.37-cost*2;
  return damage*auto+(o.kind==='medic'?165:0)-cost*2;
}
function score(x,q){
  // Score integer priorities first. There is no claimed global minimum.
  const n=uniqueTeam(x.plan).size, expensive=Math.max(...x.stars), stars=sum(x.stars);
  const common=[x.allPassed?0:1,1-x.held/x.checks.length];
  if(q.objective==='few_actions')common.unshift(x.main.style.facts.actions);
  if(q.objective==='fast_clear')common.unshift(x.main.time);
  if(q.objective==='low_stars')common.unshift(stars);
  if(q.prefer==='show')common.push(n);
  if(q.challenge==='maneuver'&&q.prefer==='show'){
    const returns=x.main.actions.filter(a=>a.action==='redeploy');
    const useful=returns.filter(a=>a.cell!==a.from&&x.main.units[a.index].kills>0&&
      x.main.units.slice(0,a.index).some(v=>v.name===a.name&&v.kills>0));
    common.push(-Math.min(2,useful.length),returns.length-useful.length);
  }
  if(q.challenge==='relay'&&q.prefer==='show'){
    const shares=x.main.units.map(u=>u.kills/x.main.total);
    const diversity=1-sum(shares.map(v=>v*v));
    const manual=x.main.actions.some(a=>a.action==='skill');
    const locations=new Set(x.main.steps.map(s=>s.cell)).size;
    const useful=x.main.actions.filter(a=>a.action==='skill'&&x.main.resultEnemies.some(e=>e.by===a.name&&e.at>=a.at&&e.at<a.until)).length;
    common.push(Number(shares.includes(0)),Number(!manual),-Math.min(2,useful),-diversity-.02*locations);
  }
  const safety=-x.minimum-.18*Math.min(3,x.margin);
  const v={
    show:[n,safety,expensive,x.cost],
    few:[n,expensive,stars,safety,x.cost],
    early:[x.main.steps.at(-1).at,n,expensive,safety],
    low:[expensive,stars,n,safety,x.cost],
    safe:[safety,expensive,n,stars,x.cost]
  }[q.prefer];
  return common.concat(v);
}
export function compareSolutions(a,b,q){
  if(a.grid&&b.grid){
    const gap=b.grid.held/b.grid.total-a.grid.held/a.grid.total;
    if(gap)return gap;
  }
  return lex(score(a,q),score(b,q));
}
function lex(a,b){
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];
  return 0;
}
function layouts(ctx,ops,q,budget,lanes=false){
  const items=ops.filter(o=>q.maxOperators>1||!q.required.length||q.required.includes(o.name))
    .map(o=>({o,options:choices(ctx,o),merit:rankOp(o)})).filter(v=>v.options.length);
  const must=items.filter(x=>q.required.includes(x.o.name));
  if(must.length!==q.required.length)return [];
  const size=Math.min(ctx.s.options.characterLimit,ops.length,q.maxOperators);
  const opening=lanes&&size>1?laneOpeners(ctx,items,q,Math.ceil(budget*.7)):[];
  const low=items.filter(x=>x.o.rarity<=3),all=items;
  const groups=[all],batches=[];
  if(q.challenge!=='single_core'&&low.length&&low.length<all.length&&must.every(x=>low.includes(x)))groups.unshift(low);
  if(size===1&&!must.length){
    const ranked=items.filter(o=>o.o.kind!=='medic').sort((a,b)=>{
      const score=v=>v.merit+(v.o.kind.startsWith('multi')?600:0)+v.options[0].rating*25;
      return score(b)-score(a);
    });
    const leading=ranked.slice(0,8).flatMap(x=>x.options.slice(0,6).map(m=>[m.action]));
    const valid=leading.filter(p=>{try{checkPlan(ctx,ops,q,p);return true;}catch{return false;}});
    if(valid.length>=budget)return valid.slice(0,budget);
    if(valid.length)batches.push(valid);
  }
  // Repeated early-lane, exit, and full-route emphasis retains different approaches.
  const localLimit=Math.max(8,Math.min(100,Math.ceil(budget/(size*groups.length*5))));
  for(const pool of groups) {
    const preferred=[...pool].sort((a,b)=>b.merit-a.merit);
    const roles=[
      o=>o.position==='RANGED'&&o.kind!=='medic',
      o=>o.stats.block>=2, o=>o.stats.arts, o=>o.kind==='medic',
      o=>o.profession==='SNIPER',o=>o.stats.block>=1
    ];
    const eligible=new Set(must);
    for(const pred of roles)for(const entry of preferred.filter(v=>pred(v.o)).slice(0,5))eligible.add(entry);
    for(const v of [...pool].sort((a,b)=>a.o.stats.cost-b.o.stats.cost).slice(0,5))eligible.add(v);
    if(pool.length<=18)for(const v of pool)eligible.add(v);
    const focus=Array.from(eligible);
    for(let n=Math.max(1,q.minOperators,must.length);n<=size&&n<=pool.length;n++){
      const series=[];
      const seen=new Set();
      function emit(p){
        const names=p.map(a=>a.name),key=signature(p);
        if(q.challenge==='single_core'&&names.filter(n=>pool.find(v=>v.o.name===n).o.rarity===6).length!==1)return;
        if(seen.has(key)||!q.required.every(a=>names.includes(a)))return;
        const total=sum(names.map(name=>pool.find(v=>v.o.name===name).o.stats.cost));
        if(total>q.maxCost||(total-ctx.s.options.initialCost)*ctx.s.options.costIncreaseTime>q.finishBy)return;
        if(naturalSchedule(ctx.s,p.map(a=>pool.find(v=>v.o.name===a.name).o)).at(-1)>q.finishBy)return;
        seen.add(key);series.push(p);
      }
      if(n===1) {
        const rows=must.length?must:pool;
        for(let j=0;j<(size===1?Math.max(...rows.map(h=>h.options.length)):12);j++)for(const h of rows){if(h.options[j])emit([h.options[j].action]);}
        batches.push(series);continue;
      }
      // Build a beam by route exposure, keeping different operators / lanes alive.
      let beam=[{members:[],used:new Set(),weight:0}];
      for(let depth=0;depth<n;depth++){
        const frontier=[];
        for(const partial of beam){
          const miss=must.filter(m=>!partial.members.some(k=>k.op===m.o));
          const offers=miss.length===n-depth?miss:focus;
          for(const {o,options,merit} of offers){
            if(partial.members.some(x=>x.op===o))continue;
            let count=0;
            for(const move of options){
              if(partial.used.has(move.loc))continue;
              if(++count>(o.position==='MELEE'?4:8))break;
              const members=[...partial.members,move];
              const names=members.map(v=>v.op.name);
              const cost=sum(members.map(x=>x.op.stats.cost));
              if(cost>q.maxCost||(cost-ctx.s.options.initialCost)*ctx.s.options.costIncreaseTime>q.finishBy)continue;
              let rating=move.rating;
              const slots=members.filter(v=>v.op.stats.block>0);
              if(o.kind==='medic')rating=slots.filter(v=>move.cells.includes(v.loc)).length*3.5;
              if(!depth)rating+=sum(move.vector.slice(0,4))/4*.55-o.stats.cost*.08;
              if(slots.length>1&&(o.stats.block>0))rating-=1.6;
              if(o.stats.block>0&&!depth)rating-=1.2;
              if(o.stats.block>=3&&depth===2&&move.hold>.8)rating+=1;
              for(const other of partial.members){
                if(other.op.stats.block&&move.cells.includes(other.loc))rating+=.9;
                if(o.stats.block&&other.cells.includes(move.loc))rating+=.8;
                if(other.op.position==='RANGED'&&o.position==='RANGED'){
                  rating+=sum(move.vector.map((x,j)=>Math.abs(x-other.vector[j])))/ctx.total*.35;
                  if(o.stats.arts!==other.op.stats.arts)rating+=.3;
                }
              }
              const weight=partial.weight+rating+merit/210;
              frontier.push({members,weight,names,used:new Set([...partial.used,move.loc])});
            }
          }
        }
        frontier.sort((a,b)=>b.weight-a.weight);
        const diversity=new Map();beam=[];
        const limit=depth===n-1?localLimit:Math.min(22,localLimit);
        for(const x of frontier){
          const key=x.names.slice().sort().join('/');
          const repeat=diversity.get(key)??0;
          if(repeat>=(depth===n-1?5:2)&&diversity.size<limit/2)continue;
          diversity.set(key,repeat+1);beam.push(x);
          if(beam.length>=limit)break;
        }
        if(!beam.length)break;
      }
      for(const b of beam)if(b.members.length===n)emit(b.members.map(x=>x.action));
      // Seed full-team trials from ranked roles and rotate high-ground firing lanes.
      const candidates=fn=>preferred.filter(x=>fn(x.o));
      const snipers=candidates(o=>o.profession==='SNIPER'),casters=candidates(o=>o.stats.arts),tanks=candidates(o=>o.stats.block>=3),
        blocks=candidates(o=>o.stats.block>=1),healers=candidates(o=>o.kind==='medic'),shooters=candidates(o=>o.position==='RANGED'&&o.kind!=='medic');
      // Discover symmetric backline pairs around a common choke, without hardcoding map cells.
      if(n===4){
        const strong=tanks.slice(0,3);
        const cheap=[...tanks].sort((a,b)=>a.o.stats.cost-b.o.stats.cost)[0];
        const guards=new Set(cheap?[...strong,cheap]:strong);
        for(const guard of guards){
          const m=guard.options[0];
          if(m.hold<.7)continue;
          for(const a of snipers.slice(0,4)) for(const b of snipers.slice(0,4)){
            if(a===b)continue;
            const left=a.options.filter(g=>g.cells.includes(m.loc)&&g.cells.includes(ctx.events[0].path.at(-2).id))
              .sort((x,y)=>y.vector[0]-x.vector[0]||y.rating-x.rating)[0];
            if(!left)continue;
            const right=b.options.find(g=>g.action.col===left.action.col&&g.action.row+left.action.row===2*m.action.row&&g.loc!==left.loc&&g.action.facing===left.action.facing);
            if(!right)continue;
            for(const mage of casters.slice(0,3)) {
              for(const top of mage.options.filter(g=>!([left.loc,right.loc,m.loc].includes(g.loc))&&g.cells.includes(m.loc)).slice(0,2)){
                emit([left.action,right.action,m.action,top.action]);
                emit([left.action,right.action,top.action,m.action]);
              }
            }
          }
        }
      }
      const patterns=[
        [snipers,snipers,tanks,casters,healers,blocks],[snipers,casters,tanks,snipers,blocks,healers],
        [snipers,tanks,casters,snipers,healers,blocks],[snipers,shooters,blocks,shooters,tanks,healers],
        [blocks,shooters,healers,casters,snipers,tanks],[snipers,snipers,casters,tanks,healers,blocks],
        [shooters,blocks,shooters,healers,casters,tanks]
      ];
      for(let j=0;j<Math.max(150,localLimit*3);j++){
        const p=patterns[j%patterns.length],picked=[],order=Math.floor(j/patterns.length);
        for(let i=0;i<n;i++){
          const unmet=must.filter(h=>!picked.includes(h));
          const list=unmet.length===n-i?unmet:(p[i]??preferred);
          const free=list.filter(h=>!picked.includes(h));
          if(!free.length)free.push(...preferred.filter(h=>!picked.includes(h)));
          const pick=free[(i===0?order%3:i===1?Math.floor(order/3)%3:i===2?Math.floor(order/9)%2:0)%free.length];
          if(pick)picked.push(pick);
        }
        if(picked.length!==n)continue;
        const chosen=[],used=new Set();
        for(const [i,h] of picked.entries()){
          const free=h.options.filter(m=>!used.has(m.loc)).slice(0,10);
          if(!free.length)break;
          let option;
          if(h.o.position==='MELEE')option=free[0];
          else if(h.o.kind==='medic'){
            const support=h.options.filter(m=>!used.has(m.loc));
            const count=m=>chosen.filter(other=>m.cells.includes(other.loc)).length;
            option=support.sort((a,b)=>count(b)-count(a))[0];
          }
          else if(i<2&&order%2===0){
            const first=chosen.find(m=>m.op.position==='RANGED');
            // Compare firing lanes at the left or right of the final choke.
            const safe=free.filter(x=>x.action.facing===((ctx.events[0].path.at(-1).col<ctx.s.grid[0].length/2)?'E':'W'));
            if(first)option=safe.find(m=>m.action.col===first.action.col&&m.action.row!==first.action.row);
            else option=safe.sort((a,b)=>b.vector[0]-a.vector[0])[0];
          }
          option??=free[(i<2?(order+i)%Math.min(6,free.length):order%Math.min(2,free.length))];
          used.add(option.loc);chosen.push(option);
        }
        if(chosen.length===n)emit(chosen.map(m=>m.action));
      }
      batches.push(series);
    }
  }
  // Interleave sizes and low-star pools to avoid spending every trial on one size.
  const out=[],seen=new Set();
  if(opening.length)for(const p of opening){
    try{checkPlan(ctx,ops,q,p)}catch{continue}
    seen.add(signature(p));out.push(p);
    if(out.length>=budget)return out;
  }
  for(let i=0;i<Math.max(0,...batches.map(b=>b.length));i++)for(const b of batches){
    const p=b[i];
    if(!p||seen.has(signature(p)))continue;
    seen.add(signature(p));out.push(p);
    if(out.length===budget)return out;
  }
  return out;
}

export function solve(db,request,{budget=1800,finalists=30,solutions=3,seeds=[],seed=731,gate,useLanes=false}={}){
  if(![budget,finalists,solutions].every(v=>Number.isSafeInteger(v)&&v>=1))throw Error('搜索预算必须是正整数');
  const ctx=prepareStage(db,request.stage),{q,ops,excluded}=roster(db,ctx.s,request);
  const relay=q.challenge==='relay',moving=q.challenge==='maneuver',timed=relay||moving;
  const rules=usingStyles(q)?rulesFor(q):null;
  const singleLane=rules&&(rules.slots===1||rules.cells===1);
  const init=budget<100||timed?budget:Math.ceil(budget*.7);
  const adaptive=useLanes||ctx.s.dynamic;
  const base=relay||singleLane?[]:layouts(ctx,ops,q,init,adaptive&&!timed);
  const trials=relay||singleLane?relayLayouts(ctx,ops,q,choices,init):moving?maneuverLayouts(ctx,ops,q,choices,base,init):base,seen=new Set(),ranking=[],confirmed=[],pool=[];
  let sampled=0,closest=null;
  const attempts=new Set(),formed=new Set(),passedTeams=new Set();
  const screen=(plan,validate=false)=>{
    const key=signature(plan);if(seen.has(key)||seen.size>=budget)return;
    if(validate||rules||q.challenge==='single_core'){try{checkPlan(ctx,ops,q,plan);}catch{return;}}
    seen.add(key);attempts.add(teamKey(plan));formed.add(plan.map(p=>[p.name,p.row,p.col,p.facing].join('@')).join('|'));
    const a=simulate(ctx,ops,plan,{hz:10,...(gate?{audit:q}:{})});
    const passed=accept(q,a);
    const value=a.kills*100-a.casualties.length*65+(a.firstLeak??240)*.06+a.minHpFraction*3+a.closest;
    const candidate={plan,rating:value,leak:a.leaked[0]};
    if(!closest||value>closest.value)closest={value,kills:a.kills,leaks:a.leaks,down:a.casualties.length,firstLeak:a.firstLeak,
      reason:a.leaked[0]?a.leaked[0].name+'漏过防线':a.casualties[0]?a.casualties[0]+'倒下':a.remaining?'未完成清场':'未满足操作限制',total:a.total};
    if(passed&&(!gate||gate(a,plan))){
      const b=simulate(ctx,ops,plan,{hz:12,raw:true,enemySpeed:1.1,delay:3,enemyHp:1.08,slow:1.1});
      sampled++;passedTeams.add(teamKey(plan));
      const rating=b.kills*10-b.casualties.length*15+b.minHpFraction+b.closest*.2+a.minHpFraction+a.closest*.2+
        (timed?(accept(q,b)?18:0)+(a.actions.some(x=>x.action==='skill')?5:0)+(moving&&a.actions.some(x=>x.action==='redeploy')?8:0):0);
      candidate.rating=ctx.total*100+100+rating;candidate.leak=b.leaked[0];
      ranking.push({plan,rating,size:uniqueTeam(plan).size});
    }
    return candidate;
  };
  for(const p of seeds.slice(0,16))pool.push(screen(p,true));
  for(const p of trials)pool.push(screen(p,timed));
  const refined=seen.size>=budget||timed||rules&&!adaptive?0:refineLayouts({ctx,ops,q,choices,initial:pool,budget:budget-seen.size,seed,offer:p=>screen(p,true)});
  // Reserve a fraction of high-accuracy checks for each distinct size & team.
  const perGroup=new Map(),perTeam=new Map();
  for(const item of ranking.sort((a,b)=>b.rating-a.rating)){
    const k=uniqueTeam(item.plan).size+':'+Math.max(...item.plan.map(p=>ops.find(o=>o.name===p.name).rarity));
    item.offset=(perGroup.get(k)??0)+2*(perTeam.get(teamKey(item.plan))??0);
    perGroup.set(k,(perGroup.get(k)??0)+1);
    perTeam.set(teamKey(item.plan),(perTeam.get(teamKey(item.plan))??0)+1);
  }
  let tested=0;
  for(const z of ranking.sort((a,b)=>a.offset-b.offset||(q.prefer==='show'?a.size-b.size:0)||b.rating-a.rating).slice(0,finalists)){
    const x=confirm(ctx,ops,q,z.plan,!!gate);tested+=x.checks.length;
    if(x.eligible&&(!gate||gate(x.main,z.plan)))confirmed.push(x);
  }
  const ordered=confirmed.sort((a,b)=>lex(score(a,q),score(b,q)));
  const selected=[],keys=new Set();
  for(const x of ordered){
    if(keys.has(teamKey(x.plan)))continue;
    if(ordered[0].allPassed&&!x.allPassed)continue;
    selected.push(x);keys.add(teamKey(x.plan));
    if(selected.length>=solutions)break;
  }
  // Leave an implicit training default implicit if a named operator exceeds it.
  // Replaying the result must not convert the default into a global hard cap.
  const exportRequest={...q};
  for(const k of ['elite','level','skillLevel']){
    if(!(k in request)&&Object.values(q.training).some(o=>o[k]>q[k]))delete exportRequest[k];
  }
  return {format:'idle-solutions/2',source:db.meta.commit,model:db.meta.model??'unknown',request:exportRequest,
    available:ops.map(o=>o.name),skipped:excluded,
    stage:{code:ctx.s.code,name:ctx.s.name,total:ctx.total,counts:ctx.counts},
    search:{budget,teams:attempts.size,validTeams:passedTeams.size,layouts:formed.size,screened:seen.size,refined,screenPass:sampled,checked:Math.min(ranking.length,finalists),stressRuns:tested,
      qualifying:confirmed.length,robust:confirmed.filter(x=>x.allPassed).length,closest:confirmed.length?null:closest},
    solutions:selected,warning:selected.length?'近似模型，需用演习核对':'在当前搜索预算内未找到满足条件的零漏怪解。没有证明无解。'};
}
