// 7-18, ordinary. A numerical strategy estimator only. No client integration.
// Coordinates in combat use the game's lower-left, zero-based convention.
const eps=.000001,sec=t=>Math.round(t*100)/100;
const check=(v,m)=>{if(!v)throw Error(m);};
export function cellName(x,y,height=8){return String.fromCharCode(65+Math.round(x))+(height-Math.round(y));}
export function fromCell(c,width=12,height=8){
  const m=typeof c==='string'&&c.match(/^([A-Z])([1-9]\d*)$/);
  check(m&&m[1].charCodeAt(0)-65<width&&Number(m[2])<=height,'坐标超出地图');
  return {x:m[1].charCodeAt(0)-65,y:height-Number(m[2])};
}
const axis={E:[1,0],N:[0,1],W:[-1,0],S:[0,-1]};
const distance=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
const body=(atk,def)=>Math.max(atk*.05,atk-def);
const defaultGear={乌尔比安:'Y3',歌蕾蒂娅:'X3',斯卡蒂:'Y3',归溟幽灵鲨:'Y3',安哲拉:'X3',幽灵鲨:'X3'};
export const defaults={elite:2,level:90,skillLevel:10,trust:true,modules:defaultGear,training:{}};
export function makeTeam(d,plan,request={}){
  const q={...defaults,...request},people=new Set(),places=new Set(),team=[];
  const height=d.grid.length,width=d.grid[0].length;
  check(q.stage==null||q.stage===d.code,'关卡编号错误');
  check(q.elite===2,'本专项仅支持精二');
  check(q.maxLeaks==null||q.maxLeaks===0,'只计算零漏怪');
  const open=q.freeSearch===true&&['hard_07-04','main_07-16'].includes(d.stageId),isFire=d.stageId==='hard_07-04'||open;
  check(q.strict==null||q.strict===true||isFire,'仅接受摆完挂机');
  check((q.bench??[]).every(n=>['安哲拉','斯卡蒂','归溟幽灵鲨'].includes(n)),'只允许具有编队增益的后备干员');
  const listed=[...plan,...(q.bench??[]).map(name=>({name,reserve:true}))];
  check(plan.length>0&&plan.length<=d.config.characterLimit&&listed.length<=12,'部署人数越界');
  check(listed.length<=(q.maxOperators??12)&&listed.length>=(q.minOperators??1),'人数含编队增益位，超出限制');
  let cost=0,prev=-1;
  for(const [i,p] of listed.entries()){
    const {name}=p,raw=d.pool[name],tr=q.training?.[name]??{};
    check(Object.keys(p).every(k=>['name','cell','facing','earliest','skillId','reserve'].includes(k)||isFire&&k==='casts'||open&&k==='retreat'),'只允许已适配的部署或开技');
    check(i>=plan.length||!p.reserve,'不能把部署步骤标为编队加成');
    check(Object.hasOwn(d.pool,name)&&raw&&!people.has(name),'7-18 专项未建模或重复干员 '+name);people.add(name);
    check(!q.exclude?.includes(name)&&(!q.allow?.length||q.allow.includes(name))&&!q.banClasses?.includes(raw.job),'不符合限制 '+name);
    const first=!!raw.first&&(p.skillId===raw.firstId||!p.skillId&&(tr.skill??1)===1);
    const third=isFire&&raw.third&&(p.skillId===raw.thirdId||!p.skillId&&tr.skill===3);
    const number=third?3:first?1:raw.number,skillId=third?raw.thirdId:first?raw.firstId:raw.skillId;
    const lv=Math.min(tr.level??q.level,raw.limit),sl=tr.skillLevel??(name==='乌尔比安'||first||isFire?q.skillLevel:Math.min(7,q.skillLevel));
    const trust=tr.trust??q.trust,gear=tr.module??(trust&&lv>=(raw.stars===6?60:50)?q.modules?.[name]??'none':'none'),potential=tr.potential??1;
    check(Number.isInteger(potential)&&potential>=1&&potential<=6,'潜能范围 1 至 6');
    const plus={};
    for(const [k,v] of raw.potentials.slice(0,potential-1).flat())plus[k]=(plus[k]??0)+v;
    check((tr.level??1)<=q.level,'单人等级超过上限');
    check((tr.elite??q.elite)===2,'7-18 专项只实现精二干员');
    check(Number.isInteger(lv)&&lv>=1&&lv<=q.level&&Number.isInteger(sl)&&sl>=1&&sl<=q.skillLevel&&sl<=10,'练度限制冲突');
    check(raw.stars>=(q.minRarity??1)&&raw.stars<=(q.maxRarity??6),'星级限制不符');
    const [low,hi]=raw.stats;
    const interp=k=>Math.round(low[k]+(lv-1)/(raw.limit-1)*(hi[k]-low[k]))+(trust?raw.trust[k]??0:0);
    const mod=gear==='none'?null:raw.modules[gear[0]];
    check(gear==='none'||(/^[A-Z][1-3]$/.test(gear)&&mod&&lv>=(raw.stars===6?60:50)&&trust),'模组、等级或信赖不匹配 '+name+' '+gear);
    const m=mod?.phases[+gear[1]-1],b=m?.bonus??{},parts=(potential>=5?m?.advanced:m?.parts)??[];
    const skill=(third?raw.third:first?raw.first:raw.skill)[sl-1];
    check(!p.skillId||p.skillId===skillId,'技能编号不符');
    check(!tr.skill||tr.skill===number,'技能序号不符');
    check(q.allowManualEquipped!==false||p.reserve||skill.type!=='MANUAL','存在手动技能，当前只允许携带自动技能');
    check(raw.kit?open:name==='乌尔比安'?raw.number===2&&skill.type==='AUTO'&&skill.recovery==='INCREASE_WITH_TIME'&&skill.duration===-1:first?skill.type==='AUTO'&&skill.params.atk_scale>1:skill.type==='MANUAL','技能机制变更');
    const u={i,name,id:raw.id,level:lv,elite:2,skillLevel:sl,trust,potential,gear,mod:mod?.name??'',modId:mod?.id??null,number,
      skillId,skill,baseHp:interp('maxHp')+(b.max_hp??0)+(plus.MAX_HP??0),baseAtk:interp('atk')+(b.atk??0)+(plus.ATK??0),
      def:interp('def')+(b.def??0),res:interp('magicResistance')+(b.magic_resistance??0),baseBlock:low.blockCnt,
      interval:low.baseAttackTime,speed:low.attackSpeed+(b.attack_speed??0),talents:potential>=5?raw.advanced:raw.talents,parts,
      cost:low.cost+(plus.COST??0),reserve:!!p.reserve,role:raw.role};
    if(open){
      Object.assign(u,{kit:raw.kit,hunter:!raw.kit,job:raw.job,trait:raw.trait,random:raw.random,nation:raw.nation});
      check(!q.noModules||gear==='none','不允许使用模组');
      check(!q.faction||q.faction==='abyssal'&&u.hunter,'阵营限制冲突 '+name);
      check(!q.onlyClasses?.length||q.onlyClasses.includes(u.job),'职业限制冲突 '+name);
      if(raw.kit){
        u.talents=raw.talentsByPot[potential-1];
        u.def+=plus.DEF??0;u.res+=plus.MAGIC_RESISTANCE??0;u.speed+=plus.ATTACK_SPEED??0;
      }
    }
    if(!p.reserve){
      const pos=fromCell(p.cell,width,height),ground=d.grid[height-1-pos.y][pos.x];
      check((ground==='m'&&raw.position==='MELEE'||ground==='h'&&(raw.position==='RANGED'||u.role==='hookmaster'))&&!places.has(p.cell),'站位非法 '+name+' '+p.cell);
      check(Object.hasOwn(axis,p.facing),'朝向无效');
      check(p.earliest==null||Number.isFinite(p.earliest)&&p.earliest>=0&&p.earliest<=600,'部署时间无效');
      places.add(p.cell);cost+=u.cost;
      const at=Math.max(prev+1,p.earliest??0,(cost-d.config.initialCost)*d.config.costIncreaseTime);
      prev=at;
      const [dx,dy]=axis[p.facing],range=d.ranges[raw.range].map(a=>[pos.x+a.col*dx-a.row*dy,pos.y+a.col*dy+a.row*dx]);
      Object.assign(u,pos,{cell:p.cell,facing:p.facing,at,high:ground==='h',range:range.filter(([x,y])=>x>=0&&x<width&&y>=0&&y<height)});
      if(isFire){
        check(!u.high||open&&!q.groundOnly,'已限定全地面');
        check(!p.casts?.length||(!q.strict&&(name==='归溟幽灵鲨'&&number===3||name==='歌蕾蒂娅'&&number===2||name==='幽灵鲨'&&number===1||name==='斯卡蒂'&&number===1||open&&skill.type==='MANUAL')),
          '主动技能与当前阵容或挂机条件冲突');
        if(open){
          u.orders=p.casts??[];u.notBefore=p.earliest??0;
          u.withdraw=p.retreat;
          check(!u.withdraw||!q.noRetreat&&!q.strict,'禁止撤退');
        }
        u.manual=(p.casts??[]).map(o=>{if(open&&o.when)return Infinity;
          check(Number.isFinite(o.at)&&o.at>=at&&o.at<900&&(o.after??'start')==='start'&&o.stop==null,'开技时机格式错误');return o.at;});
        check(u.manual.every((t,k)=>!k||open&&!Number.isFinite(t)||t>u.manual[k-1]),'开技顺序错误');
        const expanded=u.kit==='arts'?'2-2':skill.range;
        u.skillRange=expanded?d.ranges[expanded].map(a=>[pos.x+a.col*dx-a.row*dy,pos.y+a.col*dy+a.row*dx]):u.range;
      }
    }
    team.push(u);
  }
  check((q.required??[]).every(x=>plan.some(t=>t.name===x)),'指定出场干员必须实际部署');
  if(q.challenge==='device'){
    check(plan.length===2&&!q.bench?.length,'装置专项仅适配双人实战位');
    const spec=d.device;
    check(spec&&q.devices?.length>0&&q.devices.length<=Math.min(q.maxDevices??spec.limit,spec.limit),'装置数量限制');
    let deviceAt=-Infinity;
    let balance=d.config.initialCost,ticks=0;
    const spend=(at,amount)=>{
      const next=Math.floor((at+eps)/d.config.costIncreaseTime);
      const before=Math.min(d.config.maxCost,balance+next-ticks);
      ticks=next;balance=before-amount;
      check(balance>=0,'装置费用限制');
      return before;
    };
    for(const u of team)spend(u.at,u.cost);
    const schedule=[];
    for(const {cell,at} of q.devices){
      const {x,y}=fromCell(cell);
      check(d.grid[7-y][x]==='m'&&!places.has(cell),'非法装置站位 '+cell);
      check(Number.isFinite(at)&&at>=prev+1&&at>=deviceAt+spec.cooldown&&at<=600,'装置时间限制，须先部署干员并留出冷却');
      const dp=spend(at,spec.cost);
      schedule.push({cell,x,y,at,cost:spec.cost,dp});cost+=spec.cost;deviceAt=prev=at;places.add(cell);
    }
    // Keep the schedule on the first deployed member so it survives structured cloning.
    team[0].devices=schedule;
  }else check(!q.devices&&!q.maxDevices,'未选择关卡装置，禁用额外操作');
  check(cost<=(q.maxCost??999)&&(open||prev<=(q.finishBy??600)),'超过费用或摆完时间');
  if(open&&people.has('凛冬'))for(const u of team)if(u.job==='PIONEER')u.cost+=team.find(x=>x.name==='凛冬').talents[0].cost;
  return team;
}
export function simulate718(d,team,opts={}){
  const {hz=30,trace=false,capture=false,raw=false,delay=0,late=-1,enemyHp=1,enemyAtk=1,enemySpeed=1,output=1,
    attackTime=1,blockRadius=.70709997,hitDelay=.55,rangeRadius=.6,alliesFirst=false,disableAltarDamage=false,
    pulseInterval=d.shrine.interval+1,pulseStart=d.shrine.interval+.8,bossWait=1,waitCut=0,reviveShift=0,immuneShift=0,waveShift=0,
    initialEnemyDelay=.35,volleySpan=.66,forceBossAttack=null,regen=1,heal=1,regain=false,looseTarget=false,
    keepAura=true,alwaysTactical=false,stackCap=10,stopEarly=false,bossSpeed=1,collision=.25,
    ignoreGladiiaDamage=false,flatAfter=false,seed=0,swing=0,spDelay=0}=opts;
  check(Number.isInteger(hz)&&hz>=5&&hz<=120,'步频范围错误');
  const hard=d.stageId==='hard_07-04'||!!team[0]?.orders,place=(x,y)=>cellName(x,y,d.grid.length);
  const dt=1/hz,frames=[],log=[],outcomes=[],deploy=[],hits=[],impacts=[],live=[],down=[],leaks=[],events=[],phases={};
  const members=team.map(u=>({...u,active:false,dead:false,blocked:0,ownKills:0,dealt:0,damageTaken:0,heal:0,min:1,minAt:0,
    ready:0,lock:null,started:null,activated:false,boss1:0,boss2:0,blockedTime:0,peak:0,death:null,sp:0,spLock:0,casts:0,
    due:0,attackInterval:0,atk:0,health:null,max:0,block:0,begins:Infinity,low:null,lowMax:null}));
  const units=members.filter(u=>!u.reserve),get=k=>members.find(u=>u.name===k);
  const manualLog=[],before=[],hpLoss=[];
  const timing=opts.signal,open=!!team[0]?.orders;
  check(!open||!!opts.combat,'自由编队需要对应的战斗规则');
  let cueAt=Infinity,bossHits=0;
  const observeBoss=(u)=>{
    if(!timing||!boss||boss.gone||boss.stage!==1||Number.isFinite(cueAt))return;
    if(u===ulp&&(!timing.atGate||boss.x<3.65))bossHits++;
    if((timing.hits?bossHits>=timing.hits:boss.hp<=boss.max*timing.ratio+eps)&&(!timing.atGate||boss.x<3.65))cueAt=t;
  };
  const audit=opts.audit?{damageEvents:0,avoided:0,blocks:0,heals:0,externalKills:0,peak:0}:null;
  if(audit)for(const u of units){u.starts=0;u.special=0;u.regular=0;}
  const ulp=get('乌尔比安'),glad=get('歌蕾蒂娅'),skadi=get('斯卡蒂'),ghost=get('归溟幽灵鲨'),cuttle=get('安哲拉'),specter=get('幽灵鲨');
  const song=glad?.parts[1],resist=song?.damage_resistance??0,regenPct=song?.hp_recovery_per_sec_by_max_hp_ratio??glad?.talents[0]?.hp_recovery_per_sec_by_max_hp_ratio??0;
  const selfHeal=ulp?.gear?.[0]==='X'&&ulp.parts[1]||ulp?.talents[0],increase=ulp?.gear?.[0]==='Y'&&ulp.parts[1]||ulp?.talents[1];
  const gainTeam=!!increase?.add_block_cnt_stack_cnt,skadiBuff=skadi?.parts[1]??skadi?.talents[0]??{},ghostBuff=ghost?.parts[1]??ghost?.talents[1]??{};
  const guardAtk=skadiBuff.atk??0,guardHp=(skadiBuff.max_hp??0)+(ghostBuff.max_hp??0),aspd=cuttle?.parts[1]?.attack_speed??cuttle?.talents[0]?.attack_speed??0;
  const bossType=d.enemies.enemy_1506_patrt,buff=bossType.buffs,reborn=buff['reborn.duration']+reviveShift,
    immune=buff['reborn.patrt_t_state_2[reborn_invincible].duration']+immuneShift;
  const aura=bossType.skills['Immo[Rage]'],spear=bossType.skills['throwspear[Rage]'],dotEvery=buff['immo_trigger[rage].interval'];
  let layers=0,next=0,spawns=0,t=0,tick=0,done=0,miss=0,boss=null,wave=1,spawnIndex=0,waveStart=0,damagePulse=pulseStart,
      minimum=1,firstHit=null,firstLeak=null,lowHP=null,damage1=0,damage2=0;
  let seed0=seed>>>0;
  const rand=()=>{seed0=(Math.imul(1664525,seed0)+1013904223)>>>0;return seed0/4294967296;};
  const vary=()=>swing?(rand()*2-1)*swing:0;
  const mark=(key,detail,more={})=>{const ev={t:sec(t),key,detail,...more};events.push(ev);if(trace)log.push(ev);};
  const note=(key,detail,more={})=>{if(trace)log.push({t:sec(t),key,detail,...more});};
  const hasCommand=()=>alwaysTactical||!!(boss&&!boss.gone&&(keepAura||boss.stage===1));
  const tactics=open?opts.combat({members,units,get,opts,dt,hz,regen,heal,output,attackTime,rangeRadius,eps,live,
    distance,body,armor,restore,free,kill,inRange,mark,stats,
    canTap:()=>t+eps>=lastInput+(opts.inputGap??.8),
    get time(){return t},get boss(){return boss},get phases(){return phases},get done(){return done},
    bossDamage:(u,v)=>{if(boss.stage===1){u.boss1+=v;damage1+=v}else{u.boss2+=v;damage2+=v}},
    addCost:v=>{balance=Math.min(d.config.maxCost,availableDP()+v);dpTicks=Math.floor((t+eps)/d.config.costIncreaseTime)},
    effect:(u,v,k)=>{if(capture)hits.push([sec(t),u.x,u.y,v.x,v.y,k])},avoid:()=>{if(audit)audit.avoided++}}):null;
  function stats(u){
    if(u.kit){tactics.stats(u);return}
    const skill=u.activated?u.skill.params:{};
    const stacks=ulp?.active&&layers?layers:0;
    const hpAdd=stacks?(u===ulp?increase.max_hp:increase['ulpia_t_1[abyssal].max_hp'])*stacks:0;
    const atkAdd=stacks?(u===ulp?increase.atk:increase['ulpia_t_1[abyssal].atk'])*stacks:0;
    const hpFactor=1+guardHp+(skill.max_hp??0)+(u===specter?u.talents[0].max_hp:0),atkFactor=1+guardAtk+(skill.atk??0);
    const max=Math.floor((u.baseHp+(flatAfter?0:hpAdd))*hpFactor+(flatAfter?hpAdd:0)+eps);
    u.atk=Math.floor((u.baseAtk+(flatAfter?0:atkAdd))*atkFactor+(flatAfter?atkAdd:0)+eps);
    if(u.max&&u.health>0)u.health=Math.min(max,regain?u.health+max-u.max:u.health*max/u.max);
    u.max=max;u.health??=max;
    u.block=u.high?0:u.baseBlock+(skill.block_cnt??0)+(u===ulp&&gainTeam&&stacks>=increase.add_block_cnt_stack_cnt?increase.block_cnt:0);
  }
  let prev=-1,lastInput=-Infinity;
  for(const u of units){
    u.due=Math.max(prev+1,u.at+((late===-1||late===u.i)?delay:0)+(opts.extraDelay?.[u.i]??0));prev=u.due;
    if(open)u.asap=(u.notBefore??0)+((late===-1||late===u.i)?delay:0)+(opts.extraDelay?.[u.i]??0);
    u.attackInterval=Math.max(1/30,Math.round(u.interval*100/(u.speed+(u.kit?0:aspd))*30*attackTime)/30);
    // All routes used by this stage are axis-aligned. Most tests miss the
    // bounding box, so avoid walking the whole range list for those.
    u.minX=Math.min(...u.range.map(p=>p[0]))-rangeRadius-eps*2;
    u.maxX=Math.max(...u.range.map(p=>p[0]))+rangeRadius+eps*2;
    u.minY=Math.min(...u.range.map(p=>p[1]))-rangeRadius-eps*2;
    u.maxY=Math.max(...u.range.map(p=>p[1]))+rangeRadius+eps*2;
    stats(u);
    if(hard){u.basePeriod=u.attackInterval;u.manualIndex=0;u.ends=Infinity;u.recharge=0;}
  }
  const spec=d.device,devices=(team[0].devices??[]).map((a,j)=>{
    const delta=(late===-1||late===units.length+j?delay:0)+(opts.deviceDelay?.[j]??0);
    return {...a,targetAt:a.at+delta,at:Infinity,trigger:null,hits:[]};
  });
  let deviceIndex=0,balance=d.config.initialCost,dpTicks=0,previousDevice=-Infinity;
  if(tactics)balance+=tactics.initialCost;
  const availableDP=()=>Math.min(d.config.maxCost,balance+Math.floor((t+eps)/d.config.costIncreaseTime)-dpTicks);
  function spendDP(amount){
    const before=availableDP();
    balance=before-amount;dpTicks=Math.floor((t+eps)/d.config.costIncreaseTime);return before;
  }
  const radius=opts.deviceRadius??spec?.radius;
  function restore(u,n,src){
    if(!u.active)return;
    const v=Math.min(u.max-u.health,n);
    if(audit&&v>eps)audit.heals++;
    u.health+=v;u.heal+=v;
  }
  function free(e){
    if(e.blocker){e.blocker.blocked--;e.blocker=null;}
  }
  function hurt(u,atk,type,e,src){
    if(!u?.active)return;
    if(tactics?.defend(u,type,e,src))return;
    if(u===ulp){
      const n=(u.health/u.max<selfHeal.hp_ratio?selfHeal.value2:selfHeal.value1)*(u.activated?u.skill.params.talent_scale:1)*(u.parts[0]?.heal_scale??1)*heal;
      restore(u,n,'本性的坚守');
    }
    const loss=tactics?tactics.damage(u,atk,type,e,glad?.active?resist:0):
      type==='true'?atk:(type==='arts'?atk*Math.max(.05,1-u.res/100):body(atk,u.def))*(glad?.active?1-resist:1);
    u.health=Math.max(0,u.health-loss);
    if(tactics)tactics.afterHit(u,e,type,src);
    if(audit&&loss>eps){audit.damageEvents++;if(!hpLoss.length)hpLoss.push({name:u.name,at:sec(t),cause:src,loss:Math.ceil(loss)});}
    u.damageTaken+=loss;
    const ratio=u.health/u.max;
    if(ratio<u.min){u.min=ratio;u.minAt=sec(t);u.low=Math.ceil(u.health);u.lowMax=u.max;}
    if(ratio<minimum){minimum=ratio;lowHP={at:sec(t),name:u.name,source:src,hp:Math.ceil(u.health),max:u.max};}
    if(e===boss&&type!=='true'&&boss?.stage===1){
      firstHit??=sec(t);phases.hits=(phases.hits??0)+1;
      note('四连击',u.name+' 剩 '+Math.ceil(u.health),{hp:Math.ceil(u.health),loss:Math.round(loss)});
    }
    if(capture&&e&&type!=='true')hits.push([sec(t),e.x,e.y,u.x,u.y,src==='投枪'?3:2]);
    if(u.health<=eps){
      u.active=false;u.dead=true;u.death=sec(t);down.push(u.name);
      mark('倒下',u.name+' · '+src);
      for(const v of live)if(v.blocker===u)free(v);
      if(u===ulp){layers=0;for(const v of units)if(v.active)stats(v);}
    }
  }
  function bonus(u){
    if(!ulp?.active||!u||u.kit||(!gainTeam&&u!==ulp)||layers>=Math.min(stackCap,increase.max_stack_cnt))return;
    layers++;
    for(const v of units)stats(v);
    if(layers===increase.max_stack_cnt)mark('满层','乌尔比安 · 血脉的哺养 '+layers+' 层');
  }
  function kill(e,u,origin='源石祭坛'){
    if(e.gone)return;
    free(e);
    if(e===boss&&e.stage===1){
      e.stage=0;e.hp=0;e.rise=t+reborn;e.invulnerable=e.rise+immune;e.burn=t+dotEvery;e.spear=e.rise+spear.initial;
      e.firing=null;e.ready=e.rise+initialEnemyDelay;
      phases.first=sec(t);phases.firstCell=place(e.x,e.y);
      mark('一阶段结束','爱国者在 '+phases.firstCell+' 进入重生',{cell:phases.firstCell});return;
    }
    e.gone=true;done++;
    if(audit&&!u)audit.externalKills++;
    if(u)u.ownKills++;
    if(e===boss){phases.end=sec(t);phases.finalCell=place(e.x,e.y);mark('爱国者退场',phases.finalCell+' · 第二阶段结束');}
    else bonus(u);
    if(trace||capture)outcomes.push({at:sec(t),id:e.seq,tag:e.tag,life:e.life,spawn:sec(e.spawn),route:e.route,cell:place(e.x,e.y),by:u?.name??origin,count:done});
  }
  function attackStats(e){
    if(e===boss){
      if(e.stage===1)return (forceBossAttack??(e.atk*(1+buff['strength.atk']+buff['shield.atk'])))*enemyAtk;
      return e.atk*(1+buff['immo_trigger[rage].atk'])*enemyAtk;
    }
    const active=hasCommand();
    return e.atk*enemyAtk*(1+(active?buff['strength.atk']+(e.buffs['strength.atk']??0):0));
  }
  function armor(e){
    if(e===boss)return (e.def+buff['strength.def'])*(e.stage===1?1+buff['shield.def']:1);
    return e.def+(hasCommand()?buff['strength.def']:0);
  }
  function hit(u,e,hook=false){
    if(!u.active||e.gone||e===boss&&(e.stage===0||e.stage===2&&t<e.invulnerable-eps))return;
    if(u===glad&&ignoreGladiiaDamage)return;
    let a=u.atk*output,mult=1;
    if(hook)a*=u.skill.params.atk_scale;
    if(u===glad&&e.massLevel<=u.talents[1].value)a*=u.talents[1].atk_scale;
    const torrent=hard&&u===glad&&u.activated&&u.number===2;
    if(torrent)a*=u.skill.params['attack@atk_scale'];
    const heavy=hard&&u===ghost&&u.activated&&u.number===3;
    const extraStrike=heavy&&e.hp/e.max>=u.health/u.max-eps;
    if(u===specter&&e.blocker)a*=u.parts[0]?.atk_scale??1;
    if(u===ulp&&e.blocker&&u.gear[0]==='Y')mult*=u.parts[0]?.damage_scale??1;
    if(u===cuttle&&u.parts[0]?.max_dist){
      const m=u.parts[0],r=Math.sqrt(distance(e,u));mult*=1+Math.max(0,Math.min(1,(r-m.min_dist)/(m.max_dist-m.min_dist)))*m.damage_scale;
    }
    if(specter?.active&&!u.kit)mult*=specter.parts[1]?.damage_scale??1;
    // The pull can change arrival order. For a line toward the defender,
    // project the displacement along the walk only on a straight segment.
    // Never pull the boss or re-route enemies through a wall.
    let distancePulled=0;
    if((hook||torrent)&&e!==boss&&!e.blocker&&opts.pull!==false){
      const a=e.path[e.node],b=e.path[e.node+1];
      const straight=(!a.distance||a.distance===1&&a.x===a.col&&a.y===a.row&&b?.x===b?.col&&b?.y===b?.row)&&b&&((a.col===b.col&&u.x===a.col&&(b.row-a.row)*(u.y-e.y)>0)||
        (a.row===b.row&&u.y===a.row&&(b.col-a.col)*(u.x-e.x)>0));
      if(straight){
        const force=(torrent?u.skill.params['attack@force']:u.skill.params.force)-e.massLevel;
        const reach=force>=1?2.1:force===0?1.45:force===-1 ? .55 : 0;
        let wanted=Math.min(reach*(opts.pullScale??1),Math.max(0,Math.sqrt(distance(e,u))-.47));
        while(wanted>eps&&e.node+1<e.path.length){
          const f=e.path[e.node],g=e.path[e.node+1];
          if(f.distance&&f.distance!==1)break;
          if(f.col-g.col!==a.col-b.col||f.row-g.row!==a.row-b.row||e.wait>t)break;
          const step=Math.min(wanted,1-e.frac);e.frac+=step;wanted-=step;distancePulled+=step;
          if(e.frac>=1-eps){e.node++;e.frac=0;if(e.waits[e.node])break;}
        }
        if(distancePulled>0){
          e.x+=(b.col-a.col)*distancePulled;e.y+=(b.row-a.row)*distancePulled;e.left-=distancePulled;
          e.firing=null;
        }
      }
    }
    const extra=distancePulled*(u.parts[0]?.value??0)*(1-e.magicResistance/100);
    if(heavy&&!extraStrike){
      const loss=u.max*u.skill.params['attack@hp_ratio'];
      u.health=Math.max(0,u.health-loss);u.damageTaken+=loss;
      const r=u.health/u.max;
      if(r<u.min){u.min=r;u.minAt=sec(t);u.low=Math.ceil(u.health);u.lowMax=u.max;}
      if(r<minimum){minimum=r;lowHP={at:sec(t),name:u.name,source:'技能流失',hp:Math.ceil(u.health),max:u.max};}
      if(audit){audit.damageEvents++;audit.selfDamage=(audit.selfDamage??0)+1;}
      if(u.health<=eps){u.dead=true;u.active=false;u.death=sec(t);down.push(u.name);for(const v of live)if(v.blocker===u)free(v);mark('倒下',u.name+' · 技能流失');return;}
    }
    const second=extraStrike&&!opts.noExtra?body(a*u.skill.params['attack@atk_scale_ex'],armor(e)):0;
    const amount=tactics?tactics.damageEnemy(u,e,a,mult,second,extra,hook):((body(a,armor(e))+second)*mult+extra)*(t<e.boostEnd?spec.factor:1),applied=Math.min(e.hp,amount);
    check(!open||Number.isFinite(amount)&&amount>=0,'伤害异常 '+u.name);
    const hp=e.hp;
    if(e===boss&&e.stage===1){
      if(phases.focus==null){phases.focus=sec(t);phases.firstContactCell=place(e.x,e.y);mark('开始输出','爱国者进入火力范围 · '+phases.firstContactCell);}
      u.boss1+=applied;damage1+=applied;
    }
    if(e===boss&&e.stage===2){u.boss2+=applied;damage2+=applied;}
    if(audit){if(hook||u.activated||u.specialHit)u.special+=applied;else u.regular+=applied;}
    u.dealt+=applied;e.hp-=amount;
    if(open&&e===boss&&u===ulp&&e.stage===1&&(d.code==='7-18'||e.x<3.65))phases.anchorHits=(phases.anchorHits??0)+1;
    if(e===boss&&timing)observeBoss(u);
    if(capture)hits.push([sec(t),u.x,u.y,e.x,e.y,hook?4:1]);
    if(e===boss&&trace)note('命中首领',u.name,{from:Math.ceil(hp),to:Math.max(0,Math.ceil(e.hp)),attack:u.atk,amount:Math.round(amount),phase:e.stage});
    if(e.hp<=eps){kill(e,u);if(u.kit==='liberator'&&e.gone)u.sweepKills++}
  }
  function inRange(u,e){
    if(e.blocker===u)return true;
    if(u.kit==='stance'&&u.activated)return Math.abs(e.x-u.x)<=rangeRadius+eps&&Math.abs(e.y-u.y)<=rangeRadius+eps;
    if(hard&&u.activated&&u.skillRange!==u.range&&u.skillRange.some(([x,y])=>Math.abs(e.x-x)<=rangeRadius+eps&&Math.abs(e.y-y)<=rangeRadius+eps))return true;
    if(e.x<u.minX||e.x>u.maxX||e.y<u.minY||e.y>u.maxY)return false;
    for(const a of u.range)if(Math.abs(a[0]-e.x)<=rangeRadius+eps&&Math.abs(a[1]-e.y)<=rangeRadius+eps)return true;
    return false;
  }
  function ally(u){
    if(!u.active)return;
    if(u.kit&&tactics.ally(u,hit,hitDelay,audit))return;
    if(u.lock&&t+eps>=u.lock.due){
      for(const target of u.lock.targets)hit(u,target,u.lock.hook);
      u.lock=null;
    }
    if(t+eps<u.ready||u.lock)return;
    let targets=null;
    for(const e of live){
      if(e.gone||e===boss&&(e.stage===0||e.stage===2&&t<e.invulnerable-eps)||!inRange(u,e))continue;
      const rank=(e.blocker===u?1000000:hard&&e.blocker&&u===glad&&u.activated?400000:0)+(e===boss&&e.stage===1?100000:e.tag==='shield'?50000:0)-(u===cuttle?armor(e)*100:0)-e.left+(looseTarget?1:-1)*e.seq*.0001;
      (targets??=[]).push({e,rank});
    }
    if(!targets)return;
    targets.sort((a,b)=>b.rank-a.rank);
    const limit=u.kit?tactics.targets(u,targets):u.role==='crusher'||u.role==='centurion'||hard&&u===ghost&&u.activated&&!opts.heavySingle?u.block:hard&&u===glad&&u.activated?u.skill.params['attack@max_target']:1;
    const hook=u===glad&&u.number===1&&u.sp+eps>=u.skill.cost&&!opts.noHook;
    if(u.kit)tactics.windup(u,targets);
    if(hook){u.casts++;u.sp-=u.skill.cost;u.spLock=t+(opts.hookLock??1.25);}
    if(audit)u.starts++;
    u.ready=t+u.attackInterval;u.lock={hook,targets:targets.slice(0,limit).map(x=>x.e),due:t+Math.min(u.attackInterval*.88,hitDelay+(u.high ? .2 : 0))};
  }
  function spawn(v){
    const o=d.enemies[v.id],r=(d.alternates?.[opts.path]??d.routes)[v.route],p=r.path[0];
    const modSpeed=1+vary();
    const motion=speed=>dt*speed*d.config.moveMultiplier*enemySpeed*modSpeed;
    const e={tag:o.tag,name:o.name,life:o.life,def:o.def,atk:o.atk,radius:o.radius,baseAttackTime:o.baseAttackTime,
      attackSpeed:o.attackSpeed,massLevel:o.massLevel,magicResistance:o.magicResistance,buffs:o.buffs,
      normal:motion(o.moveSpeed),command:motion(o.moveSpeed*(1+(o.buffs['strength.move_speed']??0))),
      marchSpeed:motion(o.moveSpeed*bossSpeed),rageSpeed:motion((o.moveSpeed+buff['immo_trigger[rage].move_speed'])*bossSpeed),
      seq:++spawns,spawn:t,wave,route:v.route,path:r.path,waits:r.waits,x:p.col,y:p.row,
      hp:o.maxHp*enemyHp,max:o.maxHp*enemyHp,gone:false,blocker:null,node:0,frac:0,wait:0,waited:-1,firing:null,
      ready:t+initialEnemyDelay,left:r.path.length-1,stage:1,arts:false,burn:Infinity,rise:Infinity,invulnerable:Infinity,
      spear:Infinity,noSpear:false,vulnerable:false,boostEnd:0};
    if(o.tag==='boss'){boss=e;mark('登场','爱国者 · 行军姿态');}
    live.push(e);
  }
  function march(e){
    if(e.blocker||e.firing&&e.firing.stop)return;
    if(e.waits[e.node]&&e.waited!==e.node){
      e.waited=e.node;
      e.wait=t+Math.max(0,e.waits[e.node]*(e===boss?bossWait:1)-waitCut+vary());
      if(e===boss)note('首领停留',place(e.x,e.y),{until:sec(e.wait)});
    }
    if(t>=e.wait-eps&&t>e.spawn+eps){
      const stride=e===boss?(e.stage===2?e.rageSpeed:e.marchSpeed):hasCommand()?e.command:e.normal;
      const segment=e.path[e.node].distance??1;
      e.frac+=stride/segment;
      if(e.frac>=1){e.frac=(e.frac-1)*segment;e.node++;e.frac/=e.path[e.node]?.distance??1;
        if(hard&&e.waits[e.node])e.frac=0;}
    }
    e.left=e.path.length-1-e.node-e.frac;
    const a=e.path[e.node],b=e.path[e.node+1]??a;
    e.x=(a.x??a.col)+((b.x??b.col)-(a.x??a.col))*e.frac;
    e.y=(a.y??a.row)+((b.y??b.row)-(a.y??a.row))*e.frac;
    if(a.remaining!=null)e.left=a.remaining-(a.distance??1)*e.frac;
    if(e.left<=(opts.exitPad??.42)){
      firstLeak??=sec(t);miss+=e.life;leaks.push({t:sec(t),name:e.name,route:e.route,hp:Math.ceil(e.hp)});
      mark('漏怪',e.name+' 从 '+place(e.x,e.y)+' 逃脱');e.gone=true;if(e===boss)e.stage=-1;return;
    }
    for(const u of units){
      if(!u.active||u.high||u.blocked>=u.block||distance(e,u)>blockRadius*blockRadius+eps)continue;
      if(audit)audit.blocks++;
      e.blocker=u;u.blocked++;u.peak=Math.max(u.peak,u.blocked);
      if(e===boss){
        const label=e.stage===1?'一阶段接敌':'二阶段接敌';
        mark(label,u.name+' · '+u.cell+' · 首领剩余 '+Math.ceil(e.hp));
        if(e.stage===1&&phases.block==null){phases.block=sec(t);phases.blockHp=Math.ceil(e.hp);phases.blockBy=u.name;}
        else phases.block2=sec(t);
      }
      break;
    }
  }
  function enemyActions(e){
    if(e.gone||e===boss&&e.stage===0||open&&t<e.stunned)return;
    march(e);if(e.gone)return;
    if(e.firing&&t+eps>=e.firing.due){
      const shot=e.firing;e.firing=null;
      for(const u of shot.targets){
        if(!u.active)continue;
        if(shot.spear){
          hurt(u,shot.atk,'physical',e,'投枪');
          continue;
        }
        if(e===boss&&e.stage===1){
          hurt(u,shot.atk,'physical',e,'四连击');
          for(let j=1;j<=3;j++)impacts.push({due:t+volleySpan*j/3,u,e,atk:shot.atk,type:'volley'});
        }else if(e.tag==='mortar'){
          for(const v of units)if(v.active&&distance(u,v)<=2+eps)hurt(v,shot.atk,'physical',e,e.name);
        }else hurt(u,shot.atk,e.arts?'arts':'physical',e,e.name);
      }
    }
    if(e.firing)return;
    if(e===boss&&e.stage===2&&t+eps>=e.spear){
      let victim=null;
      for(const v of units)if(v.active&&v.high&&(!victim||distance(e,v)>=distance(e,victim)))victim=v;
      if(victim){
        e.spear=t+spear.cooldown;e.firing={stop:true,spear:true,targets:[victim],due:t+3,atk:attackStats(e)*spear.atk_scale};
        mark('投枪锁定',victim.name+' · '+victim.cell);return;
      }else if(!e.noSpear){e.noSpear=true;mark('投枪无目标','无可锁定的高台干员');}
    }
    if(e.ready>t+eps)return;
    if(!e.blocker&&e.radius<=0&&!(e===boss&&e.stage===2))return;
    const radius=(e===boss&&e.stage===2 ? .85 : e.radius)+(e.radius>0||e===boss&&e.stage===2?collision:0),targets=[];
    if(e.blocker)targets.push(e.blocker);
    const count=e.tag==='sniper'&&hasCommand()?2:1;
    if(radius>0&&targets.length<count){
      const focal=tactics?.taunt();
      if(focal?.active&&focal!==e.blocker&&distance(e,focal)<=radius*radius+eps)targets.push(focal);
      for(let i=units.length-1;i>=0&&targets.length<count;i--){
        const u=units[i];if(u.active&&u!==focal&&u!==e.blocker&&distance(e,u)<=radius*radius+eps)targets.push(u);
      }
    }
    if(!targets.length)return;
    const speed=hasCommand()&&e.buffs['strength.attack_speed']||0;
    const period=e.baseAttackTime+(e===boss&&e.stage===2?buff['immo_trigger[rage].base_attack_time']:0);
    e.ready=t+period*100/(e.attackSpeed+speed)*(opts.foeInterval??1);
    e.firing={due:t+(e===boss?opts.bossWindup??.55:.38),stop:!(opts.movingFire&&radius>0),targets,atk:attackStats(e)};
  }
  function updateDevices(){
    const m=devices[deviceIndex];
    if(m&&next===units.length&&t+eps>=Math.max(m.targetAt,prev+1,previousDevice+spec.cooldown)){
      const dp=availableDP();
      if(dp>=m.cost){
        previousDevice=t;m.at=sec(t);m.dp=spendDP(m.cost);deviceIndex++;
        m.ready=sec(t+spec.charge+(opts.chargeOffset??0));
        mark('放置装置',m.cell+' · '+spec.name,{cell:m.cell,at:m.at});
      }
    }
    for(let j=0;j<deviceIndex;j++){
      const a=devices[j];
      if(a.trigger!==null||t+eps<a.ready)continue;
      for(const e of live){
        if(e.gone||e===boss&&(e.stage===0||e.stage===2&&t<e.invulnerable-eps)||distance(a,e)>radius*radius+eps)continue;
        if(a.trigger===null){
          a.trigger=sec(t);mark('装置触发',a.cell+' · '+e.name,{cell:a.cell});
        }
        const scale=opts.deviceNoBonus?1:spec.factor;
        const loss=Math.min(e.hp,spec.damage*scale);
        if(e===boss){if(e.stage===1)damage1+=loss;else damage2+=loss;}
        e.boostEnd=t+spec.seconds;e.hp-=loss;
        a.hits.push({id:e.seq,name:e.name,loss:sec(loss),left:Math.max(0,Math.ceil(e.hp))});
        if(e.hp<=eps)kill(e,null,spec.name);
      }
    }
  }
  function specials(){
    if(devices.length)updateDevices();
    if(damagePulse<=t+eps){
      const c=d.shrine;
      for(const u of units)if(u.active&&c.area.some(p=>p.col+c.col===u.x&&p.row+c.row===u.y))hurt(u,c.hit,'true',null,'源石祭坛');
      for(const e of live)if(e!==boss&&!e.gone&&c.area.some(p=>Math.abs(e.x-c.col-p.col)<=.51&&Math.abs(e.y-c.row-p.row)<=.51)){
        if(e.tag==='sarkaz')e.arts=true;
        else if(!disableAltarDamage){e.hp-=c.hit*(t<e.boostEnd?spec.factor:1);if(e.hp<=eps)kill(e,null);}
      }
      damagePulse+=pulseInterval;
    }
    for(let j=impacts.length-1;j>=0;j--){
      const hit=impacts[j];if(hit.due>t+eps)continue;
      if(hit.e.stage===1&&!hit.e.gone||opts.finishVolley)hurt(hit.u,hit.atk,'physical',hit.e,'四连击');
      impacts.splice(j,1);
    }
    if(!boss||boss.gone||boss.stage===1)return;
    if(t+eps>=boss.burn){
      const damage=attackStats(boss)*aura.atk_scale;
      for(const u of units)if(u.active&&distance(boss,u)<=(1.75+collision)**2+eps)hurt(u,damage,'true',boss,'生命献祭');
      boss.burn+=dotEvery;
    }
    if(boss.stage===0){
      boss.hp=Math.min(boss.max,boss.max*(1-(boss.rise-t)/reborn));
      if(t+eps>=boss.rise){
        boss.stage=2;boss.hp=boss.max;phases.rise=sec(t);boss.firing=null;
        if(opts.discardWait)boss.wait=0;
        mark('二阶段复活','毁灭姿态 · 无敌 '+immune+' 秒');
      }
    }else if(!boss.vulnerable&&t+eps>=boss.invulnerable){
      boss.vulnerable=true;phases.vulnerable=sec(t);mark('无敌结束',place(boss.x,boss.y)+' · 可再次攻击');
    }
  }
  function saveFrame(){
    const b=boss&&!boss.gone?boss:null;
    const phase=b?(b.stage===2?(b.vulnerable?3:2):b.stage===0?1:0):boss?4:-1;
    frames.push({t:sec(t),dp:availableDP(),
      done,miss,wave,spawns,phase,layers,boss:b?[sec(b.x),sec(b.y),Math.ceil(b.hp),phase===1?sec(b.rise-t):phase===2?sec(b.invulnerable-t):0,b.blocker?.i??-1]:null,
      allies:units.map(u=>u.active?[Math.ceil(u.health),u.max,u.atk,u.blocked,u.block,u.activated?1:0]:u.dead?[0,u.max,u.atk,0,u.block,0]:null),
      mobs:live.filter(e=>e!==boss).map(e=>[e.seq,e.tag,sec(e.x),sec(e.y),Math.ceil(e.hp),e.blocker?.i??-1])});
  }
  const maxTime=opts.maxTime??(hard?960:650);
  for(tick=0;tick<=maxTime*hz;tick++){
    t=tick/hz;
    while(next<units.length&&(open?tactics.canTap()&&t>=Math.max(units[next].asap??0,next?units[next-1].started+1:0)-eps&&availableDP()>=units[next].cost:units[next].due<=t+eps)){
      const u=units[next++];
      u.active=true;if(audit)audit.peak=Math.max(audit.peak,units.filter(s=>s.active).length);u.started=t;u.ready=t+.45;u.begins=u===ulp?t+(u.skill.cost-u.skill.initial)/(1+(ghostBuff.sp_recovery_per_sec??0))+spDelay:Infinity;
      if(tactics){lastInput=t;tactics.deploy(u)}
      const step={name:u.name,n:u.i+1,cell:u.cell,facing:u.facing,cost:u.cost,operatorId:u.id,level:u.level,elite:2,skillLevel:u.skillLevel,potential:u.potential,
        skillId:u.skillId,skillType:u.skill.type,skillName:u.skill.name,skill:u.number,gear:u.gear,module:u.modId,moduleName:u.mod,trust:u.trust,
        row:u.y,col:u.x,at:sec(t),dp:spendDP(u.cost)};
      if(hard){u.recharge=t+(u.skill.cost-u.skill.initial)/(1+(u.kit?0:ghostBuff.sp_recovery_per_sec??0));before.push({at:sec(t),kills:done,dp:step.dp,index:u.i});}
      check(step.dp>=u.cost,'回费不足');deploy.push(step);mark('部署',u.name+' '+u.cell,{index:u.i});
    }
    if(wave===1&&spawnIndex===d.waves[0].length&&boss?.stage!==1&&!live.some(e=>e!==boss&&!e.gone&&e.wave===1)){
      wave=2;spawnIndex=0;waveStart=t+waveShift;phases.wave2=sec(waveStart);
      mark('第二波','第一波清场 · 重生不再阻止出怪');
    }
    const list=d.waves[wave-1];
    while(spawnIndex<list.length&&t+eps>=waveStart+list[spawnIndex][raw?'raw':'time'])spawn(list[spawnIndex++]);
    for(const u of units)if(u.active){
      if(!u.activated&&t+eps>=u.begins){u.activated=true;stats(u);mark('技能自动开启',u.name+' · '+u.skill.name);phases.skill=sec(t);}
      if(tactics){
        const log=event=>{lastInput=t;manualLog.push({...event,at:sec(t),index:u.i,name:u.name,cell:u.cell,kills:done,dp:availableDP()})};
        if(tactics.tick(u,log,ghostBuff.sp_recovery_per_sec??0,aspd))continue;
      }else if(hard&&u!==ulp&&u.manual?.length){
        if(u.activated&&t+eps>=u.ends){u.activated=false;u.attackInterval=u.basePeriod;stats(u);u.ends=Infinity;}
        const i=u.manualIndex;
        const wanted=timing&&u===ghost&&i<u.manual.length?
          (i===0?cueAt+timing.react:u.recharge+timing.ready)+(opts.skillLag??0):
          u.manual[i]+(opts.skillLag??0)+(opts.castLag?.[i]??0);
        if(!u.activated&&t+eps>=wanted&&t+eps>=u.recharge){
          u.activated=true;u.casts++;u.manualIndex++;u.ends=t+u.skill.duration;
          u.recharge=u.ends+u.skill.cost/(1+(ghostBuff.sp_recovery_per_sec??0));
          const params=u.skill.params;
          u.attackInterval=Math.round((u.interval+(params.base_attack_time??0))*30*100/(u.speed+aspd+(params.attack_speed??0))*attackTime)/30;
          stats(u);if(opts.resetCast)u.ready=t;
          manualLog.push({action:'skill',at:sec(t),name:u.name,index:u.i,cell:u.cell,skill:u.skill.name,kills:done,
            dp:availableDP(),...(timing&&u===ghost?{signal:i?'ready':'boss',cueAt:sec(i?wanted-timing.ready:cueAt),hp:boss?.hp==null?null:Math.ceil(boss.hp)}:{}),
            until:sec(u.ends),late:sec(Math.max(0,t-wanted))});mark('手动开技',u.name+' · '+u.skill.name);
        }
      }
      if(u===glad&&u.number===1&&t>u.started+eps&&t>=u.spLock)
        u.sp=Math.min(u.skill.cost*u.skill.params.cnt,u.sp+dt*(1+(tactics?tactics.sp(u,ghostBuff.sp_recovery_per_sec??0):ghostBuff.sp_recovery_per_sec??0)));
      if(u.blocked)u.blockedTime+=dt;
      if(!u.kit&&glad?.active)restore(u,regenPct*u.max*regen*dt,'阿戈尔的波涛');
      if(u===specter)restore(u,u.talents[0].hp_recovery_per_sec_by_max_hp_ratio*u.max*regen*dt,'深海再生力');
    }
    if(tactics)tactics.ongoing();
    specials();
    if(alliesFirst)for(const u of units)ally(u);
    for(const e of live)enemyActions(e);
    if(!alliesFirst)for(const u of units)ally(u);
    for(let j=live.length-1;j>=0;j--)if(live[j].gone)live.splice(j,1);
    const ended=wave===2&&spawnIndex===d.waves[1].length&&live.length===0;
    if(capture&&(tick%(opts.frameSkip??3)===0||ended))saveFrame();
    if(ended||stopEarly&&(down.length||leaks.length))break;
  }
  const total=d.waves[0].length+d.waves[1].length;
  const resolved=spawns===total&&done+leaks.length===total;
  const performed=!hard||units.every(u=>u.manualIndex===(u.manual?.length??0)&&(!u.withdraw||u.withdrew))&&manualLog.every(x=>x.late<=.2);
  const perfect=resolved&&done===total&&!miss&&deploy.length===units.length&&!!phases.end&&deviceIndex===devices.length&&performed;
  const result={perfect,resolved,eligible:perfect&&down.length===0,total,kills:done,lives:Math.max(0,d.config.maxLifePoint-miss),leaks:leaks.length,
    remaining:total-done-leaks.length,casualties:down,minHpFraction:sec(minimum),min:minimum,lowHP,time:sec(t),firstLeak,firstHit,phases,
    steps:deploy,leaked:leaks,layers,used:team.length,noInputAfter:deviceIndex?devices[deviceIndex-1].at:deploy.at(-1)?.at,roster:team.map(u=>u.name),manualActions:deviceIndex,
    ...(devices.length?{devices:devices.slice(0,deviceIndex)}:{}),
    units:units.map(u=>({name:u.name,max:u.max,ending:Math.ceil(u.health),low:u.low??u.max,lowMax:u.lowMax??u.max,lowRate:sec(u.min),lowTime:u.minAt,atk:u.atk,
      dealt:Math.round(u.dealt),boss1:Math.round(u.boss1),boss2:Math.round(u.boss2),kills:u.ownKills,casts:u.casts,peak:u.peak,healed:Math.round(u.heal)})),
    damage1:Math.round(damage1),damage2:Math.round(damage2),events};
  if(hard){result.actions=[...deploy.map((x,i)=>({...x,index:i,action:'deploy',kills:before[i].kills})),...manualLog].sort((a,b)=>a.at-b.at);result.manualActions=manualLog.length;result.noInputAfter=result.actions.at(-1)?.at;result.performed=performed;}
  if(audit){
    const inputs=result.actions??[...deploy.map(x=>({...x,action:'deploy'})),...devices.slice(0,deviceIndex).map(x=>({action:'device',at:x.at,cell:x.cell}))].sort((a,b)=>a.at-b.at);
    const participant=u=>({name:u.name,job:d.pool[u.name].job,stars:d.pool[u.name].stars,fast:false,noBasicTrait:false});
    const stints=units.filter(u=>u.started!=null).map(u=>({...participant(u),cell:u.cell,kills:u.ownKills,attacks:u.starts,basics:u.starts,
      casts:u.casts+Number(u===ulp&&u.activated),otherDamage:Math.round(u.regular),skillDamage:Math.round(u.special),duration:sec((u.death??t)-u.started)}));
    result.measurements={...audit,complete:result.eligible,stints,reserve:members.filter(u=>u.reserve).map(participant),time:result.time,
      inputs,actions:inputs.length,nonDeploymentActions:deviceIndex+manualLog.length,rolls:open&&units.some(u=>u.random)?null:0,noRng:!open||!units.some(u=>u.random),firstDamage:hpLoss[0]??null,
      mitigationCoverage:!units.some(u=>u===ghost),damageCoverage:!units.some(u=>u===ghost)};
  }
  if(trace)Object.assign(result,{log,outcomes});
  if(capture)Object.assign(result,{frames,hits,outcomes,hz});
  return result;
}
