import {openDB} from '../catalog/db.mjs';
import {patriotData} from './data.mjs';
import {validate718} from './checks.js';
import {loadouts} from './guide.mjs';
import {writeFileSync} from 'node:fs';
const db=openDB(),d=patriotData(db);db.close();
const preset=loadouts()[0],items=[];
const changes=[['Y3','X3','Y3',90,10],['Y3','X3','none',90,10],['Y2','X3','Y2',90,10],
 ['Y2','X2','Y2',90,10],['Y3','X2','none',90,10],['Y3','X2','Y2',90,10],['Y3','X3','Y2',90,10],
 ['Y3','X2','Y3',90,10],['X3','X3','Y3',90,10],['Y3','X3','Y3',60,10],['Y3','X3','Y3',80,10],
 ['Y3','X3','Y3',90,9],['Y3','X3','Y3',90,8],['Y3','X3','Y3',90,7],['Y3','none','Y3',90,10],['none','X3','Y3',90,10]];
for(const [u,g,s,level,skill] of changes){
  const q=structuredClone(preset.request);
  Object.assign(q.training.乌尔比安,{module:u,level,skillLevel:skill});
  q.training.歌蕾蒂娅.module=g;
  q.training.斯卡蒂.module=s;
  const r=validate718(d,q,preset.plan,{trials:256});
  items.push({u,g,s,level,skill,base:r.main.eligible,checks:r.held,grid:r.grid.held,trials:r.sensitivity.held,low:r.main.minHpFraction,
    first:r.main.phases.first,hits:r.main.phases.hits,failed:r.checks.filter(z=>!z.ok).map(z=>z.name)});
  console.log(u,g,s,level,skill,r.main.eligible,r.held,r.grid.held,r.sensitivity.held);
}
writeFileSync(new URL('../results/7-18-thresholds.json',import.meta.url),JSON.stringify(items,null,2)+'\n');
