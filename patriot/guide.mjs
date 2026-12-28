import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {makeTeam,simulate718} from './engine.js';
import {validate718} from './checks.js';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n/g,'\n').trimEnd();
const safe=s=>JSON.stringify(s).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
export const loadouts=()=>JSON.parse(read('loadouts.json'));
export function publication(d,g){
  if(!g?.digest||g.revision!==1)return null;
  try{return JSON.parse(read('evidence.json')).find(x=>x.id===g.id&&x.digest===g.digest&&x.input===d.digest)??null;}
  catch{return null;}
}
export function card718(d,item,result){
  const {id,title,variant,notes,plan,request}=item;
  const sim=result??validate718(d,request,plan);
  const tm=makeTeam(d,plan,request);
  const active=tm.filter(u=>!u.reserve);
  const units=tm.map(u=>({name:u.name,level:u.level,number:u.number,sl:u.skillLevel,type:u.skill.type,skill:u.skill.name,
    potential:u.potential,moduleName:u.mod,gear:u.gear,cell:u.cell,facing:u.facing,at:u.at,cost:u.cost,reserve:u.reserve,range:u.range,trust:u.trust}));
  const prev=sim.sensitivity?null:publication(d,item);
  const grid=[sim.grid.held,sim.grid.total],checks=[sim.held,sim.checkCount??sim.checks.length],stress=sim.sensitivity??prev?.sensitivity;
  const risk=sim.failed??sim.checks.filter(t=>!t.ok).map(t=>t.name);
  const test=sim.extremes?.map(x=>({name:x.name,ok:x.ok,leaks:x.leaks,down:x.down,settings:x.settings}))??prev?.test;
  const comparison=[];
  if(active.length===3&&!request.bench?.length&&active[2].name==='斯卡蒂'){
    const z=simulate718(d,makeTeam(d,plan.slice(0,-1),{...request,required:[],minOperators:1,bench:['斯卡蒂']}));
    comparison.push({title:'斯卡蒂只编队',note:'保留编队增益，移除第三步。',kills:z.kills,leaks:z.leaks,down:z.casualties,first:z.firstLeak});
  }
  return {id,title,variant:variant??prev?.variant??title,notes,plan,request,units,checks,grid,risk,comparison,
    ...(sim.main.devices?{devices:sim.main.devices}:{}),
    sensitivity:stress?{held:stress.held,total:stress.total,worst:stress.worst,first:stress.first,end:stress.end}:null,
    test,baseline:{time:sim.main.time,stacksAt:sim.main.events.find(e=>e.key==='满层')?.t,phases:sim.main.phases,lowHP:sim.main.lowHP,kills:sim.main.kills,leaks:sim.main.leaks,
      down:sim.main.casualties,finish:sim.main.noInputAfter,units:sim.main.units}};
}
export function page718(d,cards,info={}){
  if(!cards.length)throw Error('没有可回放的记录');
  const js="'use strict';\n(()=>{\n"+read('engine.js').replace(/^export /gm,'')+'\n'+read('player.js')+'\n})();';
  new Script(js);
  if(/<\/script/i.test(js))throw Error('脚本内容无效');
  return read('page.html').replace('/*css*/',()=>read('style.css'))
    .replace('/*payload*/',()=>safe({d,cards,info})).replace('/*js*/',()=>js)+'\n';
}
