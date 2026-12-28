import {makeTeam,simulate718} from './engine.js';

// Keep parametric uncertainty separate from counterfactual changes to game rules.
export function patriotChecks(plan,devices=[]){
  return [
    ['原始时间轴',{raw:true}],['全部晚放 3 秒',{delay:3}],['全部晚放 5 秒',{delay:5}],
    ...plan.map((u,i)=>['第 '+(i+1)+' 位晚放 3 秒',{delay:3,late:i}]),
    ['投射与前摇更慢',{hitDelay:.83}],['动作优先级反转',{alliesFirst:true,looseTarget:true}],
    ['敌人移速提高 5%',{enemySpeed:1.05}],['敌人移速降低 5%',{enemySpeed:.95}],
    ['敌方攻击加快',{foeInterval:.96}],['无提前预警的四连击',{bossWindup:.2,volleySpan:.4,finishVolley:true}],
    ['四连击伤害采用较高值',{forceBossAttack:2880,finishVolley:true}],
    ['阻挡和射程边缘',{blockRadius:.73,rangeRadius:.51,collision:.26}],
    ['阻挡偏移减小',{blockRadius:.47,rangeRadius:.5,collision:.15}],
    ['较快投弹与无地形助攻',{pulseStart:7,pulseInterval:7,disableAltarDamage:true}],
    ['完全不计祭坛对敌伤害',{disableAltarDamage:true}],
    ['敌人射击不停步',{movingFire:true}],['不计拉动和沿途伤害',{pull:false}],
    ['歌蕾蒂娅回转延长',{hookLock:2.4}],['拉动效果减半',{pullScale:.5}],
    ['重生期间维持命令，波次偏早',{waveShift:-3,keepAura:true}],
    ['重生期间移除命令，波次偏晚',{keepAura:false,waveShift:3}],
    ['攻击间隔增加 4%',{attackTime:1.04}],['偏早开打与前摇叠加',{raw:true,enemySpeed:1.04,hitDelay:.78,attackTime:1.03}],
    ['被动恢复降低 10%',{regen:.9,heal:.9}],
    ['首领技能无敌多一秒',{immuneShift:1}],
    ['强化敌方攻击 8%',{enemyAtk:1.08}],
    ['敌人生命提高 5%',{enemyHp:1.05}],
    ['输出降低 5%',{output:.95}],
    ['提前清场与偏慢时序',{raw:true,pulseInterval:7,enemySpeed:1.04,attackTime:1.03,delay:2,alliesFirst:true}],
    ['时间步减半',{hz:60}],
    ...(devices.length?[
      ['装置触发判定 0.45 格',{deviceRadius:.45}],['装置触发判定 0.65 格',{deviceRadius:.65}],
      ['起效晚一秒',{chargeOffset:1}],['起效早一秒',{chargeOffset:-1}],
      ['装置自身不计额外增伤',{deviceNoBonus:true}],
      ...devices.map((m,i)=>[m.cell+' 晚放 5 秒',{delay:5,late:plan.length+i}]),
      ['最后一枚提前 5 秒',{deviceDelay:devices.map((_,i)=>i===devices.length-1?-5:0)}],
      // Regression cases found in the extended deterministic perturbation sweep.
      ...[310,818].map(i=>['第二波交接偏移 '+(i+1),deviceJitter(rollCases(i+1)[i],devices)])
    ]:[])
  ];
}
export function patriotGrid(){
  const grid=[];
  for(const enemySpeed of [.95,1,1.05])
  for(const hitDelay of [.38,.67])
  for(const attackTime of [.99,1.03])
  for(const raw of [false,true])
  for(const waveShift of [-1,1])
  for(const pulseInterval of [7,8])
    grid.push({enemySpeed,hitDelay,attackTime,raw,waveShift,pulseInterval});
  return grid;
}
export function rollCases(n=256){
  let n0=718971;
  function draw(a,b){n0=(Math.imul(1664525,n0)+1013904223)>>>0;return Math.round((a+(b-a)*n0/4294967296)*1000)/1000;}
  return Array.from({length:n},(_,seed)=>({seed,raw:draw(0,1)<.5,alliesFirst:draw(0,1)<.5,swing:.035,
    extraDelay:[draw(0,3.5),draw(0,4),draw(0,6),draw(0,4)],
    enemySpeed:draw(.97,1.03),blockRadius:draw(.57,.73),rangeRadius:draw(.49,.63),bossWindup:draw(.27,.91),
    volleySpan:draw(.3,1.2),attackTime:draw(.99,1.035),hitDelay:draw(.36,.8),pullScale:draw(0,1.2),
    hookLock:draw(.7,2.2),waveShift:draw(-1.5,2.5),pulseStart:draw(7,8.6),pulseInterval:draw(7,8.3),
    spDelay:draw(0,1.25),waitCut:draw(-.1,.25),regen:draw(.97,1),finishVolley:true}));
}
export function extremes(){
  return [
    ['歌蕾蒂娅仅普攻',{noHook:true}],
    ['双重速度压力',{attackTime:1.07,bossWait:.97,enemySpeed:1.07}],
    ['叠层仅计 6 层',{stackCap:6}],
    ['叠层改为乘算后再加',{flatAfter:true}],
    ['输出降低 10%',{output:.90}],
    ['敌人攻击提高 15%',{enemyAtk:1.15}],
    ['重生期间加速出怪',{waveShift:-7,enemySpeed:1.08,raw:true}],
    ['全队晚放 7 秒',{delay:7}],
    ['停留缩短且晚放',{delay:3,waitCut:.5,raw:true,enemySpeed:1.055,hitDelay:.77,attackTime:1.035,forceBossAttack:2880,finishVolley:true}]
  ];
}
function deviceJitter(v,devices){
  return {...v,deviceDelay:devices.map((_,j)=>v.extraDelay[(j+2)%4]-2)};
}
function evaluate(d,tm,name,settings){
  const z=simulate718(d,tm,settings);
  return {name,ok:z.eligible,kills:z.kills,total:z.total,leaks:z.leaks,down:z.casualties,finish:z.noInputAfter,
    minHp:z.minHpFraction,time:z.time,first:z.phases.first??null,end:z.phases.end??null,
    hits:z.phases.hits??0,...(!z.eligible?{firstLeak:z.leaked[0]??null,low:z.lowHP}:{}),settings};
}
export function validate718(d,request,plan,{trials=0,adversarial=false}={}){
  const tm=makeTeam(d,plan,request),main=simulate718(d,tm,{trace:true});
  const checks=patriotChecks(plan,request.devices).map(([name,v])=>evaluate(d,tm,name,v));
  const grid=patriotGrid().map((v,i)=>evaluate(d,tm,'组合 '+(i+1),v));
  const held=checks.filter(t=>t.ok).length;
  const reserve=tm.filter(u=>u.reserve).map(u=>({name:u.name,id:u.id,level:u.level,elite:u.elite,
    potential:u.potential,gear:u.gear,module:u.modId,moduleName:u.mod,trust:u.trust}));
  const out={model:d.model,eligible:main.eligible,allPassed:held===checks.length,held,checks,plan,main,reserve,
    grid:{held:grid.filter(c=>c.ok).length,total:grid.length,cases:grid},
    minimum:Math.min(main.minHpFraction,...checks.concat(grid).map(x=>x.minHp))};
  if(trials){
    const extra=rollCases(trials).map((v,i)=>{
      return evaluate(d,tm,'扰动 '+(i+1),request.devices?.length?deviceJitter(v,request.devices):v);
    });
    out.sensitivity={held:extra.filter(r=>r.ok).length,total:extra.length,failures:extra.filter(r=>!r.ok).slice(0,10),
      worst:Math.min(...extra.map(c=>c.minHp)),first:[Math.min(...extra.map(c=>c.first??Infinity)),Math.max(...extra.map(c=>c.first??0))],
      end:[Math.min(...extra.map(c=>c.end??Infinity)),Math.max(...extra.map(c=>c.end??0))]};
  }
  if(adversarial)out.extremes=extremes().map(([name,v])=>evaluate(d,tm,name,v));
  return out;
}
