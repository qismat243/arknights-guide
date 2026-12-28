import {readFileSync} from 'node:fs';
import {model} from '../catalog/db.mjs';
import {viewer} from '../src/viewer.js';
import {adaptedStages} from '../src/stage.js';
// Never attach solutions from a different dataset to a newly exported player.
export function collectedViewer(db,stage,cards){
  const examples=JSON.parse(readFileSync(new URL('../library/examples.json',import.meta.url),'utf8'));
  const groups=new Map();
  for(const g of examples){
    if(g.rev!==db.meta.commit||g.model!==model||g.stage===stage.code||g.kind!=='simulation'||adaptedStages[g.stageId]!==g.stage)continue;
    const s=db.stages.find(t=>t.id===g.stageId);
    if(!s)continue;
    if(!groups.has(g.stage))groups.set(g.stage,{code:g.stage,name:g.name,mode:g.mode,cards:[],t:g.summary.finish});
    const list=groups.get(g.stage).cards;
    list.push({title:g.title,description:g.notes,request:g.request,plan:g.plan,held:g.summary.checks[0],checkCount:g.summary.checks[1],
      gridHeld:g.summary.grid[0],gridTotal:g.summary.grid[1],failed:g.summary.failed});
  }
  return viewer(db,stage,cards,{collection:[...groups.values()]});
}
