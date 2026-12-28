import {makeTeam,simulate718,cellName} from './engine.js';
import {patriotData} from './data.mjs';
import {openDB} from '../catalog/db.mjs';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
export function sweep(data,{potential=1,gladiia=1,hz=30}={}){
  // Full Cartesian product over the ordinary, deployable ground cells. Fixed skills
  // and funding order, no reserve or extra waiting. Stop a losing trial at the
  // very first irrecoverable failure. Other teams and delays are outside this set.
  const choices=[];
  for(const [r,line] of data.grid.entries())for(const [c,x] of [...line].entries()){
    if(x==='m')for(const facing of ['N','S','W','E'])choices.push({cell:cellName(c,7-r),facing});
  }
  let total=0;const failed={leak:0,death:0,other:0},solutions=[];
  const request={stage:'7-18',maxOperators:2,elite:2,level:90,trust:true,skillLevel:10,strict:true,noDeaths:true,maxLeaks:0,
    training:{乌尔比安:{skill:2,skillLevel:10,potential},歌蕾蒂娅:{module:'X3',skill:1,skillLevel:10,potential:gladiia}}};
  for(const a of choices)for(const b of choices){
    if(a.cell===b.cell)continue;
    const one={name:'乌尔比安',...a},two={name:'歌蕾蒂娅',...b};
    for(const plan of [[one,two],[two,one]])for(const mod of ['Y3','X3']){
      const q={...request,training:{...request.training,乌尔比安:{...request.training.乌尔比安,module:mod}}};
      const tm=makeTeam(data,plan,q);
      const x=simulate718(data,tm,{hz,stopEarly:true});
      total++;
      if(!x.eligible){failed[x.leaks?'leak':x.casualties.length?'death':'other']++;continue;}
      solutions.push({plan,mod,hp:x.minHpFraction,first:x.phases.first,second:x.phases.end,time:x.time});
    }
  }
  return {model:data.model,rev:data.rev,digest:data.digest,ground:choices.length/4,hz,variants:['Y3','X3'],request,total,failed,passed:solutions.length,solutions};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const db=openDB(),d=patriotData(db);db.close();
  const runs=[];
  for(const [potential,gladiia] of [[1,1],[5,6]]){
    const result=sweep(d,{potential,gladiia});
    console.log({potential,gladiia,layouts:result.total,passed:result.passed,failed:result.failed});
    runs.push(result);
  }
  writeFileSync(new URL('../results/7-18-duels.json',import.meta.url),JSON.stringify(runs,null,2)+'\n');
}
