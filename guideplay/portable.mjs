import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {actorData} from './tracks.mjs';
import {ensure} from '../catalog/source.mjs';
import {simulate718} from '../patriot/engine.js';
const read=s=>readFileSync(new URL('../'+s,import.meta.url),'utf8').replaceAll('\r\n','\n');
const js=s=>read(s).replace(/^import [^\n]+;\s*$/gm,'').replace(/^export (?=(const|function|async function) )/gm,'');
export function mobilePage(db,g,potential,{fresh=false}={}){
  const {d,record,team}=actorData(db,g,potential,{fresh});
  const z=simulate718(d,team,{trace:true,signal:record.signal});
  ensure(z.eligible&&z.kills===96,'当前潜能组合未通过，暂不导出为可跟打方案');
  const levels=team.map(o=>o.potential);
  // Only the numerical model of this encounter, no paths, server tokens,
  // player notes or private library records travel to the phone.
  const clean={id:'local-star',revision:1,title:'深海三人 · 全地面',signal:record.signal,plan:record.plan,
    request:{stage:d.code,elite:2,strict:false,skillLevel:10,level:90,trust:true,maxOperators:3,
      training:Object.fromEntries(team.map(o=>[o.name,{potential:o.potential,level:o.level,elite:2,skill:o.number,skillLevel:o.skillLevel,trust:o.trust,module:o.gear}]))},
    proof:record.proof};
  const {alternates,...single}=d;
  // No random branch and no regeneration from names. Preserve the
  // numerical loadout and actual action order.
  single.pool=Object.fromEntries(team.map(o=>[o.name,d.pool[o.name]]));
  const encoded=JSON.stringify({d:single,record:clean,levels}).replaceAll('<','\\u003c');
  const client='const {makeTeam,simulate718}=(()=>{'+js('patriot/engine.js')+'\nreturn {makeTeam,simulate718}})();\n'+js('guideplay/series.js')+'\n'+js('hub/atlas.js').split('function cover(')[0]+'\n'+js('hub/pocket.js')+'\n'+js('hub/effects.js')+'\n'+js('hub/motion.js')+'\n'+js('hub/practice.js').split('async function mount(')[0]+'\n'+read('guideplay/phone.js');
  new Script(client);
  ensure(!/<\/script/i.test(client),'脚本标记错误');
  const safe=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const list=z.actions.map(o=>'<li><b>'+safe(o.name)+'</b>　'+(o.action==='deploy'?'部署前 '+o.dp+' 费　'+safe(o.cell)+' '+({N:'↑',E:'→',S:'↓',W:'←'})[o.facing]:
    o.signal==='boss'?'在夹击点看到乌尔比安第 '+record.signal.hits+' 次命中爱国者，开三技能':o.signal==='ready'?'三技能亮起再开':'参考时间 '+o.at+' 秒开技')+'</li>').join('');
  const fallback='<div style="max-width:640px;margin:20px auto;font:16px/2 sans-serif;padding:15px"><h2>H7-4 · 深海三人</h2><p>精二满级、满信赖、专三，左上 A1。请用浏览器打开以查看地图与潜能调整。</p><p>'+team.map(t=>safe(t.name)+' '+t.potential+' 潜 S'+t.number+' '+t.gear).join('<br>')+'</p><ol>'+list+'</ol><p>数值模拟，实战待核。</p></div>';
  return '<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="color-scheme" content="dark"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; base-uri \'none\'; form-action \'none\'"><title>H7-4 · 深海三人 | 手机跟打</title><style>'+read('hub/portal.css')+'\n'+read('hub/practice.css')+'</style></head><body class="watching"><main class="wrap" id="portal">'+fallback+'</main><div id="notice" role="status" hidden></div><script id="payload" type="application/json">'+encoded+'</script><script>\n'+client+'\n</script></body></html>';
}
