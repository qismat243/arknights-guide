// Optional read-only check. Only resource manifests and the matching public scene
// bundle checksums are inspected. No execution, login, player or network data.
import {readFile,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {rows,version,revStats} from './db.mjs';
import {supportedStages as adaptedStages} from './query.mjs';
const configured=()=>process.env.ARK_CLIENT??'';
async function manifest(dir){
  try{
    const path=join(dir,'hot_update_list.json');
    if((await stat(path)).size>64*1024*1024)throw Error('客户端资源清单异常');
    const m=JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
    return {id:m.versionId,files:new Map(m.abInfos.map(x=>[x.name,x.md5]))};
  }catch(e){
    if(e.code==='ENOENT'||e.code==='ENOTDIR')return null;
    throw Error('无法读取本机资源清单，独立的国服数据仍然可用');
  }
}
export async function inspectClient(db,{ref,verifyScenes=false}={},base=configured()){
  const rev=version(db,ref),upstream=revStats(db,rev).data_version;
  const missing={rev,upstream,available:false,note:'未找到 B 服资源清单。本机安装路径可通过 ARK_CLIENT 指定。'};
  if(!base)return missing;
  const root=join(resolve(base),'games','Arknights','Arknights_Data');
  const dirs=['StreamingAssets/AB/Windows','PersistentData/Bundles'].map(p=>join(root,p));
  const [initial,hot]=await Promise.all(dirs.map(manifest));
  const local=hot?.id??initial?.id;
  if(!local)return missing;
  const note='仅比较资源标记和清单。渠道、打包时间与资源号可能不同，无法证明战斗数值相同或能过关。';
  const result={rev,upstream,available:true,install:initial?.id??null,hotUpdate:hot?.id??null,
    dateMatches:upstream?upstream.slice(0,8)===local.slice(0,8):null,exact:upstream?upstream===local:null,note};
  if(!verifyScenes)return result;
  const stages=rows(db,'SELECT id,level,code FROM stages WHERE rev=? AND hash IS NOT NULL',rev).filter(s=>Object.hasOwn(adaptedStages,s.id));
  const items=[];
  for(const s of stages){
    const key=s.level;
    if(!/^(?:obt|activities)\/[\w/-]+$/.test(key))continue;
    const file='scenes/'+key+'/'+key.split('/').at(-1)+'.ab';
    const active=hot?.files.get(file)??initial?.files.get(file);
    let state=active?'absent':'not_listed';
    for(const i of [1,0]){
      try{
        const path=join(dirs[i],file),info=await stat(path);
        if(!info.isFile()||info.size>128*1024*1024)continue;
        const md5=createHash('md5').update(await readFile(path)).digest('hex');
        if(md5===active)state='matches';
        else if(md5===initial?.files.get(file))state='base_only';
        else state=active?'differs':'not_listed';
        break;
      }catch(e){if(e.code!=='ENOENT'){state='unreadable';break;}}
    }
    items.push({id:s.id,code:s.code,state});
  }
  result.scenes={total:items.length,matches:items.filter(x=>x.state==='matches').length,items};
  return result;
}
