import {usingStyles,styleReport,rulesFor} from '../styles/rules.js';
// An analytical H8-4 model. Coordinates x,y start at the top-left tile.
// No game process, game graphics, input automation or private API.
const EPS=1e-7;
const fix=n=>Math.round(n*100)/100;
const dirs={E:[1,0],W:[-1,0],N:[0,-1],S:[0,1]};
export function cellH(p){return String.fromCharCode(65+Math.round(p.x))+(Math.round(p.y)+1);}
export function whereH(s){
  const m=/^([A-O])([1-8])$/.exec(s);
  if(!m)throw Error('本关坐标为左上 A1 至右下 O8');
  return {x:m[1].charCodeAt(0)-65,y:+m[2]-1};
}
const near=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
const art=(a,r)=>a*Math.max(.05,1-r/100);
const phys=(a,d)=>Math.max(a*.05,a-d);
const ok=(x,m)=>{if(!x)throw Error(m);};
export function rangeH(d,at,facing,key){
  const [a,b]=dirs[facing];
  return d.ranges[key].map(p=>[at.x+a*p.col+b*p.row,at.y+b*p.col-a*p.row])
    .filter(([x,y])=>x>=0&&x<15&&y>=0&&y<8);
}
const covers=(mask,p,r=.5)=>mask.some(([x,y])=>Math.abs(x-p.x)<=r+EPS&&Math.abs(y-p.y)<=r+EPS);
export function redeployCost(base,pass){return Math.floor(base*(1+Math.min(2,pass-1)*.5));}
const anchorsH=['start','boss','first','return','open','second'];
export function availableH(plan,key){
  const count=n=>plan.filter(p=>p.name===n).length;
  if(key==='hold'||key==='top'||key==='stayCellH')return count('斩业星熊')===2;
  if(key==='keepL'||key==='stayCellL')return count('逻各斯')===2;
  if(key==='stayT'||key==='stayCellT')return count('塔露拉')===2;
  if(key==='omit')return count('斩业星熊')===1;
  return true;
}
export function contrastH(input,mode){
  const plan=structuredClone(input);
  if(mode==='late')for(const p of plan)if(p.name==='逻各斯')for(const a of p.casts??[])if(a.after==='first'||a.after==='second')a.at+=8;
  if(mode==='noT')plan.findLast(p=>p.name==='塔露拉'&&p.casts?.length)?.casts.pop();
  if(mode==='omit')return plan.filter(p=>p.name!=='斩业星熊');
  if(['stayCellH','stayCellT','stayCellL'].includes(mode)){
    const [a,b]=plan.filter(p=>p.name===({stayCellH:'斩业星熊',stayCellT:'塔露拉',stayCellL:'逻各斯'})[mode]);
    ok(a&&b,'没有可对照的二次部署');
    b.cell=a.cell;b.facing=a.facing;return plan;
  }
  const target=({hold:'斩业星熊',top:'斩业星熊',keepL:'逻各斯',stayT:'塔露拉'})[mode];
  if(target){
    const [a,b]=plan.filter(p=>p.name===target);
    ok(a&&b,'没有可对照的二次部署');
    if(mode==='top'){a.cell=b.cell;a.facing=b.facing;}
    delete a.retire;(a.casts??=[]).push(...b.casts??[]);
    return plan.filter(p=>p!==b);
  }
  return plan;
}
export function layoutH(d,plan,q={}){
  ok(Array.isArray(plan)&&plan.length>=1&&plan.length<=36,'部署次数越界');
  const units=[],cells=new Map(),names=new Set(),history=new Map(),refunds=[];
  let t=-1,ticks=0,balance=d.options.initialCost,spent=0;
  for(const [i,p] of plan.entries()){
    let raw=Object.values(d.pool).find(o=>o.name===p.name);
    ok(raw&&['T','L','H','E','U','G','X'].includes(raw.code),'未适配 '+p.name);
    ok(Object.keys(p).every(k=>['name','cell','facing','earliest','skillId','casts','retire','deployAfter'].includes(k)),'未知操作字段');
    const previous=history.get(p.name),occupied=cells.get(p.cell),pass=(previous?.pass??0)+1;
    ok(!previous||previous.retire,'同一干员需先撤退 '+p.name);
    ok(!occupied||occupied.retire,'同一地块被占用 '+p.cell);
    const pos=whereH(p.cell),tile=d.grid[pos.y][pos.x];
    const tr=q.training?.[p.name]??{},level=tr.level??Math.min(q.level??90,raw.limit),sl=tr.skillLevel??q.skillLevel??10;
    if(raw.extra&&(tr.skill===raw.extra.number||p.skillId===raw.extra.skillId))raw={...raw,...raw.extra};
    ok(!previous||previous.skillId===raw.skillId,'同一干员再部署不能切换技能');
    ok(!q.allow?.length||q.allow.includes(p.name),'不在允许名单 '+p.name);
    ok(!q.exclude?.includes(p.name)&&!q.banClasses?.includes(raw.job),'干员或职业已禁用 '+p.name);
    ok(raw.stars>=(q.minRarity??1)&&raw.stars<=(q.maxRarity??6),'星级不符合条件 '+p.name);
    ok((q.elite??2)===2&&(tr.elite??2)===2&&(tr.potential??1)===1&&(tr.trust??q.trust??true),'只实现一潜精二、信赖属性满');
    ok((tr.skill??raw.number)===raw.number&&(tr.module??raw.gear)===raw.gear,'本专项未实现其他技能或模组 '+p.name);
    ok(raw.gear==='none'||level>=(raw.stars===6?60:50),'未达到模组等级 '+p.name);
    ok(Number.isInteger(level)&&level>=1&&level<=raw.limit&&level<=(q.level??90)&&Number.isInteger(sl)&&sl>=7&&sl<=10&&sl<=(q.skillLevel??10),'等级或技能不符 '+p.name);
    ok(Object.hasOwn(dirs,p.facing)&&((raw.position==='MELEE'&&tile==='m')||(tile==='h'&&(raw.position==='RANGED'||raw.code==='G'))),'部署地块或朝向不符 '+p.name+' '+p.cell);
    const [lo,hi]=raw.stats,skill=raw.skills[sl-1];
    ok(!p.skillId||p.skillId===raw.skillId,'技能不符 '+p.name);
    ok((q.allowManualEquipped??true)||skill.kind!=='MANUAL','限制禁止手动技能');
    const stat=k=>Math.round(lo[k]+(hi[k]-lo[k])*(level-1)/(raw.limit-1))+raw.trust[k];
    const cost=redeployCost(lo.cost,pass),cooldown=lo.respawnTime;
    ok(Number.isFinite(p.earliest??0)&&(p.earliest??0)>=0,'无效部署时刻');
    if(p.deployAfter)ok(anchorsH.includes(p.deployAfter.after??'start')&&Number.isFinite(p.deployAfter.at)&&p.deployAfter.at>=0&&p.deployAfter.at<=600,'不支持的部署锚点');
    t=Math.max(t+1,p.earliest??0);
    for(const [prior,wait] of [[previous,cooldown],[occupied,.5]]){
      if(!prior)continue;
      const a=prior.retire;
      if((a.after??'start')==='start'){
        if(p.earliest!=null&&!p.deployAfter)ok(t+EPS>=a.at+wait,'未到再部署时间 '+p.name+'，至少等到 '+(a.at+wait)+' 秒');
        t=Math.max(t,a.at+wait);
      }else if(p.deployAfter?.after===a.after)ok(p.deployAfter.at+EPS>=a.at+wait,'锚点相同，未满足再部署冷却');
    }
    const inc=v=>{const now=Math.floor(v/d.options.costIncreaseTime+EPS);balance=Math.min(d.options.maxCost,balance+now-ticks);ticks=now;};
    for(const r of refunds)if(!r.used&&r.at<=t){inc(Math.max(ticks*d.options.costIncreaseTime,r.at));balance=Math.min(d.options.maxCost,balance+r.value);r.used=true;}
    inc(t);
    if(balance<cost){t=(ticks+cost-balance)*d.options.costIncreaseTime;inc(t);}
    ok(balance>=cost,'费用不足');spent+=cost;
    const casts=p.casts??[];
    ok(Array.isArray(casts)&&casts.length<=10,'技能操作太多');
    for(const a of casts){
      ok(skill.kind==='MANUAL'&&['start','boss','first','return','open','second'].includes(a.after??'start')&&
        Number.isFinite(a.at)&&a.at>=0&&a.at<=600,'技能触发条件无效 '+p.name);
      ok(a.stop==null||raw.code==='T'&&a.stop>=2&&a.stop<=skill.duration,'仅实现塔露拉提前收技能');
    }
    if(p.retire){
      const after=p.retire.after??'start';
      ok(Number.isFinite(p.retire.at)&&p.retire.at>=0&&p.retire.at<=600&&anchorsH.includes(after),'撤退条件无效');
      if(after==='start'){
        ok(p.retire.at>t,'不能在落地之前撤退');
        refunds.push({at:p.retire.at,value:Math.floor(cost/2),used:false});refunds.sort((a,b)=>a.at-b.at);
      }
    }
    const unit={i,code:raw.code,id:raw.id,name:p.name,cell:p.cell,facing:p.facing,...pos,at:t,cost,dp:balance,level,sl,pass,cooldown,
      previous:previous?.i??-1,occupant:occupied?.i??-1,deployAfter:p.deployAfter,deadline:q.finishBy??600,
      skill,skillId:raw.skillId,number:raw.number,gear:raw.gear,gearName:raw.gearName,talent:raw.talent,parts:raw.parts,casts,retire:p.retire,
      hp0:stat('maxHp')+(raw.bonus.max_hp??0),atk0:stat('atk')+(raw.bonus.atk??0),def:stat('def')+(raw.bonus.def??0),
      res0:stat('magicResistance')+(raw.bonus.magic_resistance??0),block0:tile==='h'?0:lo.blockCnt,interval:lo.baseAttackTime,
      // Y speed needs allied elemental injury. Burning Breath is a status.
      speed:lo.attackSpeed+(raw.bonus.attack_speed??0),
      normal:rangeH(d,pos,p.facing,raw.baseRange),area:rangeH(d,pos,p.facing,raw.codeRange)};
    cells.set(p.cell,unit);history.set(p.name,unit);names.add(p.name);balance-=cost;units.push(unit);
  }
  ok((q.required??[]).every(n=>names.has(n)),'必带干员未出场');
  ok(names.size>=(q.minOperators??1)&&names.size<=(q.maxOperators??12),'编队人数不符');
  const count=units.length-names.size;
  ok(count>=(q.minRedeploys??0)&&count<=(q.maxRedeploys??36),'再部署次数不符');
  ok(!q.requireMove||units.some(u=>u.previous>=0&&u.cell!==units[u.previous].cell),'未发生撤退换位');
  ok(!q.noRetreat||units.every(u=>!u.retire),'只允许无撤退方案');
  ok(spent<=(q.maxCost??999)&&t<=(q.finishBy??600),'总费或下场期限不符');
  if(usingStyles(q)){
    const r=rulesFor(q);
    ok(r.required.every(n=>names.has(n)),'指定规则中的干员未出场');
    ok(names.size<=r.limit,'编队人数超限');
    const distinct=new Set(units.map(o=>o.cell));
    ok(distinct.size>=r.minCells&&distinct.size<=r.cells&&(!r.onlyCells.length||units.every(o=>r.onlyCells.includes(o.cell))),'地块约束不符');
    ok(!r.onlyClasses.length||units.every(o=>r.onlyClasses.includes(d.pool[o.code].job)),'职业限制不符');
    ok(units.filter(o=>o.pass===1).reduce((n,u)=>n+d.pool[u.code].stars,0)<=r.maxStars,'编队总星数超限');
    units[0].requestRules=q;
  }
  return units;
}
export function runH(d,tm,opts={}){
  const {hz=30,trace=false,capture=false,step=3,raw=false,output=1,enemyHp=1,enemyAtk=1,speed=1,wind=.42,
    slow=1,regen=1,heal=1,clock=1,bulletSpeed=1.6,firstGap=1,rad=.60,projectileRadius=.27,stopLoss=false,
    blockRadius=.70709997,enemyWind=.45,triggerLag=0,shotDelay=0,ignDelay=0,includeBonus=false,
    markPenalty=.5,damageTick=true,maxTime=680}=opts;
  ok(hz>=5&&hz<=90&&Number.isInteger(hz),'步进无效');
  const dt=1/hz,frames=[],events=[],outcomes=[],leaks=[],deaths=[],actions=[],hits=[],fires=[],rain=[],balls=[],enemyQueue=[],explosions=[],live=[],civilians=[],escaped=[],neutralLoss=[],logs=[];
  const phases={start:0},stats={castDelay:0,civHits:0,damageTaken:0,projectiles:0,swallowed:0,hitAlly:0,hitCivil:0,missed:0,remnant:0,early:0,ashes:0};
  const audit=opts.audit??tm[0]?.requestRules;
  // Small, opt-in event log for comparing setup and follow-up. Exclude the
  // boss and environmental damage. Never construct visual frames here.
  const contacts=opts.contacts?[]:null;
  let incoming=0,regenerations=0,blockEvents=0;
  const killMoments=opts.measure?[]:null,bursts=opts.measure?[[],[]]:null;
  const cfg=d.options,b=d.enemies.enemy_1515_bsnake,skills=b.skills,ign=skills.Ignite,shower=skills.ScreenAttack,tiles=new Map();
  const team=tm.map(u=>({...u,active:false,dead:false,gone:false,skillOn:false,index:0,taken:0,healing:0,kills:0,damage:0,
    sp:u.skill.initial,until:-1,low:1,lowAt:0,lastHit:-100,hots:[],burnEnd:-1,burnStart:-1,burnTick:Infinity,ready:0,
    block:0,tied:0,lock:null,hp:u.hp0,max:u.hp0,base:u.atk0,at:u.at+(opts.delays?.[u.code]??opts.delay??0),nextBullet:0,
    attacks:0,direct:0,other:0,starts:0,skillHits:0,stacks:0,chargeBase:0,autocasts:0,bossDamage:[0,0],fireHits:[0,0],status:0}));
  const current={};let T,L,H,E,U,G,X;
  const updateRoster=u=>{
    current[u.code]=u;
    ({T,L,H,E,U,G,X}=current);
  };
  for(let i=1;i<team.length;i++)team[i].at=Math.max(team[i].at,team[i-1].at+.5);
  let t=0,tick=0,next=0,dp=cfg.initialCost,nextDP=cfg.costIncreaseTime,currentWave=0,start=0,waveId=0,waveTime=0,foe=null,defeated=0,totalSent=0,
    civCount=0,damaged=0,low=1,lowInfo=null,done=false,invalid=null,field=null,sequence=0,stacks=0,seed=opts.seed??4030;
  const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  let rolls=0,procCount=0;
  function triggerBonus(){
    const k=rolls++;
    switch(opts.proc){
      case 'all':return true;
      case 'first':return !phases.first;
      case 'second':return !!phases.first;
      case 'odd':return k%2===0;
      case 'even':return k%2===1;
      case 'boss':return foe&&valid(foe)&&nearAll(L,foe);
      case 'mob':return !foe||!valid(foe)||!nearAll(L,foe);
      case 'never':return false;
      default:return rnd()<L.parts[2].prob;
    }
  }
  function randomTarget(add){
    switch(opts.target){
      case 'earliest':return add[0];
      case 'latest':return add.at(-1);
      case 'boss':return add.includes(foe)?foe:add[0];
      case 'front':return add.reduce((a,b)=>a.left<=b.left?a:b);
      case 'back':return add.reduce((a,b)=>a.left>b.left?a:b);
      default:return add[Math.floor(rnd()*add.length)];
    }
  }
  const tag=(key,detail,more={})=>{if(trace||capture)events.push({at:fix(t),key,detail,...more});};
  const log=(key,detail,more={})=>{if(trace)logs.push({at:fix(t),key,detail,...more});};
  const doAction=(kind,u,extra)=>{actions.push({at:fix(t),kind,name:u.name,code:u.code,index:u.i,pass:u.pass,cell:u.cell,facing:u.facing,kills:defeated,...extra});};
  const when=a=>a?(phases[a.after??'start']??Infinity)+a.at:Infinity;
  const area=u=>u.skillOn&&u.code!=='X'?u.area:u.normal;
  const hasBurn=u=>u&&u.burnEnd>t+EPS;
  const nearAll=(u,p)=>covers(area(u),p,rad);
  const pulse=(u,e,k)=>{if(capture)hits.push([fix(t),u.x,u.y,fix(e.x),fix(e.y),k]);};
  const draw=(u,amount)=>{
    if(!u?.active||u.hp<0&&u===H&&t-u.lastHit<5)return;
    const gain=Math.max(0,Math.min(u.max-u.hp,amount));
    if(gain>0)regenerations++;u.hp+=gain;u.healing+=gain;
  };
  const echo=()=>E?.active&&E.number===3&&E.skillOn;
  function refresh(){
    for(const u of team){
      const s=u.skillOn?u.skill.params:{},bonus=echo()?E.talent[1].max_hp*E.skill.params.talent_scale:E?.active&&covers(E.normal,u)?E.talent[1].max_hp:0;
      const h=U?.active&&stacks?(u===U?U.parts[1].max_hp:u===G?U.parts[1]['ulpia_t_1[abyssal].max_hp']:0)*stacks:0;
      const a=U?.active&&stacks?(u===U?U.parts[1].atk:u===G?U.parts[1]['ulpia_t_1[abyssal].atk']:0)*stacks:0;
      const max=Math.floor((u.hp0+h)*(1+bonus+(s.max_hp??0))+EPS);
      if(u.max!==max){u.hp=u.hp>0?u.hp*max/u.max:u.hp;u.max=max;}
      u.base=Math.floor((u.atk0+a)*(1+(s.atk??0))+EPS);
      u.block=u.block0+(s.block_cnt??0)+(u===U&&stacks>=U.parts[1].add_block_cnt_stack_cnt?1:0);
      u.intervalNow=Math.round((u.interval+(s.base_attack_time??0))*slow*30*100/u.speed)/30;
    }
  }
  const frac=u=>u===H?(u.hp+2*u.max)/(3*u.max):u.hp/u.max;
  function retire(u,dead=false){
    if(u===L&&u.skillOn&&!dead&&opts.clearOnRetire)clearField();
    u.active=false;u.dead=dead;u.gone=true;u.leftAt=t;u.lock=null;u.skillOn=false;u.hots=[];
    if(!dead){
      const refund=Math.floor(u.cost/2);
      dp=Math.min(cfg.maxCost,dp+refund);doAction('retreat',u,{dp,refund,readyAt:fix(t+u.cooldown),after:u.retire.after??'start',delta:u.retire.at});
    }
    for(const e of live)if(e.blocker===u)free(e);
    if(dead)deaths.push({at:fix(t),name:u.name});
    tag(dead?'倒下':'撤退',u.name);
    if(u===U)stacks=0;
    refresh();
  }
  function hurt(u,attack,type,cause,e=null){
    if(!u?.active)return;
    let res=u.res0;
    if(u===H)res+=H.parts[1].min_magic_resistance*Math.min(1,(1-Math.max(0,u.hp)/u.max)/(1-H.parts[1].min_hp_ratio));
    const loss=(type==='true'?attack:(type==='arts'?art(attack,res):phys(attack,u.def))*
      ((u===U||u===G)&&G?.active?1-G.parts[1].damage_resistance:u===X&&!u.kills?1-u.talent[1].damage_resistance:1));
    if(u===U&&(cause!=='灼息'||damageTick)){
      const a=U.talent[0];draw(U,(u.hp<u.max*a.hp_ratio?a.value2:a.value1)*(u.skillOn?u.skill.params.talent_scale:1)*regen);
    }
    u.hp-=loss;u.lastHit=t;u.taken+=loss;
    if(loss>EPS)incoming++;
    stats.damageTaken+=loss;
    const f=frac(u);
    if(f<u.low){u.low=f;u.lowAt=t;}
    if(f<low){low=f;lowInfo={at:fix(t),name:u.name,hp:Math.ceil(u.hp),max:u.max,cause};}
    if(e)pulse(e,u,'hit');
    if(trace&&cause!=='灼息')log(cause,u.name,{hp:Math.ceil(u.hp),loss:Math.round(loss)});
    if(u===H&&u.hp<=0&&!u.status){u.status=1;tag('我执',u.name);}
    if(f<=EPS)retire(u,true);
  }
  function burn(u){
    if(!u.active)return;
    if(!hasBurn(u)||opts.resetBurn){u.burnStart=t;u.burnTick=t+1;}
    u.burnEnd=t+ign['dragon_fire.duration'];tag('灼息',u.name);
  }
  function harmCivil(c,amount,cause){
    if(c.gone)return;
    if(!c.wounded){damaged++;c.wounded=true;}
    stats.civHits++;c.hp-=amount;tag('平民受伤',cause+' #'+c.id,{row:cellH(c),hp:Math.ceil(c.hp)});
    if(c.hp<=EPS){c.gone=true;neutralLoss.push({at:fix(t),id:c.id,cause});}
  }
  function free(e){if(e.blocker){e.blocker.tied--;e.blocker=null;}}
  function gone(e,u,cause=''){
    if(e.gone)return;
    free(e);
    if(e===foe){
      const first=e.phase===1;
      const label=first?'first':'second';phases[label]=t;
      tag(first?'第一条血归零':'第二条血归零',cellH(e),{x:fix(e.x),y:fix(e.y),source:u?.name??cause});
      e.phase=first?0:3;e.hp=0;e.firing=null;e.rainAt=t+5+(opts.rainShift??0);e.hideEnd=e.rainAt+shower.duration;e.nextSummon=Infinity;
      e.stageHits=0;e.burn=0;e.burstEnd=0;e.logosEnd=0;e.erosion=0;e.necroEnd=0;e.melted=0;
      return;
    }
    if(e.kind==='stone'){e.gone=true;stats.ashes++;tag('聚合体消失',cellH(e));return;}
    e.gone=true;defeated++;
    if(killMoments)killMoments.push([fix(t),u?.i??-1]);
    if(u)u.kills++;
    if(u===X&&u?.active&&u.kills===1){if(u.hp<u.max)regenerations++;u.hp=u.max;u.recast=t+(opts.texasLag??.2);}
    if(U?.active&&(u===U||u===G)&&stacks<U.parts[1].max_stack_cnt){stacks++;refresh();}
    if(trace||capture)outcomes.push({id:e.id,at:fix(t),by:u?.name??cause,name:e.name,cell:cellH(e)});
  }
  function valid(e){return !e.gone&&(e!==foe||e.phase===1||e.phase===2&&t+EPS>=e.immune);}
  function hit(u,e,amount,type,origin='',scale=1){
    if(!valid(e))return;
    // Logos's 2nd talent also benefits the triggering hit. Its fixed
    // addition is applied after the skill multiplier and before RES.
    const debuff=t<e.logosEnd||u===L&&type==='arts'&&L;
    const res=(e.res+(debuff?L.talent[1].magic_resistance:0)+(t<e.burstEnd?d.element.resist:0))*(t<e.texUntil?e.texScale:1);
    let dmg=type==='arts'?art(amount+(debuff?L.talent[1].atk_addition:0),res):type==='phys'?phys(amount,e.def):amount;
    dmg*=scale*output;
    if(e===foe&&hasBurn(u)&&origin!=='灼燃'&&origin!=='凋亡')dmg*=markPenalty;
    const actual=Math.max(0,Math.min(e.hp,dmg));
    if(contacts&&u&&actual>EPS&&e!==foe&&e.kind!=='stone'){
      contacts.push({at:fix(t),id:e.id,index:u.i,code:u.code,source:origin,
        cast:u.skillOn&&u.index?u.index-1:null,lethal:e.hp-dmg<=EPS,cell:cellH(e)});
    }
    if(u&&audit){
      const bySkill=origin==='簇火'||origin==='阵雨连绵'||u.skillOn&&['普攻','地狱变相'].includes(origin);
      if(bySkill)u.direct+=actual;else u.other+=actual;
    }
    if(u){u.damage+=actual;if(e===foe)u.bossDamage[e.phase-1]+=actual;}
    if(e===foe&&bursts)bursts[e.phase-1].push([fix(t),actual,u?.i??-1]);
    if(e===foe&&trace)log('命中黑蛇',u?.name??origin,{phase:e.phase,damage:Math.round(dmg),hp:Math.max(0,Math.ceil(e.hp-dmg)),source:origin});
    e.hp-=dmg;
    if(e.hp<=EPS){gone(e,u,origin);return;}
    if(u===L&&type==='arts'){
      e.logosEnd=t+L.talent[1].duration;
      if(!opts.noElement&&t>=e.necroEnd&&t>=e.burstEnd){
        e.erosion+=actual*L.parts[1].ep_damage_ratio;
        if(e.erosion>=(e===foe?2000:1000)){
          e.necroEnd=t+d.element.necro.duration;e.necroTick=t+d.element.necro.interval;
          e.erosion=e.burn=0;tag('凋亡爆发',e.name);
        }
      }
    }
    if(!opts.noElement&&u===T&&type==='arts'&&t>=e.burstEnd&&t>=e.necroEnd&&origin!=='灼燃'){
      e.burn+=actual*u.talent[0].ep_damage_ratio;
      if(e.burn>=(e===foe?2000:1000)){
        e.burstEnd=t+d.element.duration;e.burn=e.erosion=0;e.trailUntil=t+5;
        tag('灼燃爆发',e.name);hit(T,e,d.element.heat,'element','灼燃');
      }
    }
  }

  function spawn(a){
    const p=d.routes[a.route],o=d.enemies[a.key],first=p[0],civil=a.civil;
    const e={id:a.id,kind:o.kind,name:o.name,path:p,x:first.x,y:first.y,node:0,walk:0,left:first.left,wait:t+first.wait,spawn:t,air:o.fly,
      speed:o.moveSpeed*cfg.moveMultiplier*(civil?1:o.kind==='boss'?opts.bossSpeed??1:speed),res:o.magicResistance??0,def:o.def,
      max:o.maxHp*(civil?1:enemyHp),hp:o.maxHp*(civil?1:enemyHp),atk:o.atk*enemyAtk,period:o.baseAttackTime??0,range:o.radius,
      ready:t+.3,slowUntil:0,dead:false,gone:false,blocker:null,firing:null,phase:1,immune:0,logosEnd:0,burn:0,burstEnd:0,necroEnd:0,erosion:0};
    if(civil){civCount++;civilians.push(e);tag('平民进入','第 '+civCount+' 位 · '+cellH(e));return;}
    totalSent++;
    if(e.kind==='boss'){
      foe=e;phases.boss=t;tag('黑蛇登场','B2 → C2');
      e.ignite=t+ign.initial+ignDelay;e.boom=t+skills.DragonFireExplode.initial+ignDelay;e.nextSummon=Infinity;
    }
    live.push(e);
  }
  function arrivals(){
    const w=d.waves[currentWave];
    while(w&&waveId<w.spawns.length&&start+w.spawns[waveId][raw?'raw':'time']<=t+EPS)spawn(w.spawns[waveId++]);
    if(!w||waveId<w.spawns.length||t<start+w[raw?'rawFinish':'finish']-EPS)return;
    // Non-hostile civilians do not block escalation. The boss releases
    // its current wave on each HP bar, but other hostiles must be resolved.
    if(currentWave<2&&((currentWave===0?phases.first:phases.second)==null||
      live.some(e=>e!==foe&&e.kind!=='stone'&&!e.gone)))return;
    if(currentWave<2){
      start=t;currentWave++;waveId=0;phases['wave'+(currentWave+1)]=t;
      tag('新一批平民','第 '+(currentWave+1)+' 批');
    }
  }
  function advance(e,neutral=false){
    if(e.blocker||e.kind==='stone')return;
    const hold=e.wait>t+EPS||(e.firing&&e.firing.stop);
    const path=e.path;
    if(!hold&&t>e.spawn+EPS){
      e.walk+=dt*e.speed*(t<e.slowUntil?.2:1);
      while(e.node<path.length-1&&e.walk+EPS>=path[e.node].length){
        e.walk-=path[e.node++].length;
        if(path[e.node].wait){e.wait=t+path[e.node].wait;e.walk=0;break;}
      }
    }
    const p=path[e.node],q=path[e.node+1]??p;
    e.x=p.x+Math.sign(q.x-p.x)*e.walk;e.y=p.y+Math.sign(q.y-p.y)*e.walk;
    e.left=(p.left??0)-e.walk;
    if(e.left<=(opts.exitPad??.36)){
      e.gone=true;
      if(neutral){escaped.push({id:e.id,at:fix(t),hp:Math.ceil(e.hp)});tag('平民撤离',cellH(e));}
      else {leaks.push({at:fix(t),name:e.name,id:e.id,cell:cellH(e),hp:Math.ceil(e.hp)});tag('漏怪',e.name);}
      return;
    }
    if(neutral||e.air||e===foe&&t<e.immune&&opts.bossPass)return;
    for(const u of team){
      if(!u.active||u.tied>=u.block||near(u,e)>blockRadius**2)continue;
      e.blocker=u;u.tied++;blockEvents++;
      if(e===foe){phases['block'+e.phase]=t;tag('阻挡黑蛇',u.name+' · '+u.cell);}
      break;
    }
  }
  function enemyTurn(e){
    if(e.gone||e.kind==='stone'||e===foe&&![1,2].includes(e.phase))return;
    advance(e);if(e.gone)return;
    if(e.firing&&t+EPS>=e.firing.due){
      const {target,amount}=e.firing;e.firing=null;
      if(e.air){
        explosions.push({due:t+3,x:target.x,y:target.y,amount});
      }else if(target.kind==='civil'&&!target.gone)harmCivil(target,e.kind==='caster'?amount:phys(amount,target.def),e.name);
      else if(target.active){
        hurt(target,amount,e===foe?'true':e.kind==='caster'?'arts':'phys',e.name,e);
        if(e===foe)burn(target);
      }
    }
    if(e.firing||e.ready>t+EPS)return;
    let target=e.blocker;
    const reach=e.range+(opts.collision??.25);
    if(!target&&(e.kind==='caster'||e.kind==='guard')){
      target=civilians.find(c=>!c.gone&&near(e,c)<=(e.kind==='guard'?2.4:reach)**2);
    }
    if(!target&&e.range>0){
      for(let i=team.length-1;i>=0;i--){
        const u=team[i];if(u.active&&near(e,u)<=reach*reach){target=u;break;}
      }
    }
    if(!target)return;
    e.ready=t+e.period*(opts.enemyInterval??1);
    const factor=t<e.necroEnd?1+d.element.necro.atk_down*((e.necroEnd-t)/d.element.necro.duration):1;
    e.firing={target,amount:e.atk*factor,due:t+enemyWind,stop:true};
  }
  function newVolley(stage){
    const first=stage===1;
    const startAt=t+firstGap;
    const list={start:t,phase:stage,first:startAt,end:t+shower.duration,created:0,clean:0,pass:0,blocked:0,civil:0,rows:{},last:-1};
    for(let y=1;y<=6;y++)list.rows[y+1]={removed:0,ally:0,civil:0,passed:0};
    rain.push(list);
    phases[first?'rain1':'rain2']=t;tag('第'+(first?'一':'二')+'轮火雨','每两秒一列，共十列');
  }
  function bossTurn(){
    const e=foe;
    if(!e||e.gone)return;
    if(e.phase===0||e.phase===3){
      const first=e.phase===0;
      if(t+EPS>=e.rainAt){
        newVolley(first?1:2);e.rainAt=Infinity;
      }
      if(t+EPS>=e.hideEnd){
        if(!first){
          e.gone=true;defeated++;phases.end=t;
          if(trace||capture)outcomes.push({id:e.id,at:fix(t),by:'第二轮火雨结束',name:e.name,cell:cellH(e)});
          tag('黑蛇退场','两轮火雨结束');return;
        }
        e.phase=2;e.atk*=1.5;e.max*=1.5;e.hp=e.max;e.immune=t+shower.invincible+(opts.extraImmune??0);
        phases.return=t;phases.open=e.immune;e.ready=t+.45;e.ignite=t+ign.initial+ignDelay;e.boom=t+skills.DragonFireExplode.initial+ignDelay;
        e.nextSummon=t+skills.SummonFlame.initial+(opts.summonShift??0);
        tag('狂暴阶段','黑蛇重现，仍有 '+shower.invincible+' 秒无敌');return;
      }
      return;
    }
    if(e.phase===2&&t+EPS>=e.immune&&!e.exposed){tag('无敌结束','第二条血开放');e.exposed=true;}
    if(t+EPS>=e.nextSummon){
      stats.remnant++;tag('召唤分支','能量聚合体 · 待复核');
      // Do not certify simulations that require unmodeled aggregate shots.
      e.nextSummon+=skills.SummonFlame.cooldown;
    }
    if(t+EPS>=e.ignite){
      e.ignite=t+ign.cooldown;
      const targets=team.filter(u=>u.active&&!hasBurn(u)).sort((a,b)=>b.i-a.i).slice(0,2);
      for(const u of targets)burn(u);
      tag('点燃',targets.map(u=>u.name).join(' / '));
    }
    if(t+EPS>=e.boom){
      e.boom=t+skills.DragonFireExplode.cooldown;
      const targets=team.filter(u=>u.active&&hasBurn(u));
      tag('引爆',targets.map(u=>u.name).join(' / '));
      for(const u of targets){
        hurt(u,e.atk,'arts','引爆',e);u.burnEnd=t;
        for(const v of team)if(v!==u&&v.active&&near(u,v)<=1+EPS){
          hurt(v,e.atk,'arts','引爆波及',u);burn(v);
        }
      }
    }
  }
  function hitBall(ball,actor,player){
    const hit=ball.vol,record=hit.rows[ball.y+1];
    if(player){
      hit.blocked++;record.ally++;stats.hitAlly++;
      actor.fireHits[hit.phase-1]++;
      hurt(actor,ball.damage,'arts','火雨',ball);
    }else{
      hit.civil++;record.civil++;stats.hitCivil++;harmCivil(actor,ball.damage,'火雨');
    }
  }
  function fieldAt(z){return L?.active&&L.skillOn&&covers(L.area,z,.5);}
  function clearField(){
    let n=0;
    for(const a of balls){
      if(a.out||!covers(L.area,a,.5)||opts.noErase)continue;
      a.out=true;a.vol.clean++;a.vol.rows[a.y+1].removed++;stats.swallowed++;n++;
    }
    if(n)tag('清除火球','逻各斯 · '+n+' 枚',{number:n});
  }
  function weather(){
    for(const v of rain)while(v.created<shower.trig_cnt&&t+EPS>=v.first+v.created*shower.interval){
      const id=++v.created;v.last=t;
      for(let y=1;y<=6;y++){
        balls.push({x:opts.ballStart??0,y,damage:b.atk*enemyAtk*(v.phase===1?(opts.rain1Atk??1.5):1.5),vol:v,out:false,id});
        stats.projectiles++;
      }
    }
    for(let j=balls.length-1;j>=0;j--){
      const a=balls[j];if(a.out){balls.splice(j,1);continue;}
      const slow=fieldAt(a)&&!opts.noSlow;
      a.x+=dt*bulletSpeed*(slow?L.skill.params.projectile_move_scale:1);
      let victim=null,x=100;
      for(const u of team)if(u.active&&u.y===a.y&&Math.abs(a.x-u.x)<=projectileRadius&&u.x<x){victim=u;x=u.x;}
      for(const c of civilians)if(!c.gone&&near(a,c)<=projectileRadius**2&&c.x<x){victim=c;x=c.x;}
      if(victim){hitBall(a,victim,!victim.kind);balls.splice(j,1);}
      else if(a.x>14.5){a.vol.pass++;a.vol.rows[a.y+1].passed++;stats.missed++;balls.splice(j,1);}
    }
    for(let i=explosions.length-1;i>=0;i--){
      const m=explosions[i];if(t+EPS<m.due)continue;
      for(const u of team)if(u.active&&near(u,m)<=(1.2+(opts.dronePad??0))**2)hurt(u,m.amount,'phys','无人机溅射',m);
      for(const c of civilians)if(!c.gone&&near(c,m)<=1.2**2)harmCivil(c,phys(m.amount,c.def),'无人机溅射');
      explosions.splice(i,1);
    }
  }

  function fireBurst(){
    if(!T?.skillOn||!T.active||t+EPS<T.nextBullet||opts.skipWaves)return;
    const s=T.skill.params,over=t+EPS>=T.lastCast+T.skill.duration*.5;
    const [dx,dy]=dirs[T.facing],vertical=dx===0;
    const half=over?s.overload_half_width:s.normal_half_width,source=vertical?T.x:T.y;
    const side=vertical?7:14,sgn=dx||dy;
    const from=Math.min(side,Math.max(0,(vertical?T.y:T.x)-sgn*11));
    const amount=T.base*s.heatwave_atk_scale*(opts.noArcane?1:1+T.arcane);
    T.skillHits++;const salvo=++sequence;
    for(let k=Math.max(0,source-half);k<=Math.min(source+half,vertical?14:7);k++)
      fires.push({x:vertical?k:from,y:vertical?from:k,dx,dy,amount,salvo,owner:T});
    T.nextBullet+=over?s.overload_interval:80/30;
    if(over&&!T.over){T.over=true;tag('过载','我方火雨加速');}
  }
  function runFires(){
    if(!fires.length)return;
    const s=T.skill.params;
    for(let i=fires.length-1;i>=0;i--){
      const f=fires[i];f.x+=dt*s.wave_speed*f.dx;f.y+=dt*s.wave_speed*f.dy;
      if(f.x<-.95||f.x>14.95||f.y<-.95||f.y>7.95){fires.splice(i,1);continue;}
      let first=null,dist=Infinity;
      for(const e of live){
        if(!valid(e)||e.air&&opts.noFireAir)continue;
        const dst=near(f,e);
        if(dst<=((opts.talRadius??s.projectile_range+.10)**2)+EPS&&dst<dist){first=e;dist=dst;}
      }
      if(!first)continue;
      for(const e of live)if(valid(e)&&(!e.air||!opts.noFireAir)&&near(e,first)<=s.range_radius**2+EPS){
        const scale=e.lastWave===f.salvo?s.same_wave_repeat_damage_scale:1;e.lastWave=f.salvo;
        hit(f.owner,e,f.amount,t<e.burstEnd?'element':'arts','簇火',scale);pulse(first,e,'flame');
      }
      fires.splice(i,1);
    }
  }
  function elements(){
    if(opts.noElement)return;
    for(const e of live){
      if(!valid(e))continue;
      if(e.necroEnd>0&&t<=e.necroEnd+EPS&&t>=e.necroTick-EPS){
        e.necroTick+=d.element.necro.interval;hit(L,e,d.element.necro.damage,'element','凋亡');
      }
      if(e.trailUntil>t&&T?.active&&!opts.noTrail){
        const x=Math.round(e.x),y=Math.round(e.y),key=y*15+x;
        if(['m','.','S','E'].includes(d.grid[y]?.[x])){
          const a=tiles.get(key);
          if(a)a.end=t+T.talent[1].field_duration;
          else tiles.set(key,{x,y,next:t+T.talent[1].field_interval,end:t+T.talent[1].field_duration});
        }
      }
    }
    for(const [key,m] of tiles){
      if(t>m.end+EPS||!T?.active){tiles.delete(key);continue;}
      if(t+EPS<m.next)continue;
      m.next+=T.talent[1].field_interval;
      for(const e of live)if(!e.air&&valid(e)&&Math.round(e.x)===m.x&&Math.round(e.y)===m.y)
        hit(T,e,T.base*T.talent[1].field_atk_scale,'arts','足迹');
    }
  }
  function cast(u){
    const skill=u.skill,a=u.casts[u.index];
    if(u.skillOn||u.sp+EPS<skill.cost)return;
    if(skill.kind==='AUTO'&&u!==G){
      u.autocasts++;u.skillOn=true;u.until=Infinity;u.sp=0;refresh();tag('自动开启',u.name+' · '+skill.name);return;
    }
    if(!a||t+EPS<when(a)+triggerLag+(opts.offsets?.[u.code]?.[u.index]??0))return;
    const delay=fix(t-when(a));
    stats.castDelay=Math.max(stats.castDelay,delay);
    u.index++;u.lastCast=t;u.sp=0;u.skillOn=true;u.until=t+(a.stop??skill.duration);
    if(u===T){u.nextBullet=t+(opts.firstFire??.3);u.over=false;u.lock=null;}
    refresh();tag('手动开技',u.name+' · '+skill.name,{name:u.name,index:u.index,at:fix(t)});
    doAction('skill',u,{name:u.name,skill:skill.name,number:u.number,after:a.after??'start',delta:a.at,until:fix(u.until),late:delay});
  }
  function texasAtk(u){
    const alone=!team.some(a=>a.active&&a!==u&&near(u,a)===1);
    return u.atk0*(1+(u.skillOn?u.parts[1].atk+u.skill.params.atk:0)+(alone?u.parts[0].atk:0));
  }
  function texasPulse(u){
    const params=u.skill.params;
    u.autocasts++;u.skillOn=true;u.until=t+u.skill.duration;u.recast=Infinity;
    for(const e of live)if(valid(e)&&!e.air&&covers(u.area,e,rad)){
      if(!opts.noTexasDebuff){e.texUntil=t+params.debuff_duration;e.texScale=1+params.magic_resistance;}
      hit(u,e,texasAtk(u)*params.atk_scale,'arts','阵雨连绵');pulse(u,e,'atk');
    }
    tag('落地技能',u.name+' · '+u.cell);
  }
  let peak=0,lastDeployment=-1,redeployed=0,movements=0;
  function unitTimers(){
    while(t+EPS>=nextDP){dp=Math.min(cfg.maxCost,dp+1);nextDP+=cfg.costIncreaseTime;}
    for(const u of team)if(u.active&&u.retire&&t>=when(u.retire)+(opts.exitOffsets?.[u.code]??opts.retreatDelay??0)-EPS)retire(u);
    while(next<team.length&&team[next].at<=t+EPS&&dp>=team[next].cost){
      const u=team[next],old=team[u.previous],atCell=team[u.occupant];
      if(t+EPS<lastDeployment+.5||u.deployAfter&&t+EPS<when(u.deployAfter)+(opts.deployLag??0))break;
      if(old&&(!old.gone||t+EPS<old.leftAt+u.cooldown))break;
      if(atCell&&(!atCell.gone||t+EPS<atCell.leftAt+.5))break;
      if(team.filter(a=>a.active).length>=cfg.characterLimit)break;
      if(u.retire&&when(u.retire)<=t+EPS||t>u.deadline+EPS){invalid='部署时机无效 '+u.name;break;}
      next++;lastDeployment=t;updateRoster(u);
      u.active=true;u.entered=t;u.since=t;u.ready=t+.4;u.arcane=0;u.lastAtk=t;u.nextArc=t+3;
      if(old){redeployed++;if(old.cell!==u.cell)movements++;}
      peak=Math.max(peak,team.filter(a=>a.active).length);
      doAction(old?'redeploy':'deploy',u,{dp,cost:u.cost,from:old?.cell,cooldown:old?u.cooldown:undefined,
        waited:old?fix(t-old.leftAt):undefined,after:u.deployAfter?.after,delta:u.deployAfter?.at});
      dp-=u.cost;
      tag(old?'再部署':'部署',u.name+' · '+u.cell,{x:u.x,y:u.y,name:u.name});
      refresh();
      if(u===X)texasPulse(u);
    }
    for(const u of team)if(u.active){
      if(u.skillOn&&t+EPS>=u.until){
        if(u===L)clearField();
        u.skillOn=false;u.since=t;refresh();
        if(u===T&&u.casts[u.index-1]?.stop&&u.casts[u.index-1].stop<u.skill.duration)doAction('stop',u,{skill:u.skill.name});
        tag('技能结束',u.name);
        if(u===H&&u.hp<=-2*u.max){retire(u,true);continue;}
      }
      if(G?.active&&(u===U||u===G))draw(u,u.max*G.parts[1].hp_recovery_per_sec_by_max_hp_ratio*regen*dt);
      if(u===H&&u.hp<=0&&t-u.lastHit>=H.talent[0]['hsgma2_t_1[heal].interval']){
        regenerations++;u.hp+=u.max*.05*dt*regen;
        if(u.hp>0){u.status=0;tag('我执结束',u.name);}
      }
      if(t+EPS>=u.burnTick&&hasBurn(u)){
        const loss=ign['dragon_fire.baseDamage']+ign['dragon_fire.addOnDamage']*Math.min(1,(t-u.burnStart)/ign['dragon_fire.addOnDuration']);
        hurt(u,loss*(opts.dot??1),'true','灼息');u.burnTick+=1;
      }
      if(!u.active)continue;
      if(u===T&&t>=u.nextArc-EPS){
        T.arcane=Math.min(T.talent[0].arcane_max,T.arcane+T.talent[0].arcane_step);
        T.nextArc=t+T.talent[0].arcane_step_interval;
      }
      for(let j=u.hots.length-1;j>=0;j--){
        const h=u.hots[j];
        if(t+EPS<h.next)continue;
        if(u!==H||u.hp>0)draw(u,h.amount);
        h.next++;if(!--h.count)u.hots.splice(j,1);
      }
      if(u===X&&t+EPS>=u.recast)texasPulse(u);
      if(!u.skillOn&&t>u.since+EPS&&t>=(u.spLock??0)){
        u.sp=Math.min(u.skill.cost*(u===G?u.skill.params.cnt:1),u.sp+dt*clock);
      }
      cast(u);
    }
  }
  function choose(u){
    const medic=u===E;
    const list=[];
    if(medic){
      for(const a of team)if(a.active&&a.hp>0&&a.hp<a.max-EPS&&(echo()||nearAll(u,a)))list.push(a);
      list.sort((a,b)=>a.hp/a.max-b.hp/b.max);
      return echo()?list:list.slice(0,u.skillOn?2:1);
    }
    if(u===T&&u.skillOn)return list;
    const air=u===L||u===G||u===H&&u.skillOn;
    for(const e of live)if(valid(e)&&(!e.air||air)&&(e.blocker===u||nearAll(u,e)))list.push(e);
    const score=e=>(e.blocker===u?10000:0)+(e.kind==='stone'?500:0)-e.left-e.id*.0001;
    list.sort((a,b)=>score(b)-score(a));
    const cap=u===U?u.block:u.skillOn?u.skill.params['attack@max_target']??1:1;
    return list.slice(0,cap);
  }
  function tend(e,amount,grant=true){
    if(!e?.active||e.hp<=0)return;
    draw(e,amount);pulse(E,e,'heal');
    if(grant){
      const b=E.parts[1];
      if(e.hots.length>=b.max_stack_cnt)e.hots.shift();
      e.hots.push({next:t+1,count:b.duration,amount:b.heal_scale*amount});
    }
  }
  function execute(u,lock){
    const buff=u.skillOn?u.skill.params:{};
    if(u===E&&echo()){
      const selected=new Set();
      for(let j=0;j<5;j++){
        const targets=choose(u);
        const v=targets.find(e=>!selected.has(e))??targets[0];
        if(!v)break;
        selected.add(v);
        tend(v,heal*u.base*u.skill.params['attack@heal_scale'],!opts.noEchoHoT);
      }
      return;
    }
    for(const e of lock.targets){
      if(u===E){tend(e,heal*u.base);continue;}
      if(!valid(e))continue;
      pulse(u,e,'atk');
      if(u===H){
        const extra=Math.min(1,(1-Math.max(0,u.hp)/u.max)/(1-u.parts[1].min_hp_ratio));
        const atk=u.atk0*(1+(buff.atk??0)+extra*u.parts[1].min_atk+(extra>=1?u.parts[1].atk:0));
        for(let k=0;k<(u.skillOn?2:1);k++){
          hit(u,e,atk,u.skillOn?'arts':'phys','地狱变相');
          hit(u,e,atk*u.parts[0].atk_scale,'arts','无迹');
        }
      }else if(u===U)hit(u,e,u.base,'phys','普攻',e.blocker?u.parts[0].damage_scale:1);
      else if(u===G)hit(u,e,u.base*(lock.hook?u.skill.params.atk_scale:1)*(e.kind!=='drone'&&e!==foe?u.talent[1].atk_scale:1),'phys','普攻');
      else if(u===T)hit(u,e,u.base*(1+u.arcane),'arts','普攻');
      else if(u===L){
        hit(u,e,u.base,'arts','普攻');
        if(includeBonus&&triggerBonus()){
          const add=live.filter(o=>valid(o)&&nearAll(L,o));
          if(add.length){procCount++;const z=randomTarget(add);hit(L,z,u.base*L.parts[2].atk_scale,'arts','语汇演化');
            if(t<z.necroEnd)hit(L,z,u.base*L.parts[2].element_atk_scale,'element','语汇演化');
            z.slowUntil=t+L.parts[2].sluggish;}
        }
      }else if(u===X){
        if(u.skillOn)for(let k=0;k<2;k++)hit(u,e,texasAtk(u),'arts','阵雨连绵');
        else hit(u,e,texasAtk(u),'phys','普攻');
      }
    }
  }
  function action(u){
    if(!u.active)return;
    if(u.lock&&t>=u.lock.due-EPS){execute(u,u.lock);u.lock=null;}
    if(t+EPS<u.ready||u.lock)return;
    const targets=choose(u);if(!targets.length)return;
    const hook=u===G&&u.sp>=G.skill.cost&&!opts.noHook;
    if(hook){u.autocasts++;u.sp-=u.skill.cost;u.spLock=t+1.25;}
    u.lock={targets,hook,due:t+Math.min(u.intervalNow*.87,wind+(u.block0?0:.17)+shotDelay)};
    if(u===T){u.arcane=Math.max(0,u.arcane-u.talent[0].arcane_step);u.lastAtk=t;u.nextArc=t+3;}
    if(u!==E)u.starts++;
    u.attacks++;u.ready=t+u.intervalNow/(u===X&&!u.kills?1+u.talent[1].attack_speed/100:1);
  }
  function takeFrame(){
    frames.push({t:fix(t),dp,k: defeated,wave:currentWave+1,safe:escaped.length,loss:neutralLoss.length,injured:damaged,leak:leaks.length,
      team:team.map(u=>!u.active?u.dead?[0,0,0,0,0,0]:null:[Math.ceil(u.hp),u.max,u.skillOn?Math.ceil(u.until===Infinity?-1:u.until-t):0,Math.floor(u.sp),u.tied,hasBurn(u)?Math.ceil(u.burnEnd-t):0]),
      boss:foe&&!foe.gone?[fix(foe.x),fix(foe.y),Math.ceil(foe.hp),foe.max,foe.phase,foe.phase===2?Math.ceil(Math.max(0,foe.immune-t)):0]:null,
      mob:live.filter(e=>e!==foe&&!e.gone).map(e=>[e.id,fix(e.x),fix(e.y),e.kind,Math.ceil(e.hp),e.max,e.blocker?.i??-1]),
      civ:civilians.filter(e=>!e.gone).map(e=>[e.id,fix(e.x),fix(e.y),Math.ceil(e.hp)]),
      balls:balls.filter(a=>!a.out).map(a=>[fix(a.x),a.y]),fires:fires.map(a=>[fix(a.x),fix(a.y)]),stacks,swallowed:stats.swallowed,blocked:stats.hitAlly});
  }
  refresh();
  for(tick=0;tick<=maxTime*hz;tick++){
    t=tick/hz;
    unitTimers();arrivals();bossTurn();
    for(const e of civilians)if(!e.gone)advance(e,true);
    for(const e of live)enemyTurn(e);
    weather();fireBurst();runFires();elements();
    for(const u of team)action(u);
    for(let i=live.length-1;i>=0;i--)if(live[i].gone)live.splice(i,1);
    done=defeated+leaks.length===39&&civCount===12&&civilians.every(c=>c.gone)&&!balls.length;
    if(capture&&(tick%step===0||done))takeFrame();
    if(invalid||done||stopLoss&&(leaks.length||deaths.length||damaged||stats.remnant))break;
    if(foe?.gone&&foe.hp>0&&!phases.end)break;
  }
  const missing=team.filter(u=>u.index<u.casts.length||u.retire&&!u.gone||!u.gone&&!u.active).map(u=>u.name);
  const perfect=!invalid&&done&&defeated===39&&escaped.length===12&&!leaks.length&&!deaths.length&&!neutralLoss.length&&!missing.length&&stats.remnant===0;
  const style=audit?styleReport(audit,{complete:done&&!invalid&&!stats.remnant&&!missing.length,
    stints:team.map(u=>({name:u.name,cell:u.cell,job:d.pool[u.code].job,stars:d.pool[u.code].stars,
      duration:fix((u.leftAt??t)-(u.entered??t)),basics:u.starts,attacks:u.starts+u.skillHits+(u.code==='X'?u.autocasts:0),
      casts:u.index+u.autocasts,fast:u.code==='X',noBasicTrait:false,kills:u.kills,
      otherDamage:fix(u.other),skillDamage:fix(u.direct)})),
    actions:actions.length,inputs:actions,peak,time:fix(t),damageEvents:incoming,avoided:0,heals:regenerations,externalKills:0,blocks:blockEvents,
      mitigationCoverage:!team.some(x=>x.code==='H'&&x.status),
    nonDeploymentActions:actions.filter(a=>!['deploy','redeploy'].includes(a.kind)).length,rolls,
    noRng:team.some(u=>u.code==='L'&&u.starts)?null:true}):null;
  return {eligible:perfect&&!damaged&&(!style||style.ok),...(style?{style}:{}),perfect,total:39,kills:defeated,evacuated:escaped.length,civHit:damaged,deadCiv:neutralLoss.length,leaks:leaks.length,
    losses:leaks,deaths,neutralLoss,missing,stats,invalid,peak,redeployed,movements,used:new Set(team.map(u=>u.code)).size,
    time:fix(t),phases:Object.fromEntries(Object.entries(phases).map(([k,v])=>[k,fix(v)])),actions,low:fix(low),lowInfo,rain,
    details:team.map(u=>({name:u.name,code:u.code,max:u.max,low:fix(u.low),at:fix(u.lowAt),hp:Math.ceil(u.hp),kills:u.kills,damage:Math.round(u.damage),
      ...(opts.measure?{attacks:u.attacks}:{}),boss:u.bossDamage.map(Math.round),fire:u.fireHits,taken:Math.round(u.taken),healed:Math.round(u.healing),casts:u.index})),
    ...(opts.measure?{killMoments,bursts,rolls,procCount}:{}),...(contacts?{contacts}:{}),
    ...(trace||capture?{events,outcomes,escaped}:{}),...(trace?{logs}:{}),...(capture?{frames,hits}:{})};
}
