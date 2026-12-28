import {cellId,rangeCells,tileFits,tileAt,arrows,label} from './src/stage.js';

// Small deterministic, non-graphical estimator for early normal maps.
// Distances are map tiles. A style request records event starts, not HP deltas at the end.
import {styleReport} from './styles/rules.js';
const eps=1e-6;
export const physical=(atk,def)=>Math.max(atk*.05,atk-def);
export const arts=(atk,res)=>Math.max(atk*.05,atk*(1-res/100));
const sq=(x,y)=>x*x+y*y;
const round=t=>Math.round(t*100)/100;
function requireThat(ok,msg){if(!ok)throw Error(msg);}
export function planUnits(ctx,ops,plan){
  const {s,ranges}=ctx;
  const byName=new Map(ops.map(o=>[o.name,o]));
  const used=new Map(),cells=new Map(),relay=ops[0]?.relay===true,maneuver=!!ops[0]?.maneuver,timed=relay||maneuver;
  requireThat(Array.isArray(plan)&&plan.length<=(timed?36:s.options.characterLimit),'出场数超过关卡部署上限');
  return plan.map((action,idx)=>{
    requireThat(Object.keys(action).every(k=>['row','col','name','facing','earliest','skillId'].includes(k)||timed&&['skillAt','retreatAt'].includes(k)),'仅允许部署操作，请检查步骤字段');
    const {name,row,col,facing}=action;
    const op=byName.get(name),loc=cellId(s,row,col);
    const prior=used.get(name),pass=(prior?.pass??0)+1;
    requireThat(op&&(timed||!prior),'缺少或重复干员 '+name);
    if(prior){
      requireThat(Number.isFinite(op.respawnTime)&&op.respawnTime>0,'缺少再部署冷却数据 '+name);
      const earliest=plan[prior.index].retreatAt+op.respawnTime;
      requireThat((action.earliest??0)+eps>=earliest,'再部署冷却未结束 '+name+'，至少等到 '+earliest+' 秒');
    }
    requireThat(Object.hasOwn(arrows,facing),'朝向无效');
    const prevCell=cells.get(loc);
    requireThat(tileFits(s,op,row,col)&&(timed||!prevCell),'非法或重复站位 '+name);
    if(action.earliest!==undefined)requireThat(Number.isFinite(action.earliest)&&action.earliest>=0,'部署时间无效');
    requireThat(!action.skillId||action.skillId===op.skill?.id,'不支持的技能 '+name);
    if(timed){
      if(prevCell)requireThat((action.earliest??0)>=prevCell.retreatAt+.5,'换位前需腾出地块，至少间隔半秒');
      if(relay)requireThat(op.relay&&op.position==='RANGED'&&op.kind!=='medic','自忍首版仅支持高台输出接力');
      if(relay&&idx)requireThat((action.earliest??0)>=plan[idx-1].retreatAt+.5,'自忍需先撤再部署，至少间隔半秒');
      if(relay&&idx<plan.length-1||action.retreatAt!=null)requireThat(Number.isFinite(action.retreatAt)&&
        action.retreatAt>(action.earliest??0)&&action.retreatAt<=600,'撤退时间缺失或无效');
      if(action.skillAt!=null){
        const skill=op.skill;
        requireThat(['安德切尔','炎熔','阿米娅','白金','夜烟','远山'].includes(name)&&
          skill?.type==='MANUAL'&&skill.recovery==='INCREASE_WITH_TIME'&&skill.duration>0&&
          Object.keys(skill.params).every(k=>['atk','attack_speed'].includes(k)),'尚未适配手动技能 '+name);
        requireThat(Number.isFinite(action.skillAt)&&action.skillAt>=(action.earliest??0)&&
          action.skillAt<(action.retreatAt??600),'开技能时刻不在站场期间');
      }
    }
    used.set(name,{index:idx,pass});cells.set(loc,action);
    const range=rangeCells(s,ranges[op.rangeId],row,col,facing);
    const mask=new Uint8Array(s.grid.length*s.grid[0].length);
    for(const id of range)mask[id]=1;
    const raised=!!s.sky&&tileAt(s,row,col).tileKey==='tile_balloon';
    const stats=prior?{...op.stats,cost:Math.floor(op.stats.cost*(1+.5*Math.min(2,pass-1)))}:
      raised?{...op.stats,block:op.airBlock}:op.stats;
    return {...op,stats,raised,row,col,loc,mask,idx,facing,earliest:action.earliest??0,cell:label(s,action),
      ...(timed?{skillAt:action.skillAt,retreatAt:action.retreatAt}:{}),
      ...(prior?{pass,previous:prior.index,baseCost:op.stats.cost}:{}),
      lucid:!!s.dream&&tileAt(s,row,col).tileKey.startsWith('tile_act56side_dream_'),
      healRange:op.kind==='food'?rangeCells(s,ranges[op.skill.range],row,col,facing):null};
  });
}

