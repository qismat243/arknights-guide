// Independent slow reference for the P/E/b and P/E/B trios. Uses no compiled attack
// windows, no event queue from engine.mjs and no cached target choices.
// The route nodes and operator data are shared inputs. This checks the
// approximation against a second discretization, not against the client.
import {ensure} from '../catalog/source.mjs';
const vectors={W:[-1,0],E:[1,0],S:[0,1],N:[0,-1]};
const round=t=>Math.round(t*1000)/1000;
export function frameCheck(d,plan,cfg={}){
  const {hz=30,raw=false,other=false,speed=1,delay=0,wind=.32,flight=10,reset=true,
    pad=.1,exit=.35,missBless=false,perShot=false,intervalRound='round',cycleLag=0,autoLag=0,
    spawnLag=0,first=.37,burstSpread=1,extraRadius=.25,initialSP=0,extraTicks=0}=cfg;
  ensure(plan.length===3&&['EPb','BEP'].includes(plan.map(s=>s.code).sort().join('')),'逐帧对照仅适用于开服三速射手');
  const pos=s=>[s.cell.charCodeAt(0)-65,+s.cell.slice(1)-1];
  const ticks=s=>Math.round(s*hz);
  const dt=1/hz,firstDeploy=plan.findIndex(x=>x.code==='E');
  ensure(firstDeploy>=0&&firstDeploy<2&&new Set(plan.map(s=>s.cell)).size===3,'需要确定的天使祝福目标');
  const blessed=1-firstDeploy,party=plan.map((step,id)=>{
    const [x,y]=pos(step),source=d.pool[step.code],[dx,dy]=vectors[step.facing];
    ensure((!step.casts.length||step.code==='B')&&d.grid[y]?.[x]==='h','需要高台，仅支持蓝毒二技能手动开技');
    let earliest=step.at+source.sp-source.initial;
    for(const t of step.casts){
      ensure(t>=earliest,'毒液散射开技早于回转');
      earliest=t+source.duration+source.sp;
    }
    const area=mask=>mask.map(([a,b])=>[x+dx*a+dy*b,y+dy*a-dx*b]);
    const at=ticks(step.at+delay+(cfg.offsets?.[id]??0));
    return {id,x,y,o:source,c:step.code,at,idle:area(source.normal),active:area(source.extended),
      instructions:step.casts.map(t=>ticks(t+delay+(cfg.skillLag??0))),hp:1,last:-Infinity,ready:at+ticks(first),on:false,end:Infinity,sp:source.initial+initialSP,count:0,shred:0,casts:[]};
  });
  const lines=d.events.map((event,i)=>{
    const waypoints=d.routes[event.route][other&&event.origin==='A3'?'other':'main'];
    const coords=waypoints.map(v=>({x:v.x,y:v.y,stop:ticks(v.wait)}));
    const e=d.foes[event.id],entrance=ticks(raw?event.raw:event.time)+spawnLag;
    return {i,serial:i+1,tag:e.name,origin:event.origin,line:coords,e,entrance,hp:e.hp,
      x:coords[0].x,y:coords[0].y,idx:0,moving:entrance+coords[0].stop,done:false,
      poisonAt:Infinity,poisonEnd:-Infinity,poison:0,infectedAt:Infinity,dist:coords.length-1};
  });
  let current=0,fund=d.initial,total=0;
  const lost=[],caught=[],kills=[],spans=[],projectiles=[],trace=[],attackers=new Set();
  const capture=cfg.captureFrame;
  const inArea=(e,p)=>p.some(([x,y])=>Math.abs(e.x-x)<=.5+pad+1e-8&&Math.abs(e.y-y)<=.5+pad+1e-8);
  function hurt(e,amt,src){
    if(e.done||amt<=0)return;
    e.hp-=amt;
    if(e.hp>0)return;
    e.done=true;total++;
    kills.push({id:e.serial,by:src,at:round(current/hz),x:round(e.x),y:round(e.y)});
  }
  function move(e){
    if(current<=e.moving)return;
    let rem=e.e.speed*speed*dt;
    while(rem>1e-9&&e.idx+1<e.line.length){
      const p=e.line[e.idx+1],dis=Math.abs(p.x-e.x)+Math.abs(p.y-e.y),len=Math.min(rem,dis);
      if(Math.abs(p.x-e.x)>1e-8)e.x+=Math.sign(p.x-e.x)*len;
      else e.y+=Math.sign(p.y-e.y)*len;
      rem-=len;
      if(len+1e-9<dis)break;
      e.x=p.x;e.y=p.y;e.idx++;
      if(p.stop){e.moving=current+p.stop;break;}
    }
    const p=e.line[e.idx+1],left=p?Math.abs(p.x-e.x)+Math.abs(p.y-e.y):0;
    e.dist=p?left+e.line.length-e.idx-2:0;
    if(d.grid[Math.round(e.y)]?.[Math.round(e.x)]==='!'&&e.infectedAt===Infinity)e.infectedAt=current;
  }
  const period=t=>intervalRound==='ceil'?Math.ceil(hz*t-1e-7):intervalRound==='floor'?Math.floor(hz*t+1e-7):ticks(t);
  for(current=0;current<=330*hz&&total<lines.length;current++){
    if(current&&current%hz===0)fund=Math.min(99,fund+1);
    for(const a of party){
      if(a.at===current){
        ensure(fund>=a.o.cost,'逐帧检查费用不足');
        fund-=a.o.cost;a.last=current;
      }
      if(current<a.at)continue;
      if(current>=a.end){a.on=false;a.end=Infinity;a.released=current;}
      if(a.c==='b'||a.on)continue;
      if(current>a.at&&current!==a.released)a.sp+=dt;
      if(a.c==='B'&&current<(a.instructions[a.casts.length]??Infinity))continue;
      const offset=a.c==='B'?0:a.casts.length?cycleLag:autoLag;
      if(a.sp+1e-7>=a.o.sp+offset){
        a.on=true;a.sp=0;a.casts.push(round(current/hz));a.end=a.o.duration>0?current+ticks(a.o.duration):Infinity;
        if(reset&&current>=a.at)a.ready=current;
      }
    }
    const alive=[];
    for(const e of lines){
      if(e.done||current<e.entrance)continue;
      move(e);
      if(current>e.entrance)e.hp=Math.min(e.e.hp,e.hp+e.e.regen*dt);
      if(current>e.entrance&&(current-e.entrance)%hz===0)hurt(e,e.e.dot,'自身流失');
      if(current>e.infectedAt&&(current-e.infectedAt)%hz===0)hurt(e,d.ore.damage,'活性源石');
      if(current>=e.poisonAt&&current<=e.poisonEnd){hurt(e,e.poison,'神经毒素');e.poisonAt+=hz;}
      if(e.done)continue;
      if(e.dist<=exit){lost.push({id:e.serial,at:round(current/hz),hp:Math.ceil(e.hp)});e.done=true;total++;continue;}
      if(e.e.radius)for(const a of party){
        if(a.at>current||Math.hypot(e.x-a.x,e.y-a.y)>e.e.radius+extraRadius)continue;
        if(!attackers.has(e.serial))caught.push({id:e.serial,at:round(current/hz),target:a.o.name});
        attackers.add(e.serial);
      }
      alive.push(e);
    }
    for(let j=0;j<projectiles.length;){
      const p=projectiles[j];if(p.due>current){j++;continue;}
      projectiles.splice(j,1);
      const {a,e}=p;
      if(e.done)continue;
      let def=e.e.armor;
      if(a.c==='E'){
        const talent=a.o.parts[1];
        def=Math.max(0,def-Math.min(talent.max_stack_cnt,a.shred)*talent.def_penetrate_fixed);
        if(p.k===0||!perShot)a.shred++;
      }
      const damage=Math.floor(Math.max(.05*p.power,p.power-def)*(cfg.output??1));
      hurt(e,damage,a.o.name);
      if(e.serial===33||e.serial===35||cfg.allHits)trace.push({at:round(current/hz),id:e.serial,src:a.o.name,
        skill:p.strong,damage,hp:Math.max(0,Math.ceil(e.hp))});
      if(!e.done&&(a.c==='b'||a.c==='B')){
        if(current>e.poisonEnd){
          e.poison=a.o.parts[2].poison_damage*(1-e.e.res/100)*(p.strong&&a.c==='b'?2:1);e.poisonAt=current+hz;
        }
        e.poisonEnd=current+ticks(a.o.parts[2].duration);
      }
    }
    for(const a of party){
      if(current<a.ready||current<a.at)continue;
      const mask=a.on?a.active:a.idle;
      const candidates=alive.filter(e=>!e.done&&inArea(e,mask)).sort((a,b)=>a.dist-b.dist||a.serial-b.serial);
      if(!candidates.length)continue;
      const o=a.o;
      let speed=100,count=1,num=1,gain=0,scale=1,rate=o.interval,strong=a.on;
      if(a.id===blessed&&current>=party[firstDeploy].at&&!missBless)gain+=d.pool.E.talents[1].atk;
      if(a.c==='P'){
        if(a.on){gain+=o.params.atk;speed+=o.params.attack_speed;}
        scale+=Math.min(1,Math.max(0,((current-a.last)*30/hz-31)/45))*(o.parts[1]['attack@max_atk_scale']-1);
      }else if(a.c==='E'){
        if(current-a.last>ticks(o.parts[1].duration))a.shred=0;
        gain+=o.talents[1].atk;speed+=o.parts[0].attack_speed+o.parts[1].attack_speed;
        if(strong){
          num=o.params['attack@times'];scale=o.params['attack@atk_scale'];
          rate+=2*o.params.base_attack_time;
        }
      }else if(a.c==='B'){
        speed=o.speed;
        if(strong){gain+=o.params.atk;count=3;num=o.params['attack@times'];}
      }else{
        speed=o.speed;strong=a.count%3===2;
        if(strong){count=2;scale=o.params.atk_scale;}
      }
      a.count++;a.last=current;
      a.ready=current+period(rate*100/speed*(cfg.slow??1))+extraTicks;
      for(const [rank,e] of candidates.slice(0,count).entries()){
        const due=current+Math.max(1,ticks(wind+Math.hypot(e.x-a.x,e.y-a.y)/flight));
        const bullets=a.c==='B'&&rank>0?1:num;
        for(let k=0;k<bullets;k++)projectiles.push({a,e,k,due:due+k*burstSpread,power:Math.floor(o.atk*(1+gain))*scale,strong});
      }
    }
    // The optional viewer receives the resolved state for this exact tick.
    // Numerical searches leave this hook unset and allocate no replay.
    if(capture)capture(current,fund,party,alive,kills,projectiles,lost);
  }
  for(const u of party)spans.push({name:u.o.name,shots:u.count,trigger:u.casts});
  const performed=party.every(a=>a.c!=='B'||a.instructions.length===a.casts.length);
  return {ok:performed&&kills.length===36&&!caught.length&&!lost.length,kills:kills.length,caught,lost,
    end:kills.at(-1)?.at,spans,trace,final:kills.filter(o=>o.id>=29),throwers:kills.filter(o=>lines[o.id-1].e.radius)};
}
