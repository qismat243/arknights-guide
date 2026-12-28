// Additional H7-4 combat rules. Only loaded by the open search. The
// historical three-person simulation uses its own unchanged timing.
export function fieldRules(c){
  const {members,units,get,live,dt,eps,opts,rangeRadius,inRange,body,armor,free,kill,mark,stats,distance,restore,output}=c;
  const mylnar=get('玛恩纳'),shining=get('闪灵'),liz=get('夜莺'),ptilopsis=get('白面鸮'),perfumer=get('调香师'),
    nearl=get('临光'),silence=get('赫默'),eyja=get('艾雅法拉'),hoshi=get('星熊'),siege=get('推进之王'),sussurro=get('苏苏洛');
  const close=(u,e)=>Math.abs(u.x-e.x)<=1.5&&Math.abs(u.y-e.y)<=1.5;
  const inArea=(u,v,range=u.range)=>range.some(([x,y])=>Math.abs(v.x-x)<=rangeRadius+eps&&Math.abs(v.y-y)<=rangeRadius+eps);
  const sp=(u,abyss)=>Math.max(u.kit?0:abyss,ptilopsis?.active?ptilopsis.talents[0].sp_recovery_per_sec:0);
  const initialCost=get('德克萨斯')?.talents[0]?.cost??0;
  const activeTalent=(u,i=0)=>u?.active?u.talents[i]:null;
  const buffField=(u,v,key)=>u?.active&&inArea(u,v)?u.talents[0][key]:0;
  const rate=(u,base=0)=>Math.max(1,Math.round((u.interval+(u.activated?u.skill.params.base_attack_time??0:0))*30*100/
    Math.max(1,u.speed+base+(u.activated?buff(u).attack_speed??0:0)+(u.kit==='medic'?(activeTalent(silence)?.attack_speed??0):0))*c.attackTime))/30;
  function buff(u){
    const p=u.skill.params;
    return u.kit==='thorns'&&u.casts>=2?{atk:p['thorns_s_3[b].atk'],attack_speed:p['thorns_s_3[b].attack_speed']}:p;
  }
  function panel(u){
    const p=u.activated?buff(u):{},a=u.talents[0]??{},b=u.talents[1]??{};
    let attack=1+(p.atk??0),hp=1+(p.max_hp??0),def=1+(p.def??0);
    if(u.name==='银灰')attack+=a.atk;
    if(u.name==='能天使'){attack+=b.atk;hp+=b.max_hp}
    if(u.name==='蛇屠箱')def+=a.def;
    if(u.name==='山')def+=b.def;
    if(u.name==='塞雷娅'){attack+=a.atk*(u.layers??0);def+=a.def*(u.layers??0)}
    if(u.kit==='reflect')def+=u.skill.params.def;
    if(u.kit==='liberator'){
      const bonus=u.trait.atk*(u.chargeRatio??0);
      attack+=bonus*(u.activated?Math.max(0,u.skill.params.trait_up+(u.sweepKills??0)*u.skill.params.per_kill_reduce):1);
    }
    if(u.job==='CASTER')attack+=activeTalent(eyja)?.atk??0;
    if(u.job==='PIONEER'){attack+=activeTalent(siege)?.atk??0;def+=activeTalent(siege)?.def??0}
    const max=Math.floor(u.baseHp*hp+eps);
    if(u.max&&u.health>0)u.health=Math.min(max,u.health*max/u.max);
    u.max=max;u.health??=max;
    u.atk=Math.floor(u.baseAtk*attack+eps);
    u.armorFactor=def;
    u.block=u.high||u.kit==='liberator'&&!u.activated?0:u.baseBlock+(p.block_cnt??0);
  }
  const taunt=()=>mylnar;
  function deploy(u){
    if(!u.kit)return;
    const a=u.talents[0],p=u.skill.params;
    u.sp=u.skill.initial;
    u.spLock=c.time;
    u.lastAttack=-Infinity;
    if(u.name==='能天使'||u.name==='杰西卡')u.speed+=a.attack_speed;
    if(u.name==='闪灵')u.speed+=u.talents[1].attack_speed;
    if(u.name==='角峰')u.res+=a.magic_resistance;
    if(u.kit==='ignite')u.sp=Math.min(u.skill.cost*p.ct,u.sp+u.talents[1].sp_min);
    if(u.kit==='shield'){u.wards=a.times;u.nextWard=c.time+a.interval}
    if(u.kit==='liberator'){u.nextCharge=c.time;u.chargeStart=c.time}
    if(u.name==='塞雷娅'){u.layers=0;u.nextLayer=c.time+a.interval}
    u.attackInterval=rate(u);u.basePeriod=u.attackInterval;
    panel(u);
    if(u===silence||u===siege)for(const v of units)if(v.active&&v.kit){panel(v);v.attackInterval=rate(v)}
    // Radiant Knight does a single deployment hit. Motion resumes on
    // non-immune enemies after the stun. The boss is immune to stuns.
    if(u.kit==='radiant'){
      const count=units[u.i-1]?.nation==='kazimierz'?2:1;
      for(const e of live)if(!e.gone&&Math.abs(e.x-u.x)+Math.abs(e.y-u.y)<=1.5&&Math.min(Math.abs(e.x-u.x),Math.abs(e.y-u.y))<.5){
        direct(u,e,u.atk*a.atk_scale*count);
        if(e!==c.boss){e.stunned=c.time+a.stun;e.firing=null}
      }
    }
  }
  function charged(u){
    return u.active&&u.kit==='liberator'&&live.filter(e=>!e.gone&&close(u,e)).length>=u.talents[0].cnt;
  }
  function defend(u,type,e,src){
    if(u.kit==='shield'&&u.wards&&src!=='技能流失'){
      u.wards--;c.avoid();restore(u,u.max*u.talents[0].hp_ratio*c.heal,'沃土予身');return true;
    }
    return false;
  }
  function damage(u,atk,type,e,hunterReduction){
    if(type==='true')return atk;
    const def=(u.def+buffField(shining,u,'def'))*((u.armorFactor??1)+
      (u.job==='TANK'?(activeTalent(hoshi,1)?.def??0):0)+
      (u.name==='讯使'&&u.blocked>=u.talents[0].cnt?u.talents[0].def:0));
    const res=u.res+buffField(liz,u,'magic_resistance');
    let reduce=u.kit?0:hunterReduction;
    if(charged(u))reduce+=u.talents[0].damage_resistance;
    if(u.kit==='shield'&&['boss','sarkaz'].includes(e?.tag))reduce+=u.talents[1].damage_resistance;
    return (type==='arts'?atk*Math.max(.05,1-res/100):body(atk,Math.round(def)))*(1-reduce);
  }

  function direct(u,e,n,kind=1){
    if(e.gone||e===c.boss&&(e.stage===0||e.stage===2&&c.time<e.invulnerable-eps))return;
    const amount=Math.min(e.hp,n*output);
    if(!Number.isFinite(amount)||amount<0)throw Error('附加伤害异常 '+u.name);
    if(e===c.boss)c.bossDamage(u,amount);
    e.hp-=amount;u.dealt+=amount;u.special+=amount;
    c.effect(u,e,kind);if(e.hp<=eps)kill(e,u);
  }
  function afterHit(u,e,type,src){
    const a=u.talents[0];
    if(u.kit==='extend'){
      if(u.lifesaver===undefined&&u.health/u.max<a.hp_ratio){
        u.lifesaver=c.time+a['huang_t_1[lock].duration'];
        restore(u,u.max*a['huang_t_1[heal].hp_ratio'],'紧急除颤');
      }
      if(u.lifesaver>c.time)u.health=Math.max(u.health,u.max*a['huang_t_1[lock].min_hp_ratio']);
    }
    if(e&&type!=='true'){
      if(u.kit==='shield')u.sp=Math.min(u.skill.cost,u.sp+1);
      if(u.kit==='reflect')direct(u,e,body(u.atk*u.skill.params.atk_scale,armor(e)));
      if(mylnar?.active&&u.nation==='kazimierz')direct(mylnar,e,mylnar.atk*mylnar.talents[1].atk_scale);
    }
  }
  function resist(e,pen=0){
    const scale=e===c.boss&&e.stage===1?1+e.buffs['shield.magic_resistance']:1;
    return Math.max(.05,1-Math.max(0,e.magicResistance*scale*(c.time<e.burnEnd?1+e.resDrop:1)-pen)/100);
  }
  function defense(e){
    return Math.max(0,armor(e)*(c.time<e.breakEnd?1+e.defDrop:1));
  }
  function damageEnemy(u,e,a,mult,second,extra,hook){
    const p=u.skill.params,t=u.talents[0],active=u.activated;
    let def=defense(e),arts=u.job==='CASTER'||u.kit==='arts'||u.kit==='wolf'&&active,pen=0,times=1;
    if(u.kit==='liberator'){
      panel(u);
      a=u.atk*output*(charged(u)?t.atk_scale_up:t.atk_scale_base)*p['attack@atk_scale'];
    }
    if(u.kit==='radiant')def*=1-u.talents[1].def_penetrate;
    if(u.nation==='kazimierz'&&mylnar?.active&&mylnar.activated&&inRange(mylnar,e))extra+=output*mylnar.atk*mylnar.skill.params.atk_scale;
    if(u.role==='lord'&&!active&&e.blocker!==u)a*=.8;
    if(u.kit==='arts'){
      pen=t.magic_resist_penetrate_fixed;
      if(active&&u.targetCount===1)a*=p['attack@surtr_s_2[critical].atk_scale'];
    }
    if(u.kit==='thorns'){
      e.venom=u;e.poisonUntil=c.time+t.duration;e.poisonNext??=c.time+1;
    }
    if(u.name==='白金'){
      const low=t['attack@min_delta'],high=t['attack@max_delta'];
      a*=1+Math.max(0,Math.min(1,(u.rested-low)/(high-low)))*(t['attack@max_atk_scale']-1);
    }
    if(u.specialHit){
      if(u.kit==='armor'){e.breakEnd=c.time+p.duration;e.defDrop=p.def;def=defense(e)}
      if(u.kit==='ignite'){
        e.resDrop=p.magic_resistance;e.burnEnd=c.time+p.duration;
        for(const x of live)if(!x.gone&&x!==e&&distance(x,e)<=1.15**2)direct(u,x,u.atk*p.atk_scale*resist(x));
        a*=p.fk;
      }else{a*=p.atk_scale;times=p.times??1}
    }
    return ((arts?a*resist(e,pen):body(a,def))*times+second)*mult+extra;
  }
  function healTarget(u,v,n){
    const bonus=activeTalent(nearl)?.heal_scale??1;
    const received=sussurro&&v.cost<=sussurro.talents[0].cost?sussurro.talents[0].heal_scale:1;
    restore(v,n*bonus*received*c.heal,u.name);
    c.effect(u,v,5);
    if(u.name==='塞雷娅'&&!v.activated&&c.time>v.spLock){
      const point=u.talents[1].sp;
      if(v.kit||v.name==='歌蕾蒂娅')v.sp=Math.min(v.skill.cost*(v.skill.params.ct??v.skill.params.cnt??1),v.sp+point);
      if(!v.kit&&Number.isFinite(v.begins))v.begins-=point/(1+v.natural);
      if(!v.kit&&v.skill.type==='MANUAL')v.recharge-=point/(1+v.natural);
    }
  }
  function ally(u,hit,delay,audit){
    if(u.kit==='liberator'&&!u.activated){u.lock=null;return true}
    if(u.lock&&c.time+eps>=u.lock.due){
      const {targets,nursing,boost}=u.lock;
      if(nursing){for(const v of targets)if(v.active)healTarget(u,v,boost)}
      else for(const target of targets)hit(u,target);
      u.lock=null;u.specialHit=false;
    }
    if(c.time+eps<u.ready||u.lock)return true;
    const guardian=u.kit==='guardian';
    if(u.kit==='medic'||guardian&&u.sp+eps>=u.skill.cost){
      const targets=units.filter(v=>v.active&&v.health<(guardian&&u.name!=='古米' ? .5 : 1)*v.max-eps&&v.kit!=='shield'&&
        inArea(u,v,guardian?u.skillRange:u.range)).sort((a,b)=>a.health/a.max-b.health/b.max||a.i-b.i);
      if(targets.length){
        if(guardian){u.sp-=u.skill.cost;u.spLock=c.time+1;u.casts++}
        const boost=u.atk*(guardian?u.skill.params.heal_scale:1);
        u.lock={nursing:true,targets:targets.slice(0,u.role==='ringhealer'?3:1),due:c.time+delay,boost};
        u.ready=c.time+u.attackInterval;return true;
      }
      if(!guardian)return true;
    }
    if(u.kit==='shield'&&u.sp+eps>=u.skill.cost&&live.some(e=>!e.gone&&inRange(u,e))){
      u.casts++;u.sp=0;u.specialHit=true;
      restore(u,u.max*u.skill.params.hp_ratio*c.heal,u.skill.name);
      u.lock={targets:live.filter(e=>!e.gone&&inArea(u,e,u.skillRange)),due:c.time+delay};
      u.ready=c.time+u.attackInterval;if(audit)u.starts++;return true;
    }
    return false;
  }
  function targets(u,sorted){
    let count=1;
    if(u.activated){
      if(['sweep','arts','liberator'].includes(u.kit))count=u.skill.params['attack@max_target'];
      if(u.kit==='wolf'||u.kit==='stance')count=2;
    }
    if(u.role==='centurion')count=u.block;
    u.targetCount=Math.min(sorted.length,count);return count;
  }
  function windup(u){
    u.rested=c.time-u.lastAttack;u.lastAttack=c.time;
    const cost=u.skill.cost;
    if(['burst','armor','ignite'].includes(u.kit)&&u.sp+eps>=cost){
      u.sp-=cost;u.specialHit=true;u.casts++;u.spLock=c.time+Math.min(.9,u.attackInterval*.85);
    }else if(u.skill.recovery==='INCREASE_WHEN_ATTACK'&&!u.activated)u.sp=Math.min(cost,u.sp+1);
  }
  function ongoing(){
    if(get('棘刺')?.active)for(const e of live){
      if(!e.venom||e.gone||c.time+eps<e.poisonNext)continue;
      if(c.time>e.poisonUntil+eps){e.venom=null;e.poisonNext=null;continue}
      e.poisonNext+=1;
      const u=e.venom;
      direct(u,e,u.talents[0][e.radius?'damage[ranged]':'damage[normal]']*resist(e));
    }
  }
  function trigger(u,o){
    const t=c.time,b=c.boss;
    if(o.when==='ready')return !u.activated;
    if(o.when==='kills')return c.done>=o.kills;
    if(o.when==='approach')return b&&!b.gone&&b.stage===1&&b.y<=o.row+.5;
    if(o.when==='entry')return b&&!b.gone&&b.stage===1&&b.x<=o.x+eps;
    if(o.when==='rise')return c.phases.rise!=null;
    if(o.when==='phase')return b&&b.stage===2&&b.invulnerable-t<=o.lead+eps;
    if(o.when==='break')return c.phases.first!=null;
    if(o.when==='health')return u.health/u.max<=o.ratio;
    if(o.when==='hit')return (c.phases.anchorHits??0)>=o.hits;
    return t+eps>=o.at;
  }
  function scheduled(u,o,index){
    const t=c.time;
    const available=u.kit?u.sp+eps>=u.skill.cost:t+eps>=u.recharge;
    if(!u.triggered&&trigger(u,o)&&(!o.when||o.when!=='ready'||available)){
      u.triggered={t,at:t+(o.delay??0)+(opts.skillLag??0)+(opts.castLag?.[index]??0),kills:c.done};
    }
    return u.triggered&&t+eps>=u.triggered.at&&available&&c.canTap();
  }
  function change(u,base){
    u.attackInterval=rate(u,base);stats(u);
    if(opts.resetCast)u.ready=c.time;
  }
  function tick(u,log,abyss,haste){
    const t=c.time,p=u.skill.params,base=u.kit?0:haste;
    u.natural=sp(u,abyss);
    if(!u.kit&&!u.activated&&u.natural>abyss){
      const bonus=dt*(u.natural-abyss)/(1+abyss);
      if(Number.isFinite(u.begins))u.begins-=bonus;
      if(u.skill.type==='MANUAL')u.recharge-=bonus;
    }
    if(u.withdraw&&!u.withdrew&&trigger(u,u.withdraw)&&c.canTap()){
      u.withdrew=true;u.active=false;u.death=t;u.lock=null;
      for(const e of live)if(e.blocker===u)free(e);
      log({action:'retreat',signal:u.withdraw.when,late:0});c.addCost(Math.floor(u.cost/2));
      mark('撤退',u.name+' · '+u.cell);return true;
    }
    if(u.activated&&t+eps>=u.ends){
      u.activated=false;u.ends=Infinity;
      if(u.kit==='liberator'){
        u.chargeRatio=0;u.nextCharge=t;u.chargeStart=t;u.sweepKills=0;
        for(const e of live)if(e.blocker===u)free(e);
      }
      change(u,base);
    }
    if(u.kit){
      const a=u.talents[0];
      if(u.kit==='shield'&&t+eps>=u.nextWard){u.wards=Math.min(a.max_times,u.wards+1);u.nextWard+=a.interval}
      if(u.name==='塞雷娅'&&t+eps>=u.nextLayer&&u.layers<a.max_stack_cnt){u.layers++;u.nextLayer+=a.interval;panel(u)}
      if(u.kit==='liberator'&&!u.activated&&t+eps>=u.nextCharge){
        u.chargeRatio=Math.min(1,Math.floor(t-u.chargeStart+eps)/u.trait.max_stack_cnt);u.nextCharge+=1;panel(u);
      }
      if(u.kit==='thorns'&&t>=u.lastAttack+u.talents[1].delay)restore(u,u.max*u.talents[1].hp_recovery_per_sec_by_max_hp_ratio*dt*c.regen,'故土潮声');
      if(u.activated&&p.hp_recovery_per_sec_by_max_hp_ratio)restore(u,u.max*p.hp_recovery_per_sec_by_max_hp_ratio*dt*c.regen,u.skill.name);
      if(u.activated&&p.hp_recovery_per_sec)restore(u,p.hp_recovery_per_sec*dt*c.regen,u.skill.name);
      if(!u.activated&&u.skill.recovery==='INCREASE_WITH_TIME'&&t>u.started+eps&&t>=u.spLock)
        u.sp=Math.min(u.skill.cost*(p.ct??1),u.sp+dt*(1+u.natural));
      if(!u.activated&&u.sp+eps>=u.skill.cost&&u.skill.type==='AUTO'){
        if(u.kit==='charge'){
          c.addCost(p.cost);u.casts++;u.sp=0;u.spLock=t+1;
        }else if(['extend','radiant','wolf'].includes(u.kit)){
          u.activated=true;u.casts++;u.sp=0;u.ends=u.skill.duration<0?Infinity:t+u.skill.duration;
          change(u,base);mark('技能自动开启',u.name+' · '+u.skill.name);
        }
      }
    }
    if(perfumer?.active)restore(u,perfumer.talents[0].atk_to_hp_recovery_ratio*perfumer.atk*dt*c.regen,'薰衣草');
    const i=u.manualIndex,o=u.orders[i];
    if(o&&!u.activated&&scheduled(u,o,i)){
      const when=u.triggered;
      u.activated=true;u.casts++;u.manualIndex++;u.sp=0;u.triggered=null;
      u.ends=u.kit==='stance'||u.kit==='thorns'&&u.casts>1?Infinity:t+u.skill.duration;
      u.recharge=u.ends+u.skill.cost/(1+(u.kit?0:abyss));
      if(u.kit==='liberator'){u.sweepKills=0;u.chargeRatio=Math.min(1,Math.floor(t-u.chargeStart+eps)/u.trait.max_stack_cnt)}
      change(u,base);
      log({action:'skill',skill:u.skill.name,signal:o.when,cueAt:+when.t.toFixed(2),cueKills:when.kills,
        until:Number.isFinite(u.ends)?+u.ends.toFixed(2):null,wait:+Math.max(0,t-when.at).toFixed(2),late:0});
      mark('手动开技',u.name+' · '+u.skill.name);
    }
    return false;
  }
  return {initialCost,canTap:c.canTap,taunt,stats:panel,defend,damage,afterHit,damageEnemy,ally,targets,windup,ongoing,deploy,tick,sp};
}