// The schedule assumes natural DP plus guaranteed refunds for relay retreats.
// An automatic vanguard can make units
// affordable earlier; the solver still waits until the printed conservative time.
const returnedDP=u=>u.kind==='charger'?u.baseCost??u.stats.cost:Math.floor(u.stats.cost/2);
export function naturalSchedule(s,units){
  const cfg=s.options,departures=[];
  let ticks=0,dp=cfg.initialCost,at=0;
  return units.map((u,i)=>{
    requireThat(u.stats.cost<=cfg.maxCost,'费用超出上限');
    at=Math.max(u.earliest??0,i?at+1:0);
    if(u.maneuver){
      for(const p of departures){
        if(p.at>at||p.applied)continue;
        const tick=Math.floor(p.at/cfg.costIncreaseTime+eps);
        dp=Math.min(cfg.maxCost,dp+Math.max(0,tick-ticks)+p.value);
        ticks=Math.max(ticks,tick);p.applied=true;
      }
    }
    let newTicks=Math.floor(at/cfg.costIncreaseTime+eps);
    dp=Math.min(cfg.maxCost,dp+newTicks-ticks+(i&&u.relay?Math.floor(units[i-1].stats.cost/2):0));
    ticks=newTicks;
    if(dp<u.stats.cost){
      ticks+=u.stats.cost-dp;
      at=ticks*cfg.costIncreaseTime;
      dp=u.stats.cost;
    }
    dp-=u.stats.cost;
    if(u.relay||u.maneuver){
      if(u.maneuver&&u.retreatAt!=null){
        departures.push({at:u.retreatAt,value:returnedDP(u)});
        departures.sort((a,b)=>a.at-b.at);
      }
      requireThat(at<(u.retreatAt??Infinity),'费用不足，无法在撤退前部署 '+u.name);
      if(u.skillAt!=null)requireThat(at+Math.max(0,u.skill.sp-u.skill.initial-u.initialBoost)<=u.skillAt+eps,'技力不足 '+u.name);
    }
    return at;
  });
}

