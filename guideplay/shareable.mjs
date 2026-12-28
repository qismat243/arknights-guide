// Stand-alone playback for a selected numerical solution. Only the displayed
// team and frames are included. The roster, notes and original request stay local.
import {Script} from 'node:vm';
import {readFileSync} from 'node:fs';
import {rehearsal} from './tracks.mjs';
import {mobilePage} from './portable.mjs';
import {getRecord} from '../library/archive.mjs';
import {FIRE} from '../starfire/data.mjs';
import {ensure} from '../catalog/source.mjs';
const read=k=>readFileSync(new URL('../'+k,import.meta.url),'utf8').replaceAll('\r\n','\n');
const js=s=>read(s).replace(/^import [^\n]+;\s*$/gm,'').replace(/^export (?=(const|function|async function) )/gm,'');
export function publishTrack(db,args){
  const g=getRecord(args.id,args.revision);
  if(g.stageId===FIRE&&!g.request.freeSearch)return {code:g.stage,body:mobilePage(db,g,args.potential)};
  ensure(!args.potential,'只有 H7-4 可指定潜能');
  const {id,revision,title,status,approval,prepare,...d}=rehearsal(db,args);
  // Keep the requested skill in the single-file version, not what the owner had selected.
  if(prepare?.length)d.prepare=d.units.filter(t=>t.skill).map(t=>t.name+' 带 S'+t.skill);
  ensure(d.eligible&&d.kills===d.total,'战斗复核未通过');
  const data=JSON.stringify({...d,id:'local',revision:1,title:(d.gaps?.length?'战术草稿 · ':'')+d.code+' · '+d.name}).replaceAll('<','\\u003c');
  const code=[js('hub/atlas.js').split('function cover(')[0],js('hub/pocket.js'),js('hub/effects.js'),js('hub/motion.js'),js('hub/practice.js').split('async function mount(')[0],
    "startPractice(document.getElementById('portal'),JSON.parse(document.getElementById('payload').textContent),{standalone:true})"].join('\n');
  new Script(code);ensure(!/<\/script/i.test(code),'脚本标记错误');
  const body=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="color-scheme" content="dark"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><title>${d.code} · 手机跟打</title><style>${read('hub/portal.css')}\n${read('hub/practice.css')}</style></head><body class="watching"><main class="wrap" id="portal">请用浏览器打开动态跟打文件。</main><script id="payload" type="application/json">${data}</script><script>${code}</script></body></html>`;
  return {code:g.stage,body};
}
