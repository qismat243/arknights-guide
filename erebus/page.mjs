import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n/g,'\n').trimEnd();
export const playsH=()=>JSON.parse(read('plays.json'));
export function cardH(item,r){
  return {id:item.id,title:item.title,notes:item.notes,request:item.request,plan:item.plan,
    checks:[r.held,r.checkCount??r.checks.length],grid:[r.grid.held,r.grid.total],trials:r.sensitivity?[r.sensitivity.held,r.sensitivity.total]:null,
    robust:r.allPassed&&(!r.sensitivity||r.sensitivity.held===r.sensitivity.total),risk:r.failed??r.checks.filter(x=>!x.ok).map(c=>c.name)};
}
export function pageH(d,cards){
  if(!cards.length)throw Error('当前没有可展示的 H8-4 方案');
  const script="'use strict';\n(()=>{\n"+read('../styles/rules.js').replace(/^export /gm,'')+'\n'+read('core.js').replace(/^import .+?;[\\t ]*$/gm,'').replace(/^export /gm,'')+'\n'+read('player.js')+'\n})();';
  new Script(script);
  if(/<\/script/i.test(script))throw Error('脚本提前结束');
  const json=JSON.stringify({d,cards}).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
  return read('page.html').replace('/*css*/',()=>read('style.css')).replace('/*payload*/',()=>json).replace('/*js*/',()=>script)+'\n';
}
