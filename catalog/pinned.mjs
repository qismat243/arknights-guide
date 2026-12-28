// A small lockfile of public Git object IDs. No game binaries or account data.
import {readFileSync} from 'node:fs';
import {commitOK,contentId,ensure,supportedPath} from './source.mjs';
import {snapshotFiles} from './db.mjs';
import {syncRemote} from './sync.mjs';

export function readPins(lock,raw=readFileSync(new URL('files.lock',import.meta.url),'utf8')){
  const blocks=raw.trim().split(/^version /m).slice(1);
  ensure(lock.versions.length===blocks.length,'快照数量与数据锁不一致');
  const files=new Map(),out=new Map();
  for(const [i,section] of blocks.entries()){
    const [commit,...lines]=section.trim().split(/\r?\n/),version=lock.versions[i];
    ensure(commit===version.rev&&commitOK(commit),'版本次序与数据锁不一致');
    for(const line of lines){
      const [sha,num,path,other]=line.split(' '),size=Number(num);
      ensure(!other&&supportedPath(path)&&Number.isSafeInteger(size)&&size>=0&&size<=128*1024*1024,'数据锁含无效路径或长度');
      if(sha==='-'){ensure(files.delete(path),'索引差异无效');continue}
      ensure(commitOK(sha),'无效的 Git 对象编号');
      files.set(path,{path,sha,size});
    }
    const list=[...files.values()].sort((a,b)=>a.path<b.path?-1:a.path===b.path?0:1);
    ensure(list.length===version.files&&contentId(list)===version.manifest,'快照摘要与数据锁不一致');
    out.set(commit,{commit,files:list,digest:version.manifest});
  }
  return out;
}

export const pinnedCatalog=()=>JSON.parse(readFileSync(new URL('../catalog.lock.json',import.meta.url),'utf8'));
export async function addExamples(){
  const lock=pinnedCatalog(),rev=lock.examples,pin=readPins(lock).get(rev);
  const v=lock.versions.find(t=>t.rev===rev);
  ensure(pin&&v,'未配置示例数据版本');
  return syncRemote({ref:rev,expectedDigest:v.manifest,activate:false,pinned:pin,metadata:{dataVersion:v.dataVersion,date:v.sourceDate}});
}
export function encodePins(db,lock){
  let before=new Map(),lines=[];
  for(const v of lock.versions){
    const list=snapshotFiles(db,v.rev);
    ensure(contentId(list)===v.manifest,'本地文件清单与数据锁不一致');
    const current=new Map(list.map(o=>[o.path,o]));
    lines.push('version '+v.rev,...list.filter(o=>before.get(o.path)?.sha!==o.sha).map(t=>t.sha+' '+t.size+' '+t.path),
      ...[...before.keys()].filter(k=>!current.has(k)).map(p=>'- 0 '+p));
    before=current;
  }
  const raw=lines.join('\n')+'\n';readPins(lock,raw);return raw;
}
