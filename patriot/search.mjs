import {makeTeam,simulate718,cellName} from './engine.js';
import {validate718} from './checks.js';
import {loadouts} from './guide.mjs';
import {ensure} from '../catalog/source.mjs';

const UL='乌尔比安',GL='歌蕾蒂娅',SK='斯卡蒂',AN='安哲拉',SP='归溟幽灵鲨',SH='幽灵鲨';
const slot=(name,cell,facing)=>({name,cell,facing});
const primary=d=>d.routes[d.waves[0][0].route];
// Find an adjacent ground cell which attacks a wait point without blocking
// the boss before the wait. Use the next point of the walk, facing back.
function waiting(d){
  const r=primary(d),out=[];
  for(const [i,v] of Object.entries(r.waits)){
    const a=r.path[i],b=r.path[+i+1];
    if(!b||d.grid[7-b.row][b.col]!=='m')continue;
    const dir=b.row===a.row?b.col<a.col?'E':'W':b.row<a.row?'N':'S';
    const cell=cellName(b.col,b.row);
    const early=d.waves[0].filter(e=>e.id!=='enemy_1506_patrt'&&d.routes[e.route].path.some(p=>p.id===b.id)).length;
    const incoming=d.waves[0].filter(e=>e.id!=='enemy_1506_patrt'&&d.routes[e.route].path.some(p=>p.id===a.id)).length;
    out.push({spot:slot(UL,cell,dir),points:v*1.4+early*4+incoming*2,index:+i});
  }
  return out.sort((a,b)=>b.points-a.points).map(t=>t.spot);
}
function guardPlaces(d){
  const lanes=d.waves.flat().filter(e=>e.id!=='enemy_1506_patrt').map(e=>d.routes[e.route].path);
  const options=[];
  for(const [y,r] of d.grid.entries())for(const [x,t] of [...r].entries()){
    if(t!=='m')continue;
    const cells=lanes.filter(ps=>ps.some(p=>p.col===x&&p.row===7-y));
    for(const [dir,dx,dy] of [['N',0,1],['E',1,0],['S',0,-1],['W',-1,0]]){
      const ahead=cells.reduce((v,ps)=>v+ps.filter(p=>{
        const cx=p.col-x,cy=p.row-(7-y);
        return Math.abs(cx)+Math.abs(cy)<=3&&cx*dx+cy*dy>0&&cx*dy===cy*dx;
      }).length,0);
      const n=cells.length;
      if(n)options.push({spot:slot(GL,cellName(x,7-y),dir),score:2*n+ahead});
    }
  }
  return options.sort((a,b)=>b.score-a.score).map(x=>x.spot);
}
const groups=[[],[SK],[AN],[SP],[SK,AN],[SK,SP],[AN,SP],[SK,SP,AN]];
const norm=(s)=>s.map(p=>p.cell+p.facing+':'+p.name).join(' ');
function candidatePlans(d,raw,limit,stored){
  const plans=[],seen=new Set(),anchors=waiting(d),guards=guardPlaces(d);
  const withBase=(plan,bench,recipe,devices)=>{
    if(plans.length>=limit)return;
    const q={...raw,bench:raw.bench??bench};
    if(plan.some(p=>p.skillId&&raw.training?.[p.name]?.skill!=null&&p.skillId!==(raw.training[p.name].skill===1&&d.pool[p.name].firstId||d.pool[p.name].skillId)))return;
    if(raw.bench&&raw.bench.join('|')!==bench.join('|'))return;
    if(devices)q.devices=devices;
    const key=norm(plan)+'#'+q.bench.join(',')+JSON.stringify(q.devices??[]);
    if(seen.has(key))return;
    seen.add(key);
    try{
      const team=makeTeam(d,plan,q);
      plans.push({plan,request:q,team,recipe});
    }catch(e){if(!/限制|人数|站位|重复|指定出场|只允许携带|模组、等级|超过费用|星级限制/.test(e.message))throw e;}
  };
  if(stored){
    for(const item of loadouts()){
      const {request,plan}=item;
      if((request.challenge??'idle')!==(raw.challenge??'idle'))continue;
      if(Object.entries(request.training).some(([k,t])=>(t.potential??1)>(raw.training?.[k]?.potential??1)))continue;
      withBase(plan,request.bench,item.id,raw.devices??request.devices);
    }
  }
  const add=(list,bench=[])=>withBase(list,bench,null);
  const positions=anchors.slice(0,5),lines=guards.slice(0,10);
  if(raw.challenge==='device'){
    // A pair can spare one placement at the boss's first exposed wait,
    // then protect the other exit along the elite patrol's walk.
    const r=primary(d),point=positions[0];
    const before=r.path.findIndex(p=>cellName(p.col,p.row)===point.cell)-1;
    const boss=r.path[before],target=cellName(boss.col,boss.row);
    const v=d.waves[1].find(e=>d.enemies[e.id].tag==='leader');
    const lane=d.routes[v.route].path.map(p=>cellName(p.col,p.row)).filter(cell=>d.grid[Number(cell.slice(1))-1][cell.charCodeAt(0)-65]==='m');
    const presets=[];
    if(raw.devices)presets.push(raw.devices);
    else{
      const limit=Math.min(4,raw.maxDevices??4),endAt=Math.min(raw.finishBy??78,78);
      for(let count=limit;count>=1;count--){
        for(const late of [0,4,-3,8]){
          const window=endAt+late;
          if(window>(raw.finishBy??600))continue;
          const delta=Math.min(12,Math.floor((window-36)/Math.max(count-1,1)));
          const devices=lane.slice(0,count-1).map((cell,i)=>({cell,at:window-(count-1-i)*delta}));
          presets.push([...devices,{cell:target,at:window}]);
        }
      }
    }
    const preferred=lines.slice(0,4).sort((a,b)=>Number(b.facing==='N')-Number(a.facing==='N'));
    for(const device of presets)for(const g of preferred)withBase([point,g],[],null,device);
    return plans;
  }
  // Cover the last few cells of each approach and the approach to the northern exit.
  const nearGate=[...new Set(d.waves[1].flatMap(e=>d.routes[e.route].path.slice(-6,-1).map(p=>cellName(p.col,p.row))))];
  for(const a of positions)for(const g of lines.slice(0,3)){
    for(const b of groups)add([a,g],b);
    for(const p of nearGate.slice(0,6))add([a,g,slot(SK,p,'N')]);
  }
  for(const g of lines)for(const a of positions){
    for(const b of groups.slice(0,5))add([g,a],b);
    for(const x of nearGate)for(const n of [SK,SP,SH])for(const f of ['N','E']){
      if(plans.length>=limit)return plans;
      const side=slot(n,x,f);
      add([a,g,side]);
      if(n===SK)add([a,g,side],[AN]);
      if(n===SP)add([a,g,side],[SK]);
    }
  }
  return plans;
}
const robust=r=>r.held===r.checks.length&&r.grid.held===r.grid.total&&(!r.sensitivity||r.sensitivity.held===r.sensitivity.total);
const worst=r=>Math.min(r.main.min,r.minimum,r.sensitivity?.worst??1);
function rank(a,b,goal){
  const x=a.result,y=b.result;
  const n=x.main.used-y.main.used,e=x.main.noInputAfter-y.main.noInputAfter;
  const base=Number(robust(y))-Number(robust(x));
  if(base)return base;
  if(!robust(x)){
    const d=y.held/y.checks.length+y.grid.held/y.grid.total-x.held/x.checks.length-x.grid.held/x.grid.total;
    if(d)return d;
  }
  if(goal==='safe')return worst(y)-worst(x)||y.main.min-x.main.min||n||e;
  if(goal==='show')return n||worst(y)-worst(x)||x.main.steps.length-y.main.steps.length;
  if(goal==='early')return e||n||worst(y)-worst(x);
  if(goal==='low'){
    const rarity=p=>p.team.reduce((v,u)=>v+(u.name===AN||u.name===SH?5:6),0);
    return rarity(a)-rarity(b)||worst(y)-worst(x)||e;
  }
  return n||worst(y)-worst(x)||e||y.main.min-x.main.min;
}
export function settings718(d,query={}){
  const q={stage:'7-18',elite:2,level:90,skillLevel:10,maxOperators:4,minOperators:1,prefer:'few',noDeaths:true,strict:true,
    maxLeaks:0,trust:true,training:{},...query};
  ensure(q.elite===2,'7-18 专项只适配精二，未放宽练度');
  ensure(q.challenge==='device'||!q.devices&&!q.maxDevices,'关卡装置必须指定 challenge 为 device');
  if(q.challenge==='device'){
    ensure(!q.bench?.length&&q.minOperators<=2&&q.maxOperators>=2,'关卡装置专项目前仅支持双人实战位，不带后备');
    ensure(q.maxDevices==null||Number.isInteger(q.maxDevices)&&q.maxDevices>=1&&q.maxDevices<=d.device.limit,'装置数量限制');
    if(q.devices)ensure(q.devices.length&&q.devices.length<=(q.maxDevices??d.device.limit),'装置数量超出限制');
  }
  ensure(q.minOperators<=q.maxOperators&&(!q.minRarity||q.minRarity<=(q.maxRarity??6)),'约束上下限冲突');
  ensure(q.noDeaths!==false,'7-18 专项要求无人倒下');
  for(const k of [...Object.keys(q.training),...(q.required??[]),...(q.bench??[])]){
    ensure(Object.hasOwn(d.pool,k),'7-18 专项未建模 '+k);
  }
  for(const [name,c] of Object.entries(q.training)){
    ensure((c.level??1)<=q.level&&(c.skillLevel??1)<=q.skillLevel&&(c.elite??q.elite)===2,'练度条件冲突 '+name);
    const m=d.pool[name];
    if(c.skill)ensure(c.skill===m.number||c.skill===1&&m.first,'不支持该技能 '+name);
    if(c.module&&c.module!=='none')ensure(m.modules[c.module[0]],'未适配该模组 '+name);
  }
  if(q.allow?.length)ensure(q.allow.some(n=>Object.hasOwn(d.pool,n)),'可用名单不含已适配干员');
  for(const k of ['required','allow','exclude','bench','banClasses'])if(q[k])ensure(q[k].length===new Set(q[k]).size,'名单重复 '+k);
  return q;
}
export function search718(d,query,opts={}){
  const q=settings718(d,query),solutions=opts.solutions??2;
  const plans=candidatePlans(d,q,Math.min(opts.budget??360,5000),opts.useLibrary!==false);
  const screening=[],checked=[],fallback=[];
  for(const p of plans){
    const z=simulate718(d,p.team,{hz:15,stopEarly:true});
    if(z.eligible&&(!opts.gate||opts.gate(z,p.plan,p.team.filter(o=>o.reserve)))){
      const v=simulate718(d,p.team,{hz:15,stopEarly:true,raw:true,blockRadius:.7,delay:2,attackTime:1.03,enemySpeed:1.04});
      screening.push({...p,n:z.used,deploy:z.steps.length,quality:v.eligible?Math.min(z.min,v.min):-.1,finish:z.noInputAfter});
    }
    else fallback.push({kills:z.kills,at:z.time,firstLeak:z.firstLeak,casualties:z.casualties});
  }
  const score=x=>x.quality<0?10000:q.prefer==='safe'?-x.quality*500:q.prefer==='early'?x.finish:x.n*200;
  screening.sort((a,b)=>score(a)-score(b)||b.quality-a.quality||
    (q.challenge==='device'?0:a.finish-b.finish));
  const byTeam=new Set(),diverse=[],rest=[];
  for(const p of screening){
    const k=p.team.map(x=>x.name+(x.reserve?'*':'')).sort().join('/')+(p.request.devices?.length??'');
    if(byTeam.has(k))rest.push(p);
    else{diverse.push(p);byTeam.add(k);}
  }
  const shortlist=[...diverse,...rest].slice(0,Math.min(20,opts.finalists??7));
  const firstByPlan=screening.filter(p=>p.recipe&&p.quality>=0);
  // Reserve one place for each compatible published seed when there is room.
  if(firstByPlan.length&&shortlist.length>1){
    for(const base of firstByPlan){
      if(shortlist.includes(base))continue;
      const last=shortlist.findLastIndex(p=>!p.recipe);
      if(last<0)break;
      shortlist[last]=base;
    }
  }
  let count=0;
  for(const p of shortlist){
    count++;
    const r=validate718(d,p.request,p.plan);
    if(r.eligible)checked.push({...p,result:r});
    if(opts.fast&&checked.filter(x=>robust(x.result)).length>=solutions)break;
  }
  checked.sort((a,b)=>rank(a,b,q.prefer));
  const viable=checked.some(x=>robust(x.result))?checked.filter(x=>robust(x.result)):checked;
  const results=viable.slice(0,solutions);
  return {request:q,results,search:{budget:opts.budget??360,screened:plans.length,screenPass:screening.length,
    checked:count,libraryAttempts:plans.filter(p=>!!p.recipe).length,qualifying:checked.length,
    bestEarlyStop:results.length?null:fallback.sort((x,y)=>y.at-x.at)[0]??null}};
}
