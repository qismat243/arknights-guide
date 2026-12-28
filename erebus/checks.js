import {runH,layoutH} from './core.js';
export function individualH(){
  return [
    ['原始出场时间',{raw:true}],['初动 +2 秒',{delay:2}],['我方输出 -10%',{output:.9}],['我方输出 +10%',{output:1.1}],
    ['敌速 +10%',{speed:1.1}],['敌速 -10%',{speed:.9}],['敌方生命 +8%',{enemyHp:1.08}],['敌方攻击 +8%',{enemyAtk:1.08}],
    ['黑蛇行速 -6%',{bossSpeed:.94}],['黑蛇行速 +6%',{bossSpeed:1.06}],['攻击前摇变长',{wind:.65,enemyWind:.65}],
    ['出手间隔 +7%',{slow:1.07}],['医疗量 -10%',{heal:.9,regen:.9}],['地面阻挡边界 0.45',{blockRadius:.45}],
    ['范围判定扩大',{rad:.6,collision:.3}],['额外法术触发',{includeBonus:true,seed:7459}],
    ['不计塔露拉足迹',{noTrail:true}],['不计元素爆发',{noElement:true}],['簇火第一轮推迟',{firstFire:80/30}],
    ['无人机由逻各斯独立处理',{noFireAir:true}],['灼息不触发乌尔比安自疗',{damageTick:false}],
    ['灼息覆盖刷新伤害计时',{resetBurn:true}],['黑蛇招式偏晚',{ignDelay:1.5}],['首领无敌多 1 秒',{extraImmune:1}],
    ['快速火球',{bulletSpeed:2.2,firstGap:.5,projectileRadius:.48}],['慢速火球',{bulletSpeed:1.4,firstGap:2,ballStart:-.5}],
    ['技能指令晚 1 秒',{triggerLag:1}],['关闭拉力收益',{noHook:true}],['加倍时间分辨率',{hz:60}],
    ['技能初动与同帧顺序',{firstFire:80/30,enemyWind:.7,rad:.6,includeBonus:true,seed:427}],
    ['黑蛇伤害与引爆压力',{enemyAtk:1.03,ignDelay:1,heal:.98,speed:1.05,raw:true}],
    ['回转偏慢与伤害叠加',{clock:.99,triggerLag:1,includeBonus:true,output:1.05,seed:244}]
  ];
}
export function gridH(){
  const pack=[];
  for(const raw of [false,true])for(const speed of [.94,1,1.06])for(const bulletSpeed of [1.45,2.1])
    for(const slow of [.98,1.04])for(const triggerLag of [0,1])for(const includeBonus of [false,true]){
      pack.push({raw,speed,bulletSpeed,slow,triggerLag,includeBonus,seed:501+pack.length});
    }
  return pack;
}
export function variationsH(n=96,seed=818441){
  let state=seed>>>0;
  function draw(l,h){state=(Math.imul(1664525,state)+1013904223)>>>0;return Math.round((l+(h-l)*state/4294967296)*1000)/1000;}
  return Array.from({length:n},(_,i)=>({seed:seed+i,raw:draw(0,1)<.5,wind:draw(.3,.6),enemyWind:draw(.32,.83),
    speed:draw(.94,1.06),bossSpeed:draw(.96,1.04),enemyHp:draw(.97,1.04),enemyAtk:draw(.98,1.025),firstFire:draw(.08,2.66),
    bulletSpeed:draw(1.4,2.15),ballStart:draw(-.4,0),firstGap:draw(.1,1.7),projectileRadius:draw(.24,.48),
    heal:draw(.97,1.03),ignDelay:draw(-.3,1.8),clock:draw(.98,1),blockRadius:draw(.5,.71),
    rad:draw(.49,.62),output:draw(.96,1.04),slow:draw(.97,1.04),includeBonus:true,collision:draw(.12,.27),
    delays:{T:draw(0,1.5),L:draw(0,1.8),H:draw(0,2),E:draw(0,2),U:draw(0,2),G:draw(0,2)},
    offsets:{T:[draw(-1,1.3),draw(-1,1.3),draw(-1,1.3),draw(-1,1.3)],L:[draw(-1,1),draw(-.8,1),draw(-.8,1)],H:[draw(-.5,1),draw(-.5,1)]}}));
}
export const briefH=z=>({ok:z.eligible,kills:z.kills,evacuated:z.evacuated,wounded:z.civHit,dead:z.deadCiv,leaks:z.leaks,down:z.deaths.map(v=>v.name),
  low:z.low,lowInfo:z.lowInfo,first:z.phases.first,second:z.phases.second,cleared:z.stats.swallowed,blocked:z.stats.hitAlly,
  branch:z.stats.remnant,time:z.time,unplayed:z.missing,earliestLeak:z.losses[0],firstCivil:z.neutralLoss[0]});
export function checkH(d,q,plan,{n=0,seed=818441}={}){
  const team=layoutH(d,plan,q),main=runH(d,team,{trace:true}),trial=([name,settings])=>({name,settings,...briefH(runH(d,team,settings))});
  const checks=individualH().map(trial),cases=gridH().map((settings,i)=>trial(['组合 '+(i+1),settings]));
  const roll=variationsH(n,seed).map((s,i)=>trial(['扰动 '+(i+1),s]));
  const held=checks.filter(c=>c.ok).length;
  const grid={held:cases.filter(c=>c.ok).length,total:cases.length,cases};
  const actual=roll.filter(x=>x.ok);
  const bounds=k=>actual.length?[Math.min(...actual.map(x=>x[k])),Math.max(...actual.map(x=>x[k]))]:null;
  const sensitivity=n?{seed,total:n,held:actual.length,failed:roll.filter(c=>!c.ok).slice(0,10),first:bounds('first'),second:bounds('second'),
    worst:Math.min(...roll.map(c=>c.low))}:null;
  return {model:d.model,eligible:main.eligible,plan,team,main,checks,held,grid,minimum:Math.min(main.low,...checks.concat(cases).map(c=>c.low)),
    allPassed:main.eligible&&held===checks.length&&grid.held===grid.total&&(!n||actual.length===n),sensitivity};
}
