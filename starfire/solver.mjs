// H7-4: three Abyssal Hunters. No reserve operators, mines, high tiles or
// substitutes. This solver never imports the viewer. An input references
// the third anchor hit, then the next visible ready icon on the same skill.
import {ensure} from '../catalog/source.mjs';
import {makeTeam,simulate718} from '../patriot/engine.js';
import {styleReport,rulesFor} from '../styles/rules.js';
import {classifyTeam} from '../showcase/headline.js';
import {FIRE_MODEL} from './data.mjs';
export const keys=['歌蕾蒂娅','乌尔比安','归溟幽灵鲨'];
export const fireTitle='H7-4 · 深海三人全地面 · 夹击爱国者';
export const fireTags=['绝境作战','首领战','深海猎人','三人','全地面','无后备','手动开技','待实战'];
export const standard=Object.fromEntries(keys.map((name,i)=>[name,{elite:2,level:90,trust:true,skillLevel:10,
  potential:[4,5,4][i],module:['X3','Y3','Y3'][i],skill:[1,2,3][i]}]));
export const focusSignal={hits:3,atGate:true,react:.5,ready:.7};
export const cues=(p=focusSignal)=>({hits:p.hits,atGate:true,react:p.react,ready:p.ready});
export const blueprint=()=>keys.map((name,i)=>({name,cell:['B5','D3','D5'][i],facing:['E','S','N'][i],
  ...(i===2?{casts:[{at:239.07},{at:291.43}]}:{})}));
export function fireSettings(d,req={}){
  const q={stage:d.code,challenge:'starfire',strict:false,maxOperators:3,maxLeaks:0,noDeaths:true,trust:true,elite:2,level:90,skillLevel:10,
    ...req};
  const rule=rulesFor(q);
  if(q.fireSignal){const c=q.fireSignal;ensure(c.atGate===true&&Number.isInteger(c.hits)&&c.hits>=1&&c.hits<=8&&[c.react,c.ready].every(f=>Number.isFinite(f)&&f>=0&&f<=4),'画面信号格式不正确');}
  ensure([undefined,'starfire'].includes(req.challenge)&&q.stage===d.code&&!q.strict&&!q.noModules&&
    (q.maxOperators??3)>=3&&(q.minOperators??1)<=3&&rule.slots>=3&&rule.cells>=3&&rule.minCells<=3&&
    !q.minRedeploys&&!q.requireMove&&!q.core&&!q.supportStars&&!q.bench?.length&&!q.devices&&!q.maxDevices&&
    (q.maxLeaks??0)===0&&q.noDeaths!==false&&q.allowManualEquipped!==false,'星火专项只搜三名深海猎人，全地面，无后备，不换人，需要手动开技');
  ensure(q.trust&&q.elite===2&&q.level===90&&q.skillLevel===10&&(q.maxRarity??6)===6&&rule.maxStars>=18&&
    rule.ids.every(k=>['no_rng','no_medic','no_devices'].includes(k))&&!rule.skill.length&&!rule.basic.length&&
    !q.banClasses?.some(t=>['WARRIOR','SPECIAL'].includes(t))&&(!rule.onlyClasses.length||['WARRIOR','SPECIAL'].every(t=>rule.onlyClasses.includes(t))),
    '本专项只适配精二满级、满信赖、专三。爱国者会命中干员，无法按忍宗或单职业认证');
  ensure(!q.onlyCells?.length||q.onlyCells.length>=3,'可用格不足');
  ensure(!q.faction||q.faction==='abyssal','当前只支持深海猎人');
  ensure((q.maxActions??999)>=5&&(q.maxStars??18)>=18,'星火专项至少需要五次手动操作');
  ensure(!q.required||q.required.every(n=>keys.includes(n)),'必带名单超出专项');
  ensure(Object.keys(q.training??{}).every(n=>keys.includes(n)),'练度名单超出专项');
  q.training=Object.fromEntries(keys.map(name=>{
    const a=standard[name],x={...a,...q.training?.[name]};
    ensure(Number.isInteger(x.potential)&&x.potential>=1&&x.potential<=6&&
      Object.keys(a).every(k=>k==='potential'||a[k]===x[k])&&!q.exclude?.includes(name)&&
      (!q.allow?.length||q.allow.includes(name)),'名单、练度或模组不匹配 '+name);
    return [name,x];
  }));
  return {...q,stage:d.code,challenge:'starfire',required:keys.slice(),groundOnly:true,faction:'abyssal',maxOperators:3,styles:[...new Set(['no_rng','no_devices',...q.styles??[]])]};
}
export function fireTeam(d,q,plan){
  ensure(Array.isArray(plan)&&plan.length===3&&keys.every(name=>plan.some(t=>t.name===name)),'需三名指定干员，每人部署一次');
  const r=rulesFor(q);
  ensure(plan.every(a=>(!r.onlyCells.length||r.onlyCells.includes(a.cell))&&
    Object.keys(a).every(k=>['name','cell','facing','skillId','earliest','casts'].includes(k))&&
    (!a.casts?.length||a.name===keys[2]&&a.casts.every(k=>(k.after??'start')==='start'&&k.stop==null))),'部署格、手动技能或操作类型不符合要求');
  const team=makeTeam(d,plan,q);
  ensure(team.every(t=>!t.high&&!t.reserve&&d.pool[t.name].job!=='MEDIC'),'需要全地面深海编队');
  return team;
}
export function fireRun(d,q,p,opts={}){
  const team=fireTeam(d,q,p);
  const {signal,...settings}=opts;
  if(signal)ensure(team.find(a=>a.name===keys[2]).manual.length===2,'画面信号需要两次归鲨开技');
  const z=simulate718(d,team,{...settings,signal,audit:true});
  const style=styleReport(q,z.measurements);
  const eligible=z.eligible&&style.ok&&z.steps.at(-1)?.at<=(q.finishBy??600);
  return {...z,eligible,style,peakSlots:z.measurements.peak,damageEvents:z.measurements.damageEvents};
}
export const fixedTests=()=>[
  ['基准',{}],['步进 60 Hz',{hz:60}],['表内出怪时间',{raw:true}],['转角走格心',{path:'axis'}],
  ['另一等长路',{path:'flip'}],['不计地块偏移',{path:'center'}],['转角留宽',{path:'wide'}],
  ['不计算拖拽',{pull:false}],['输出减少 5%',{output:.95}],['敌人生命增加 5%',{enemyHp:1.05}],
  ['敌人攻击增加 5%',{enemyAtk:1.05}],['敌人移速增加 3%',{enemySpeed:1.03}],['敌人移速下降 3%',{enemySpeed:.97}],
  ['友方间隔延长 3%',{attackTime:1.03}],['阻挡半径 0.5',{blockRadius:.5}],['攻击边界 0.5',{rangeRadius:.5}],
  ['我方先手',{alliesFirst:true}],['技能重置攻击',{resetCast:true}],['拖拽落点偏晚',{hitDelay:.7}],
  ['首领移速增加 3%',{bossSpeed:1.03}],['首领移速下降 3%',{bossSpeed:.97}],['回血减弱 10%',{regen:.9}],
  ['四连击拉长',{volleySpan:1}],['技能额外攻击不生效',{noExtra:true}],['额外面板放在倍率后',{flatAfter:true}],
  ['延后部署一秒',{delay:1}],['不计额外范围',{collision:0}],['弹道破同优先顺序改变',{looseTarget:true}]
];
export function stressGrid(){
  const tests=[];
  for(const raw of [false,true])for(const path of [undefined,'axis','flip'])for(const enemySpeed of [.99,1.01])
    for(const blockRadius of [.56,.7071])for(const resetCast of [false,true])for(const output of [1,.985])
      tests.push({raw,...(path?{path}:{}),enemySpeed,blockRadius,resetCast,output});
  return tests;
}
const count=v=>v.filter(t=>t.ok).length;
const outcome=(z)=>({ok:z.eligible,kills:z.kills,total:z.total,leaks:z.leaks,down:z.casualties,
  time:z.time,minHp:z.minHpFraction,first:z.leaked[0]?.t??null,phase1:z.phases.first??null,phase2:z.phases.end??null});
