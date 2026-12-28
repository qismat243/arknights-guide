// Deterministic local search. Guidance comes from route exposure and the first
// failed simulation, never from the requested stage code or a hand-coded lineup.
export function refineLayouts({ctx,ops,q,choices,initial,offer,budget,seed=731}){
  const menu=ops.map(o=>({op:o,options:choices(ctx,o)})).filter(o=>o.options.length);
  const lookup=new Map(menu.map(v=>[v.op.name,v]));
  const pick=arr=>arr[Math.floor(random()*arr.length)];
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const cap=Math.min(q.maxOperators,ctx.s.options.characterLimit,menu.length);
  const exits=[...new Set(ctx.events.map(e=>e.path.at(-1).id))];
  const seenKey=p=>p.map(m=>m.name+'@'+m.row+','+m.col+m.facing).join('|');
  let beam=initial.filter(x=>x?.plan?.length).slice().sort((a,b)=>b.rating-a.rating).slice(0,30);
  if(!beam.length)return 0;
  let count=0;
  const keyOf=p=>p.map(a=>a.name).sort().join('|');
  for(let generation=0;count<budget&&generation<Math.ceil(budget/40)+5;generation++){
    const batch=[],seen=new Set();
    for(let j=0;j<180&&batch.length<48&&count<budget;j++){
      const parent=beam[Math.floor(random()**2*beam.length)];
      let plan=parent.plan.slice();
      const i=Math.floor(random()*plan.length),action=plan[i],kind=random();
      if(kind<.16&&plan.length>1){
        const k=Math.floor(random()*plan.length);
        if(i===k)continue;
        plan.splice(k,0,...plan.splice(i,1));
      }else if(kind<.25&&plan.length>q.minOperators&&!q.required.includes(action.name)){
        plan.splice(i,1);
      }else{
        const insert=kind<.47&&plan.length<cap;
        const replace=insert||(!q.required.includes(action.name)&&random()<.48);
        const previous=lookup.get(action.name);
        let unit=previous;
        if(replace){
          const used=new Set(plan.map(p=>p.name));
          const positions=menu.filter(a=>!used.has(a.op.name)&&
            (insert||!previous||a.op.position===previous.op.position));
          if(!positions.length)continue;
          const roles=positions.filter(a=>a.op.kind===previous?.op.kind||a.op.profession===previous?.op.profession);
          unit=pick(roles.length&&random()<.46?roles:positions);
        }
        if(!unit)continue;
        const occupied=new Set(plan.filter((_,k)=>insert||k!==i).map(p=>p.row*ctx.s.grid[0].length+p.col));
        const all=unit.options.filter(o=>!occupied.has(o.loc));
        if(!all.length)continue;
        const near=all.filter(m=>m.action.row===action.row&&m.action.col===action.col);
        let proposed;
        if(!insert&&near.length&&random()<.4){
          proposed=near.find(o=>replace&&o.action.facing===action.facing)??pick(near);
        }else if(unit.op.kind==='medic'){
          const filled=all.map(m=>[m,m.cells.filter(cell=>occupied.has(cell)).length]).sort((a,b)=>b[1]-a[1]);
          proposed=pick(filled.slice(0,6))[0];
        }else{
          const failed=parent.leak?.route;
          const exit=failed!=null?ctx.paths[failed]?.path.at(-1)?.id:pick(exits);
          const lanes=ctx.events.map((e,k)=>e.path.at(-1).id===exit?k:-1).filter(x=>x>=0);
          const value=m=>lanes.reduce((n,k)=>n+m.vector[k],0);
          const sorted=random()<.55?all.map(m=>[m,value(m)]).sort((a,b)=>b[1]-a[1]).map(x=>x[0]):all;
          proposed=sorted[Math.floor(random()**2*Math.min(sorted.length,12))];
        }
        if(insert)plan.splice(Math.floor(random()*(plan.length+1)),0,proposed.action);
        else plan[i]=proposed.action;
      }
      const key=seenKey(plan);
      if(seen.has(key))continue;
      seen.add(key);
      const result=offer(plan);
      if(!result)continue;
      count++;batch.push(result);
    }
    if(!batch.length)break;
    const teams=new Map();
    const ranked=beam.concat(batch).sort((a,b)=>b.rating-a.rating);
    beam=[];
    for(const x of ranked){
      const team=keyOf(x.plan),n=teams.get(team)??0;
      if(n>=3&&teams.size<6)continue;
      teams.set(team,n+1);beam.push(x);
      if(beam.length>=15)break;
    }
  }
  return count;
}
