#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {call,tools,description,failure} from './tools.mjs';
import {openDB,project} from '../catalog/db.mjs';
import {switchTo,rebuildIndexes,syncRemote} from '../catalog/sync.mjs';
import {exportRuntime} from '../catalog/runtime.mjs';
import {backup,restore} from '../library/backup.mjs';
import {runAs,activeId} from '../crew/home.mjs';

function usage(){
  return {name:'明日方舟 · 攻略库',syntax:'node ai/cli.mjs <tool> [JSON | --file 文件 | --stdin]',
    help:'node ai/cli.mjs help <tool>',tools:tools.map(t=>({name:t.name,description:t.description})),
    local:['config','switch <ref>','fetch <40-hex-sha>','export_snapshot [ref]','reindex','backup','restore path.json [--dry-run]'],
    examples:['node ai/cli.mjs shortlist','node ai/cli.mjs hunt --file requests/H7-4-hunt.json','node ai/cli.mjs gallery H7-4','node ai/cli.mjs hunt "H6-2，全狙击，忍宗，三步"','node ai/cli.mjs hunt "H8-4，最多5人，平民无伤，观赏优先"','node ai/cli.mjs solve "H8-4，最多5人，至少2次再部署，必须换位"','node ai/cli.mjs stages "DS-1"','node ai/cli.mjs stage_detail act56side_01','node ai/cli.mjs solve "1-7，单人"','node ai/cli.mjs solve "7-18，最多2人，允许地雷"','node ai/cli.mjs solve "SK-1，自忍，观赏优先"']};
}
function getArgs(name,words){
  if(!words.length)return {};
  let raw;
  if(words[0]==='--file'&&words.length===2)raw=readFileSync(words[1],'utf8');
  else if(words[0]==='--stdin'&&words.length===1)raw=readFileSync(0,'utf8');
  else if(words[0]==='--dry-run'&&name==='sync'&&words.length===1)return {dryRun:true};
  else if(words[0]==='--archive'&&name==='sync'&&words.length===1)return {forceArchive:true};
  else raw=words.join(' ');
  raw=raw.replace(/^\uFEFF/,'').trim();
  if(raw.startsWith('{')){
    const json=JSON.parse(raw);
    if(name==='solve'&&Object.keys(json).some(k=>!Object.hasOwn(description(name).inputSchema.properties,k)))return {request:json};
    return json;
  }
  if(name==='solve'||name==='hunt')return {text:raw};
  if(name==='plan_solve'||name==='plan_check'){
    const [stage,...parts]=raw.split(/[，,；;]/);return {stage:stage.trim(),idea:parts.join('，')};
  }
  if(name==='player_operators')return {query:raw};
  if(name==='shortlist')return {stage:raw};
  if(['guide_directory','challenge_targets','gallery'].includes(name))return {query:raw};
  if(name==='hunt_read'||name==='hunt_save')return {run:raw};
  if(name==='stage_detail'||name==='plan_options')return {stage:raw};
  if(name==='entity_detail'||name==='guide_read'||name==='export_replay'||name==='revalidate')return {id:raw};
  if(['guide_list','stages','entities'].includes(name))return {query:raw};
  if(name==='diff')return {kind:raw};
  throw Error('请输入 JSON 对象，或运行 node ai/cli.mjs help '+name);
}
async function main(){
  const [name,...words]=process.argv.slice(2);
  if(!name||['help','--help','-h'].includes(name))return words.length?description(words[0]):usage();
  if(name==='config'){
    const args=[join(project,'ai','mcp.mjs')];
    return {mcpServers:{arknights:{command:process.execPath,args}},
      codexToml:'[mcp_servers.arknights]\ncommand = '+JSON.stringify(process.execPath)+'\nargs = '+JSON.stringify(args)+'\ntool_timeout_sec = 480\n'};
  }
  if(name==='switch'||name==='export_snapshot'){
    if(name==='switch'&&words.length!==1||words.length>1)throw Error('切换版本时请填写本地提交号');
    const db=openDB({write:name==='switch'});
    try{return name==='switch'?switchTo(db,words[0]):exportRuntime(db,words[0]);}finally{db.close();}
  }
  if(name==='reindex'){
    const db=openDB({write:true});
    try{return rebuildIndexes(db);}finally{db.close();}
  }
  if(name==='fetch'){
    if(words.length!==1||!/^[0-9a-f]{40}$/.test(words[0]))throw Error('需要完整国服提交号');
    return syncRemote({ref:words[0],activate:false});
  }
  if(name==='backup')return backup();
  if(name==='restore'){
    if(words.length>2||words[1]&&words[1]!=='--dry-run')throw Error('使用 restore 文件名 [--dry-run]');
    const db=openDB();
    try{return restore(db,words[0],{preview:words[1]==='--dry-run'});}finally{db.close();}
  }
  const a=getArgs(name,words);
  if(name==='plan_solve')return call(name,{save:true,...a});
  if(name==='solve')return call(name,{save:true,exportReplay:false,...a});
  return call(name,a);
}
try{console.log(JSON.stringify(await runAs(activeId(),main),null,2));}
catch(e){console.log(JSON.stringify(failure(e),null,2));process.exitCode=1;}
