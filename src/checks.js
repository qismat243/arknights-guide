// Fixed, named counterfactuals. Counts describe the grid of tests, not a win probability.
export function scenarios(plan,stage=null){
  const tests=[
    ['常规',{}],
    ['直接累加出怪时间',{raw:true}],
    ['全部晚放 3 秒',{delay:3}],
    ['全部晚放 5 秒',{delay:5}],
    ['敌人移速提高 10%',{enemySpeed:1.1}],
    ['敌人生命提高 10%',{enemyHp:1.1}],
    ['敌人攻击提高 15%',{enemyAtk:1.15}],
    ['我方攻击间隔延长 10%',{slow:1.1}],
    ['我方输出与治疗降低 10%',{output:.9}],
    ['攻击前摇延长',{windup:.64}],
    ['关闭所有技能收益',{skipSkills:true,noBonusDP:true}],
    ['偏快出怪、反向处理同优先级目标',{raw:true,swap:true,enemySpeed:1.05}],
    ['格边界与阻挡偏移',{blockOffset:.53,rangeLoss:.05,exitPad:.5}],
    ['阻挡目标贴近阻挡格',{aimBlocked:true,blockOffset:.42,windup:.5}],
    ['快慢敌人交错并延迟部署',{speedShift:.085,delay:3,swap:true,raw:true}],
    ['组合压力',{enemySpeed:1.1,enemyHp:1.08,slow:1.08,delay:3,enemyAtk:1.1,raw:true}],
    ['无技能组合压力',{enemySpeed:1.12,enemyHp:1.1,enemyAtk:1.15,slow:1.1,skipSkills:true,noBonusDP:true,delay:4,raw:true}],
    ['晚放且减小瞄准范围',{delay:4,raw:true,rangeLoss:.09,swap:true}]
  ];
  plan.forEach((p,i)=>tests.push(['第 '+(i+1)+' 位晚放 3 秒',{delay:3,lateIndex:i}]));
  if(stage?.dream)tests.push(
    ['小睡延长 1 秒',{dozeExtra:1}],
    ['不计梦域与邮差的额外技力',{noDreamBonus:true}],
    ['延迟结算反伤',{deathDelay:.65,windup:.52}],
    ['小睡与出怪叠加',{raw:true,delay:3,dozeExtra:.6,noDreamBonus:true,enemySpeed:1.05}]);
  if(stage?.sky)tests.push(
    ['较小的对空阻挡半径',{airRadius:.46}],
    ['忽略汽水瓶生命流失',{noDecay:true}],
    ['汽水瓶更快加速',{sodaRamp:1.2}],
    ['面包弹道提前',{bombPhase:1.15,bombDelay:.3}],
    ['完全不依赖空中阻挡',{noAirBlock:true}]);
  return tests;
}

// Independent factorial grid: 2 × 3 × 2 × 2 × 2 × 2 = 96 trials.
export function stressGrid(stage=null){
  const tests=[];
  for(const raw of [false,true])
  for(const enemySpeed of [.9,1,1.1])
  for(const slow of [.98,1.08])
  for(const skipSkills of [false,true])
  for(const blockOffset of [.42,.54])
  for(const delay of [0,5])
    tests.push({raw,enemySpeed,slow,skipSkills,...(stage?.sky?{airRadius:blockOffset===.42 ? .46 : .89}:{blockOffset}),delay});
  return tests;
}