export function simulate(ctx,ops,plan,variant={}){
  const units=planUnits(ctx,ops,plan);
  const {s,events}=ctx;
  const {
    hz=30,raw=false,delay=0,lateIndex=-1,skipSkills=false, enemyHp=1,enemySpeed=1,enemyAtk=1,
    output=1,slow=1,windup=.38,exitPad=.35,trace=false,rangeLoss=0,swap=false,
    speedShift=0,noBonusDP=false,aimBlocked=false,blockOffset=.46,capture=false,
    dozeExtra=0,deathDelay=.18,noDreamBonus=false,airRadius=.89,noAirBlock=false,noDecay=false,
    bombPhase=2.5,bombDelay=.5,sodaRamp=1
  }=variant;
  requireThat(Number.isInteger(hz)&&hz>=5&&hz<=240,'模拟步频无效');
  const times=naturalSchedule(s,units);
  const relay=units[0]?.relay===true,maneuver=!!units[0]?.maneuver,timed=relay||maneuver,actions=[];
  const styleRequest=variant.audit??units[0]?.styleRequest;
  let damageEvents=0,peakSlots=0,activeCount=0,heals=0,blockedEvents=0,externalKills=0;
  const frames=capture?[]:null, hits=capture?[]:null;
  const dt=1/hz, cfg=s.options, live=[], log=[],down=[],leaks=[],steps=[],resultEnemies=[],after=[],blasts=[];
  const note=(at,what,detail)=>{if(trace)log.push({at:round(at),what,detail});};
  let dp=Math.min(cfg.maxCost,cfg.initialCost+(noBonusDP?0:units.reduce((v,u)=>v+(u.previous==null?u.dpBonus:0),0)));
  let kills=0,miss=0,nextSpawn=0,nextUnit=0,nextDP=cfg.costIncreaseTime,t=0;
  let firstLeak=null,closest=Infinity,lowest=1,peakQueue=0;
  for(const [idx,u] of units.entries()){
    const stats=u.stats;
    u.dead=false;u.active=false;u.hp=stats.hp;u.low=stats.hp;u.blocked=0;
    u.basics=0;u.skillDamage=0;u.normalDamage=0;u.kills=0;u.dmg=0;u.heal=0;u.casts=0;u.cost=stats.cost;
    u.at=Math.max(idx?units[idx-1].at+1:0,times[idx]+(lateIndex===-1||idx===lateIndex?delay:0));
    u.sp=(u.skill?.initial??0)+(timed?u.initialBoost:0);u.ready=0;u.lock=null;u.asleepUntil=0;u.extraSP=0;u.sleeps=0;
    u.interval=Math.round(stats.interval*slow*30)/30;
  }
  function incDP(n){dp=Math.min(cfg.maxCost,dp+n);}
  function unbind(e){
    if(e.blocker){e.blocker.blocked--;e.blocker=null;}
  }
  function kill(e,u){
    e.gone=true;unbind(e);kills++;if(u)u.kills++;else externalKills++;
    if(e.doze||e.refund)after.push({e,u,at:t+deathDelay});
    if(!noBonusDP&&u?.kind==='charger')incDP(1);
    if(trace)resultEnemies.push({n:e.idx,name:e.name,spawn:round(e.spawn),at:round(t),outcome:'kill',by:u?.name??'自然损耗',remaining:round(e.left)});
  }
  function strike(e,u,scale,times=1){
    if(e.gone)return;
    const hit=u.stats.atk*output*scale*(e.flying?u.airScale:1);
    const armor=(e.def+(e.blocker?e.blockArmor:0))*(t<e.armorUntil?e.armorScale:1);
    const damage=(u.stats.arts?arts(hit,e.magicResistance):physical(hit,armor))*times;
    if(styleRequest){
      if(u.lock?.skill||u.buffUntil>t)u.skillDamage+=Math.min(e.hp,damage);
      else u.normalDamage+=Math.min(e.hp,damage);
    }
    u.dmg+=Math.min(e.hp,damage);
    e.hp-=damage;
    if(e.hp<=eps)kill(e,u);
  }
  function heal(u,v,scale){
    const value=Math.min(v.stats.hp-v.hp,u.stats.atk*output*scale);
    if(value>eps)heals++;
    v.hp+=value;u.heal+=value;
  }
  function hurt(u,e){
    const loss=e.arts?arts(e.atk*enemyAtk,u.res):physical(e.atk*enemyAtk,u.stats.def);
    if(loss>0)damageEvents++;
    u.hp=Math.max(0,u.hp-loss);
    u.low=Math.min(u.low,u.hp);lowest=Math.min(lowest,u.hp/u.stats.hp);
    if(u.hp<=eps){
      u.dead=true;u.active=false;u.leftAt=t;activeCount--;down.push(u.name);note(t,'倒下',u.name);
      for(const foe of live)if(foe.blocker===u)unbind(foe);
    }
  }
  function hitOrHeal(u,lock){
    const target=lock.target,skill=lock.skill;
    if(target.gone||target.dead)return;
    if(capture)hits.push([t,u.col,u.row,target.col,target.row,lock.heal?'heal':skill||u.buffUntil>t?'skill':'normal',u.idx]);
    if(lock.heal){
      heal(u,target,skill?u.skill.params.heal_scale:1);
      for(const extra of lock.healOthers??[])if(extra.active)heal(u,extra,1);
      return;
    }
    const k=u.kind;
    if(k==='armor'&&skill){
      target.armorUntil=t+u.skill.params.duration;
      target.armorScale=1+u.skill.params.def;
    }
    let mul=skill?u.skill.params.atk_scale:1;
    if(u.buffUntil>t)mul*=1+(u.skill.params.atk??0);
    if((k==='lord'||k==='lordStrike')&&target.blocker!==u)mul*=.8;
    if(k==='splash'||k==='splashStrike'){
      for(const e of live)if(!e.gone&&sq(e.row-target.row,e.col-target.col)<=1.05*1.05)strike(e,u,mul);
    }else{
      strike(target,u,mul,skill?u.skill.params.times??1:1);
      for(const e of lock.others??[])strike(e,u,mul);
    }
  }
  function choose(u){
    let v=null,pri=-Infinity;
    if(u.kind==='medic'||(u.kind==='food'&&!skipSkills&&u.sp+eps>=u.skill.sp)){
      for(const a of units){
        if(!a.active||a.hp>=a.stats.hp)continue;
        if(u.kind==='food'&&u.name!=='古米'&&a.hp>=a.stats.hp/2)continue;
        if(!(u.kind==='food'?u.healRange.has(a.loc):u.mask[a.loc]))continue;
        if(!v||a.hp/a.stats.hp<v.hp/v.stats.hp)v=a;
      }
      if(v){
        const healOthers=u.healCount>1?units.filter(a=>a!==v&&a.active&&a.hp<a.stats.hp&&u.mask[a.loc])
          .sort((a,b)=>a.hp/a.stats.hp-b.hp/b.stats.hp).slice(0,u.healCount-1):null;
        return {target:v,heal:true,skill:u.kind==='food',healOthers};
      }
      if(u.kind==='medic')return null;
    }
    const others=['multi','multiStrike','dualStrike'].includes(u.kind)?[]:null;
    for(const e of live){
      if(e.gone||e.flying&&!u.antiAir&&e.blocker!==u)continue;
      const blocked=e.blocker===u;
      if(!blocked && !(u.mask[e.loc] || (aimBlocked&&e.blocker&&u.mask[e.blocker.loc])))continue;
      if(!blocked&&rangeLoss>0&&Math.abs(e.fraction-.5)<rangeLoss&&u.mask[e.a]!==u.mask[e.b])continue;
      // Prefer own blocked enemies, then the operator's trait, then shortest path to exit.
      const val=(blocked?100000:0)+(u.flyingFirst&&e.flying?50000:0)+(u.armored?e.def*10:0)+(u.prefersRanged&&e.radius>0?2000:0)-e.left+(swap?e.idx:-e.idx)*.00001;
      if(others)others.push({e,val});
      if(val>pri){v=e;pri=val;}
    }
    if(!v)return null;
    const skill=!skipSkills&&u.skill?.recovery==='INCREASE_WHEN_ATTACK'&&u.skill.type==='AUTO'&&u.sp>=u.skill.sp;
    const lock={target:v,skill,heal:false};
    if(others)lock.others=others.sort((a,b)=>b.val-a.val).slice(1,u.kind==='dualStrike'?(skill?2:1):u.stats.block).map(o=>o.e);
    return lock;
  }
  function dreamBonus(u,amount){
    if(noDreamBonus||skipSkills||!u.active||u.asleepUntil>t||!u.skill?.sp||u.skill.type!=='AUTO')return;
    const old=u.sp;u.sp=Math.min(u.skill.sp*Math.max(1,u.skill.charges),u.sp+amount);
    u.extraSP+=Math.max(0,u.sp-old);
  }
  function resolveEffects(){
    while(blasts.length&&blasts[0].at<=t+eps){
      const b=blasts.shift();
      for(const u of units)if(u.active&&sq(b.row-u.row,b.col-u.col)<=1+eps){
        hurt(u,b);
        if(capture)hits.push([t,b.col,b.row,u.col,u.row,'enemy',u.idx]);
        note(t,'面包溅射',u.name);
      }
    }
    while(after.length&&after[0].at<=t+eps){
      const {e,u}=after.shift();
      if(!u.active||u.asleepUntil>t)continue;
      if(e.refund)dreamBonus(u,e.refund);
      if(e.doze){
        hurt(u,e);if(!u.active)continue;
        u.asleepUntil=t+e.doze+dozeExtra;u.lock=null;u.sleeps++;
        for(const v of live)if(v.blocker===u)unbind(v);
        note(t,'小睡',u.name+' 至 '+round(u.asleepUntil)+' 秒');
      }
    }
  }
  function updateUnit(u){
    if(!u.active)return;
    if(u.lucid&&u.nextDream<=t+eps){
      dreamBonus(u,s.dream.bonus);u.nextDream+=s.dream.period;
    }
    if(u.asleepUntil>t+eps)return;
    if(u.skillAt!=null&&!u.manualCast&&t+eps>=u.skillAt&&t-u.start+u.sp+eps>=u.skill.sp){
      u.manualCast=true;u.casts++;u.buffUntil=skipSkills?t:t+u.skill.duration;
      actions.push({action:'skill',at:round(t),name:u.name,index:u.idx,cell:u.cell,skill:u.skill.name,
        until:round(Math.min(u.buffUntil,u.retreatAt??Infinity)),kills});
      note(t,'手动技能',u.name+' '+u.skill.name);
    }
    if(!skipSkills&&(u.kind==='charge'||u.kind==='food')){
      const skill=u.skill;
      if(t>u.start+eps)u.sp=Math.min(skill.sp*skill.charges,u.sp+dt*(s.dream&&(!u.lucid||noDreamBonus)?s.dream.rate:1));
      if(u.kind==='charge'&&u.sp+eps>=skill.sp){
        u.casts++;u.sp-=skill.sp; if(!noBonusDP)incDP(skill.params.cost);
        note(t,'自动回费',u.name+' +'+skill.params.cost);
      }
    }
    if(u.lock&&t+eps>=u.lock.due){
      hitOrHeal(u,u.lock);
      if(!skipSkills&&!u.lock.skill&&u.skill?.recovery==='INCREASE_WHEN_ATTACK')u.sp++;
      u.lock=null;
    }
    if(u.lock||t+eps<u.ready)return;
    const lock=choose(u);
    if(!lock)return;
    if(!lock.heal)u.basics++;
    if(lock.skill){u.sp-=u.skill.sp;u.casts++;}
    u.ready=t+(u.buffUntil>t?Math.round(u.stats.interval*slow*30/(1+(u.skill.params.attack_speed??0)/100))/30:u.interval);
    u.lock={...lock,due:t+Math.min(u.interval*.88,windup+(u.position==='RANGED' ? .13 : 0))};
  }
  function tryBlock(e,a,b){
    if(e.flying&&(!s.sky||noAirBlock))return;
    for(const u of units){
      if(!u.active||u.asleepUntil>t+eps||u.stats.block<=u.blocked)continue;
      if(e.flying){
        if(!u.raised||sq(e.row-u.row,e.col-u.col)>airRadius*airRadius+eps)continue;
      }else{
        const p=a.distance?Math.hypot(e.row-u.row,e.col-u.col):u.loc===a.id?e.frac:u.loc===b.id?1-e.frac:9;
        if(p>blockOffset+eps)continue;
      }
      blockedEvents++;e.blocker=u;u.blocked++;
      peakQueue=Math.max(peakQueue,u.blocked);
      return;
    }
  }
  function move(e){
    const path=e.path;
    if(e.soda){
      while(e.nextDamage<=t+eps){
        if(!noDecay)e.hp-=12;
        e.nextDamage+=.1;
      }
      if(e.hp<=eps){kill(e,null);return;}
      if(e.nextSpeed<=t+eps){
        e.stacks=e.blocker?0:Math.min(25,e.stacks+1);
        e.nextSpeed+=.5;
      }
    }
    if(!e.blocker){
      const wait=e.waits[e.node]??0;
      if(wait>0&&e.waitDone!==e.node){
        if(e.waitEnd==null)e.waitEnd=t+wait;
        if(t+eps>=e.waitEnd){e.waitDone=e.node;e.waitEnd=null;}
      }
      if(e.waitEnd==null&&t>e.spawn+eps&&!(e.firing&&t<e.firing.due)){
        const travel=dt*e.speed*(e.soda?1+.3*e.stacks*sodaRamp:1);
        e.frac+=travel/(path[e.node].distance??1);
        while(e.frac>=1&&e.node<path.length-1){
          const extra=(e.frac-1)*(path[e.node].distance??1);
          e.node++;e.frac=extra/(path[e.node].distance??1);
          if(e.waits[e.node])break;
        }
      }
      e.left=path[e.node]?.distance?path[e.node].remaining-e.frac*path[e.node].distance:path.length-1-e.node-e.frac;
      closest=Math.min(closest,e.left);
      if(e.left<=exitPad||e.node>=path.length-1){
        e.gone=true;miss+=e.lifePointReduce;
        firstLeak??=round(t);
        leaks.push({at:round(t),name:e.name,route:e.route,remainingHp:Math.round(e.hp)});
        note(t,'漏怪',e.name);
        return;
      }
      const a=path[e.node],b=path[e.node+1];
      e.row=a.distance?a.y+(b.y-a.y)*e.frac:a.row+(b.row-a.row)*e.frac;
      e.col=a.distance?a.x+(b.x-a.x)*e.frac:a.col+(b.col-a.col)*e.frac;
      e.a=a.id;e.b=b.id;e.fraction=e.frac;
      e.loc=a.distance?cellId(s,Math.round(e.row),Math.round(e.col)):e.frac<.5?a.id:b.id;
      tryBlock(e,a,b);
    }
    if(e.bomb&&e.nextBlast<=t+eps){
      if(!e.blocker)blasts.push({at:t+bombDelay,row:e.row,col:e.col,atk:e.atk*2});
      e.nextBlast+=2.5;
    }
    if(e.firing&&t+eps>=e.firing.due){
      const v=e.firing.target;
      if(v.active){
        if(capture)hits.push([t,e.col,e.row,v.col,v.row,'enemy',v.idx]);
        hurt(v,e);
        if(e.cross)for(const other of units)if(other.active&&sq(other.col-v.col,other.row-v.row)===1){
          hurt(other,e);
          if(capture)hits.push([t,v.col,v.row,other.col,other.row,'enemy',other.idx]);
        }
      }
      e.firing=null;
    }
    if(e.ready>t+eps||e.firing)return;
    let target=e.blocker;
    if(!target&&e.radius>0){
      for(let idx=units.length-1;idx>=0;idx--){
        const u=units[idx];
        if(u.active&&sq(u.row-e.row,u.col-e.col)<=e.radius*e.radius){target=u;break;}
      }
    }
    if(target){
      e.firing={target,due:t+.38};
      e.ready=t+e.interval;
    }
  }

  const maxTicks=Math.round((events.at(-1).time+180)*hz);
  for(let tick=0;tick<=maxTicks;tick++){
    t=tick/hz;
    while(t+eps>=nextDP){incDP(1);nextDP+=cfg.costIncreaseTime;}
    if(timed)for(const u of units)if(u.active&&u.retreatAt!=null&&t+eps>=u.retreatAt){
      u.active=false;u.retired=true;u.leftAt=t;u.lock=null;activeCount--;
      for(const e of live)if(e.blocker===u)unbind(e);
      const refund=returnedDP(u);incDP(refund);
      actions.push({action:'retreat',at:round(t),name:u.name,index:u.idx,cell:u.cell,refund,kills});
      note(t,'撤退',u.name+' +'+refund);
    }
    while(nextUnit<units.length){
      const u=units[nextUnit];
      if(t+eps<u.at||dp<u.cost)break;
      if(timed&&(t+eps>=u.retreatAt||relay&&activeCount>0||activeCount>=cfg.characterLimit||
        units.some(a=>a.active&&a.loc===u.loc)))break;
      const old=units[u.previous];
      if(old&&(!old.retired||t+eps<old.leftAt+u.respawnTime))break;
      const movement=old?{pass:u.pass,from:old.cell,cooldown:u.respawnTime,waited:round(t-old.leftAt)}:{};
      u.active=true;u.start=t;u.ready=t+.45;u.nextDream=t+(s.dream?.period??Infinity);
      if(timed||styleRequest)peakSlots=Math.max(peakSlots,++activeCount);
      if(timed){
        actions.push({action:old?'redeploy':'deploy',at:round(t),name:u.name,index:u.idx,cell:u.cell,facing:u.facing,cost:u.cost,kills,...movement});
      }
      steps.push({n:nextUnit+1,name:u.name,operatorId:u.id,elite:u.elite,level:u.level,skillId:u.skill?.id??null,
        ...(u.profileStats?{potential:u.profileStats.potential,favor:u.profileStats.favor,gear:'none',skill:u.skill?1:null}:{}),
        skillName:u.skill?.name??null,skillType:u.skill?.type??null,skillLevel:u.skill?.level??0,cost:u.cost,dp,
        cell:u.cell,row:u.row,col:u.col,facing:u.facing,at:round(t),...movement});
      note(t,old?'再部署':'部署',u.name+' '+u.cell+arrows[u.facing]);
      dp-=u.cost;nextUnit++;
    }
    while(nextSpawn<events.length){
      const a=events[nextSpawn];
      if(t+eps<(raw?a.rawTime:a.time))break;
      const o=a.enemy;
      live.push({...o,idx:nextSpawn+1,path:a.path,route:a.route,waits:a.waits,
        spawn:t,hp:o.maxHp*enemyHp,armorUntil:-1,node:0,frac:0,blocker:null,
        nextBlast:t+bombPhase,nextDamage:t+.1,nextSpeed:t+.5,stacks:0,
        speed:o.moveSpeed*cfg.moveMultiplier*enemySpeed*(1+speedShift*(nextSpawn%2?1:-1)),
        interval:o.baseAttackTime*100/o.attackSpeed,ready:t+.3,gone:false,firing:null});
      nextSpawn++;
    }
    resolveEffects();
    for(const e of live)if(!e.gone)move(e);
    for(const u of units)updateUnit(u);
    for(let j=live.length-1;j>=0;j--)if(live[j].gone)live.splice(j,1);
    if(capture){
      frames.push({
        tick,dp,kills,leaks:leaks.length,spawned:nextSpawn,
        allies:units.map(u=>u.active?[Math.ceil(u.hp),u.blocked,u.casts,Math.max(0,round(u.asleepUntil-t)),...(timed?[u.buffUntil>t?'buff':'active']:[])]:u.dead?[0,0,u.casts,0]:u.retired?[0,0,u.casts,0,'retired']:null),
        foes:live.map(e=>[e.idx,e.col,e.row,Math.ceil(e.hp),e.blocker?.idx??-1])
      });
    }
    if(nextSpawn===events.length&&live.length===0&&!after.length&&!blasts.length)break;
  }
  const resolved=nextSpawn===events.length&&!live.length&&!after.length&&!blasts.length&&kills+leaks.length===events.length;
  const performed=!timed||units.every(u=>(u.retreatAt==null||u.retired)&&(u.skillAt==null||u.manualCast));
  const perfect=resolved&&performed&&steps.length===units.length&&leaks.length===0&&miss===0&&kills===events.length;
  const style=styleRequest?styleReport(styleRequest,{complete:resolved&&steps.length===units.length&&performed,
    stints:units.map(u=>({name:u.name,cell:u.cell,stars:u.rarity,job:u.profession,
      duration:round((u.leftAt??t)-(u.start??t)),basics:u.basics,attacks:u.basics,casts:u.casts,
      otherDamage:Math.round(u.normalDamage),skillDamage:Math.round(u.skillDamage),kills:u.kills})),
    peak:peakSlots,actions:timed?actions.length:steps.length,time:round(t),nonDeploymentActions:actions.filter(a=>!['deploy','redeploy'].includes(a.action)).length,
    damageEvents,heals,blocks:blockedEvents,externalKills,avoided:0,
    damageCoverage:!s.sky&&!s.dream,mitigationCoverage:!s.sky&&!s.dream,
    inputs:timed?actions:steps.map(x=>({name:x.name,at:x.at,action:'deploy'})),
    noRng:units.every(u=>u.randomTalent===false||u.blessingOnly===true&&peakSlots===1)?true:null}):null;
  return {perfect,resolved,kills,total:events.length,leaks:leaks.length,lives:Math.max(0,cfg.maxLifePoint-miss),
    ...(timed?{actions,peakSlots,damageEvents,performed}:{}),...(style?{style}:{}),
    ...(capture?{frames,hits,hz}:{}),
    firstLeak,time:round(t),remaining:events.length-kills-leaks.length,casualties:down,minHpFraction:round(lowest),
    closest:round(closest),peakQueue,steps,leaked:leaks,
    ...(trace?{log,resultEnemies,units:units.map(u=>({name:u.name,stats:u.stats,kills:u.kills,damage:Math.round(u.dmg),
      heal:Math.round(u.heal),casts:u.casts,low:Math.ceil(u.low),ending:Math.ceil(u.hp),
      ...(s.dream?{sleeps:u.sleeps,extraSP:round(u.extraSP)}:{})}))}:{})};
}