export const fireResult=outcome;
export function validateFire(d,q,plan){
  const signal=q.fireSignal;
  const z=fireRun(d,q,plan,{signal,trace:true});
  if(signal&&z.eligible){
    const requested=plan.find(o=>o.name===keys[2]).casts;
    const played=z.actions.filter(a=>a.action==='skill');
    ensure(requested.every((a,i)=>Math.abs(a.at-played[i].at)<=.02),'指定秒数与画面触发时机不一致，请移除 fireSignal 后按指定秒数单独复算');
  }
  const checks=[],cases=[];
  if(z.eligible){
    for(const [name,settings] of fixedTests())checks.push({name,settings,...outcome(checks.length?fireRun(d,q,plan,{signal,...settings}):z)});
    for(const [i,config] of stressGrid().entries())cases.push({name:'交叉 '+(i+1),...outcome(fireRun(d,q,plan,{signal,...config}))});
  }else checks.push({name:'基准',settings:{},...outcome(z)});
  const held=count(checks),grid={cases,total:cases.length,held:count(cases)};
  const headline=classifyTeam({stage:d.code,team:z.style.stints,audit:z.style,complete:z.eligible,fewMax:3});
  if(z.eligible){
    headline.topics.push({id:'abyssal',label:'深海猎人'},{id:'ground',label:'全地面'});
    headline.title=fireTitle;headline.ok=true;
  }
  return {model:FIRE_MODEL,plan,main:z,checks,held,grid,minimum:Math.min(...checks.map(t=>t.minHp)),manualActions:z.manualActions,
    eligible:z.eligible,allPassed:z.eligible&&held===checks.length&&grid.held===cases.length,headline};
}
export function resolveSignal(d,q,p,signal){
  const a=fireRun(d,q,p,{signal});
  if(!a.eligible)return null;
  const casts=a.actions.filter(x=>x.action==='skill').map(k=>({at:Math.round(k.at*30)/30}));
  if(casts.length!==2)return null;
  const plan=p.map(o=>o.name===keys[2]?{...o,casts}:o);
  const exact=fireRun(d,q,plan);
  return exact.eligible?plan:null;
}
export const describeFire=q=>'只编三人，全地面，满级满信赖，专三。'+keys.map(n=>n+' '+q.training[n].potential+'潜 '+q.training[n].module).join('、')+
  '。不开其他手动技能。'+(q.fireSignal?'爱国者进入两人中间，乌尔比安第 '+q.fireSignal.hits+' 次命中后开归溟幽灵鲨三技能。下次技能亮起再开。':'按已保存的开技轴执行。')+' 数值近似，未实战。';
export function controlsFire(d,q,p){
  const single=(plan,settings={})=>outcome(fireRun(d,q,plan,settings));
  const fixed=single(p);
  const casts=p.find(o=>o.name===keys[2]).casts??[];
  const omission=casts.map((c,i)=>({at:c.at,...single(p.map(o=>o.name===keys[2]?{...o,casts:casts.filter((_,j)=>i!==j)}:o))}));
  const away=p.map(o=>o.name===keys[2]?{...o,facing:'E'}:o);
  const alternate=single(away);
  const order=[2,3,4,5].map(hits=>({hits,...single(p,{signal:{...focusSignal,hits}})}));
  return {fixed,omission,alternate,order};
}
