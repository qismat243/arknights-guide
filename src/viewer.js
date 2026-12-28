import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { report } from './report.js';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
// Concatenate the small, private browser modules into an offline script.
// A compilation check above the write boundary prevents broken snapshots.
function bundle(files){
  return files.map(file=>'\n// '+file+'\n'+read(file)
    .replace(/^import .+?;[\t ]*$/gm,'')
    .replace(/^export \{[^}]*\};[\t ]*$/gm,'')
    .replace(/^export (?=(const|function\*?|class|let) )/gm,'')).join('\n');
}
function encode(v){return JSON.stringify(v).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');}
export function viewer(db,s,cards,info={}){
  if(!cards.length)return report(s,db.meta,cards,info);
  const base=['styles/rules.js','src/stage.js','src/roster.js','battle-sim.js','src/request.js'];
  const worker=bundle([...base,'src/checks.js','src/lanes.js','src/refine.js','src/relay.js','solver.js','player/worker.js']);
  const library=bundle([...base,'src/playback.js','src/diagram.js']);
  const ui=bundle(['player/icons.js','player/board.js','player/app.js','player/actions.js','player/timing.js']);
  const css=read('player/theme.css');
  const script="'use strict';\n(function(){\n"+library+
   '\nconst solverCode='+encode(worker)+';\n'+
   'const cleanShell="<!doctype html>\\n"+document.documentElement.outerHTML.replace(document.getElementById("payload").textContent,()=>"%%SAVED_CASE%%");\n'+ui+'\n})();';
  new Script(worker);new Script(script);
  if(/<\/script/i.test(script))throw Error('脚本中有提前结束标记');
  const compact=cards.map(({title,description,variant,request,solution:a})=>({
    title,description,variant,request:request??info.request,plan:a.plan,held:a.held,checkCount:a.checkCount??a.checks.length,
    gridHeld:a.grid?.held,gridTotal:a.grid?.total,failed:a.failed??a.checks.filter(x=>!x.ok).map(x=>x.name)
  }));
  const summary=info.search?'本轮初筛 '+info.search.screened+' 组，复核 '+info.search.checked+' 组。':'经单独复核的精选方案。';
  const req=compact[0].request,challenge=({maneuver:'换位',solo:'单人',relay:'自忍',single_core:(req.core??'')+'单核'})[req.challenge];
  const original={cards:compact,summary,index:0,t:info.t??(['relay','maneuver'].includes(req.challenge)?0:compact[0].plan.length>1?cards[0].solution.main.steps.at(-1).at:0),
    query:s.code+'，'+(challenge?challenge+'，':'')+'最多'+(info.request?.maxOperators??req.maxOperators??(req.challenge==='solo'?1:4))+'人，老干员，精'+['零','一','二'][req.elite??(challenge?2:1)]+(req.level??(challenge?60:40))+'级，零漏怪'};
  return read('player/template.html').replace('/*PLAYER_CSS*/',()=>css)
    .replace('/*DATA*/',()=>encode({db,original,collection:info.collection})).replace('/*SCRIPT*/',()=>script);
}
