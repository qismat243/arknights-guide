import {deflateRawSync} from 'node:zlib';
import {readFileSync,mkdirSync,writeFileSync,existsSync,renameSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join,dirname} from 'node:path';
import {parse,sha256,gitId,ensure,commitOK,manifest,archiveReader,remoteTree,remoteHead,remoteZip,remoteFile,contentId,remoteMetadata} from './source.mjs';
import {openDB,store,row,run,rows,transaction,getMeta,setMeta,revStats,snapshotFiles,version,fileBytes,indexRevision} from './db.mjs';
import {loadReference} from './reference.mjs';
import {indexRelease} from './indexer.mjs';

export function measure(db,m){
  const current=getMeta(db,'active');
  const old=current?snapshotFiles(db,current):[];
  const prev=new Map(old.map(x=>[x.path,x.sha])), seen=new Set();
  const needed=[], added=[],changed=[],removed=[];
  const known=db.prepare('SELECT 1 FROM blobs WHERE hash=?');
  for(const item of m.files){
    if(!prev.has(item.path))added.push(item.path);
    else if(prev.get(item.path)!==item.sha)changed.push(item.path);
    prev.delete(item.path);
    if(!seen.has(item.sha)&&!known.get(item.sha)){needed.push(item);seen.add(item.sha);}
  }
  removed.push(...prev.keys());
  return {current,target:m.commit,added,changed,removed,needed,bytes:needed.reduce((n,x)=>n+x.size,0),unchanged:m.files.length-added.length-changed.length};
}
const summaryOf=d=>({from:d.current,to:d.target,added:d.added.length,changed:d.changed.length,removed:d.removed.length,unchanged:d.unchanged,newObjects:d.needed.length,rawBytes:d.bytes});
function recordChanges(db,prev,rev){
  if(!prev)return;
  for(const [table,type,field,key] of [['files',"'file'",'hash','path'],['stages',"'stage'",'fp','id'],['entities','a.kind','fp','id']]){
    const on='a.'+key+'=b.'+key+(table==='entities'?' AND a.kind=b.kind':'');
    const q='INSERT INTO changes SELECT ?,?,'+type+',a.'+key+',';
    const join=' FROM '+table+' a LEFT JOIN '+table+' b ON '+on+' AND b.rev=? WHERE a.rev=? AND ';
    run(db,q+"CASE WHEN b.rev IS NULL THEN 'added' ELSE 'modified' END"+join+'(b.rev IS NULL OR a.'+field+'<>b.'+field+')',rev,prev,prev,rev);
    run(db,q+"'removed'"+join+'b.rev IS NULL',rev,prev,rev,prev);
  }
}
export function install(db,m,read,meta={},expected=getMeta(db,'active'),activate=true){
  const prev=getMeta(db,'active');
  ensure(commitOK(m.commit)&&contentId(m.files)===m.digest,'文件清单摘要错误');
  const saved=row(db,'SELECT digest FROM versions WHERE rev=?',m.commit);
  if(saved){
    ensure(saved.digest===m.digest,'同一提交下清单不一致');
    return {state:prev===m.commit?'unchanged':'already_imported',active:prev,version:revStats(db,m.commit)};
  }
  return transaction(db,()=>{
    ensure(getMeta(db,'active')===expected&&expected===prev,'同步期间本地版本已更改，请重新比较');
    const start=performance.now(),insertBlob=db.prepare('INSERT INTO blobs(hash,size,packed,sha256) VALUES(?,?,?,?)');
    const known=db.prepare('SELECT size FROM blobs WHERE hash=?'),insertFile=db.prepare('INSERT INTO files VALUES(?,?,?)');
    run(db,'INSERT INTO versions VALUES(?,?,?,?,?,?,?)',m.commit,new Date().toISOString(),meta.date??null,meta.dataVersion??null,'',m.digest,'{}');
    let newBlobs=0,newBytes=0,packedBytes=0;
    for(const f of m.files){
      const old=known.get(f.sha);
      if(old)ensure(old.size===f.size,'对象大小与清单不一致');
      else{
        const {raw,packed}=read(f);
        ensure(raw?.length===f.size&&gitId(raw)===f.sha,'数据对象内容与清单不一致 '+f.path);
        const compressed=packed??deflateRawSync(raw,{level:5});
        insertBlob.run(f.sha,f.size,compressed,sha256(raw));
        newBlobs++;newBytes+=raw.length;packedBytes+=compressed.length;
      }
      insertFile.run(m.commit,f.path,f.sha);
    }
    ensure(!prev||getMeta(db,'indexRevision')===indexRevision,'索引格式已更新，请运行 npm run reindex');
    const stats=indexRelease(db,m.commit,m);
    const versionText=readVersion(db,m.commit);
    run(db,'UPDATE versions SET stats=?,version_text=? WHERE rev=?',JSON.stringify(stats),versionText,m.commit);
    if(activate)recordChanges(db,prev,m.commit);
    const active=activate||!prev?m.commit:prev;
    setMeta(db,'active',active);
    setMeta(db,'indexRevision',indexRevision);
    return {state:'installed',previous:prev,active,files:m.files.length,newBlobs,newBytes,packedBytes,reused:m.files.length-newBlobs,
      indexMs:Math.round(performance.now()-start),version:revStats(db,m.commit)};
  });
}
// Only derived tables are rebuilt. Raw objects, version IDs and user guides are retained.
export function rebuildIndexes(db){
  return transaction(db,()=>{
    const history=rows(db,'SELECT rev,digest FROM versions ORDER BY built,rowid');
    ensure(history.length,'尚未导入任何数据版本');
    const previous=new Map(rows(db,'SELECT DISTINCT rev,previous FROM changes').map(t=>[t.rev,t.previous]));
    const active=version(db);
    db.exec('DELETE FROM stages;DELETE FROM maps;DELETE FROM entities;DELETE FROM changes;');
    const result=[];
    for(const {rev,digest} of history){
      const files=snapshotFiles(db,rev);
      ensure(contentId(files)===digest,'清单摘要不匹配，保留原索引');
      const stats=indexRelease(db,rev,{commit:rev,files,digest});
      run(db,'UPDATE versions SET stats=? WHERE rev=?',JSON.stringify(stats),rev);
      result.push({rev,stats});
    }
    for(const [rev,prior] of previous)recordChanges(db,prior,rev);
    setMeta(db,'indexRevision',indexRevision);
    return {active,indexRevision,versions:result};
  });
}
function readVersion(db,rev){
  const v=fileBytes(db,rev,'excel/data_version.txt').toString().trim();
  ensure(v&&v.length<4096,'国服数据版本文件异常');return v;
}
export function bootstrap(db,treeFile,zipFile,meta={}){
  const man=manifest(parse(readFileSync(treeFile))),zip=archiveReader(zipFile,man.commit);
  return install(db,man,r=>zip.read(r),meta);
}
export function switchTo(db,ref){
  const target=version(db,ref),old=getMeta(db,'active');
  transaction(db,()=>{
    ensure(row(db,'SELECT COUNT(*) AS n FROM files WHERE rev=?',target).n>0,'目标快照为空');
    // A prefetched snapshot has no delta until its first activation.
    // Never rewrite the lineage of a rollback target.
    if(old&&old!==target&&!row(db,'SELECT 1 FROM changes WHERE rev=? LIMIT 1',target)){
      const getOrder=id=>row(db,'SELECT rowid AS n FROM versions WHERE rev=?',id)?.n;
      if(getOrder(old)<getOrder(target))recordChanges(db,old,target);
    }
    setMeta(db,'active',target);
  });
  return {active:target,previous:old,historyPreserved:true};
}
// Fetch a small group of independent objects at a time. Finish each group
// before switching transports and never retry a content-integrity failure.
export async function fetchObjects(files,download,width=4){
  ensure(Number.isSafeInteger(width)&&width>=1&&width<=8,'并发度不合适');
  for(let i=0;i<files.length;i+=width){
    const group=await Promise.allSettled(files.slice(i,i+width).map(f=>Promise.resolve().then(()=>download(f))));
    const failed=group.filter(r=>r.status==='rejected').map(r=>r.reason);
    if(failed.length)throw failed.find(nonRecoverable)??failed[0];
  }
}
function nonRecoverable(e){
  return e?.code==='UPSTREAM_LIMIT'||e?.noRetry||/校验|超出|上限|过大|超过限制/.test(e?.message)||['EACCES','ENOSPC','EPERM','ENOENT','EROFS'].includes(e?.code);
}
export async function syncRemote({check=false,dryRun=false,ref=null,dbPath,forceArchive=false,activate=true,expectedDigest=null,pinned=null,metadata=null,progress=()=>{}}={}){
  const db=openDB({create:true,path:dbPath});
  try{
    const current=getMeta(db,'active');
    const etag=getMeta(db,'etag'),lastKnown=getMeta(db,'remote');
    let head={commit:ref};
    if(ref)ensure(commitOK(ref),'指定版本请用完整国服提交号');
    else{
      head=await remoteHead(lastKnown?etag:null,{systemProxy:!dbPath});
      if(head.notModified){ensure(lastKnown,'没有可用的缓存版本');head.commit=lastKnown;}
      transaction(db,()=>{
        setMeta(db,'remote',head.commit);setMeta(db,'lastChecked',new Date().toISOString());
        setMeta(db,'etag',head.etag??'');
      });
    }
    const record=row(db,'SELECT digest FROM versions WHERE rev=?',head.commit),already=!!record;
    if(already&&expectedDigest)ensure(record.digest===expectedDigest,'本地清单与发布锁不匹配');
    if(check||current===head.commit||already){
      const state=current===head.commit?'unchanged':already?'already_imported':'available';
      return {state,active:current,target:head.commit,ref:ref?'pinned':'master',already,transferFiles:0,
        hint:state==='already_imported'?'本地已有该快照，显式切换可保留回退选择':undefined};
    }
    progress({phase:'tree',commit:head.commit});
    if(pinned)ensure(ref&&pinned.commit===ref&&expectedDigest&&contentId(pinned.files)===expectedDigest,'离线清单摘要校验失败');
    const m=pinned??await remoteTree(head.commit),diff=measure(db,m),summary=summaryOf(diff);
    if(expectedDigest)ensure(m.digest===expectedDigest,'上游清单与发布锁不匹配，取消导入');
    const bulk=forceArchive||!current||diff.needed.length>100||diff.bytes>130e6;
    if(dryRun)return {state:'preview',...summary,transfer:bulk?'zip':'delta',example:[...diff.added,...diff.changed].slice(0,20)};
    const meta=metadata??await remoteMetadata(m.commit).catch(()=>({}));
    let read,archive,network=0,transfer=bulk?'zip':'delta',fallback;
    if(bulk){
      progress({phase:'archive'});
      archive=await remoteZip(m.commit);
      read=r=>archive.read(r);
    }else{
      const cache=join(dbPath?dirname(dbPath):store,'.incoming');
      mkdirSync(cache,{recursive:true});
      try{
        await fetchObjects(diff.needed,async f=>{
          const path=join(cache,f.sha);
          if(existsSync(path)&&gitId(readFileSync(path))===f.sha)return;
          progress({phase:'file',path:f.path,done:network,total:diff.needed.length});
          const {raw}=await remoteFile(m.commit,f);
          const tmp=join(cache,'.'+randomUUID()+'.tmp');
          network++;writeFileSync(tmp,raw,{flag:'wx'});renameSync(tmp,path);
        });
        read=f=>({raw:readFileSync(join(cache,f.sha))});
      }catch(e){
        if(nonRecoverable(e))throw e;
        progress({phase:'fallback',reason:e.code??e.message});
        transfer='delta+zip';fallback='单文件超时或连接失败，改用同提交归档';
        archive=await remoteZip(m.commit);
        read=r=>archive.read(r);
      }
    }
    progress({phase:'install'});
    const installed=install(db,m,read,meta,current,activate);
    const reference=await loadReference(m.commit,{pins:m.references,archive,base:dbPath?dirname(dbPath):store}).catch(()=>'unavailable');
    return {...installed,diff:summary,transfer,fallback,reference,downloadedObjects:network,archiveRequests:transfer==='delta'?0:1};
  }finally{db.close();}
}
export function delta(db,{from,to,kind='stage',limit=20,offset=0}={}){
  const b=version(db,to);
  const a=from?version(db,from):row(db,'SELECT previous FROM changes WHERE rev=? LIMIT 1',b)?.previous;
  ensure(a,'当前版本没有上一个导入版本，请显式指定 from');
  ensure(Number.isInteger(limit)&&limit>0&&limit<=100&&Number.isInteger(offset)&&offset>=0,'分页参数无效');
  const raw=kind==='file',entity=!raw&&kind!=='stage';
  const table=raw?'files':entity?'entities':'stages', key=raw?'path':'id', field=raw?'hash':'fp';
  const col=raw?"'' AS code,'' AS name":entity?"'' AS code,t.name":"t.code,t.name";
  const left="SELECT t."+key+" AS id,"+col+",CASE WHEN u.rev IS NULL THEN 'added' ELSE 'modified' END AS change FROM "+table+" t LEFT JOIN "+table+" u ON u.rev=? AND u."+key+"=t."+key+(entity?" AND t.kind=u.kind":"")+" WHERE t.rev=? "+(entity?"AND t.kind=? ":"")+"AND (u.rev IS NULL OR u."+field+"<>t."+field+")";
  const right="SELECT t."+key+" AS id,"+col+",'removed' AS change FROM "+table+" t LEFT JOIN "+table+" u ON u.rev=? AND u."+key+"=t."+key+(entity?" AND t.kind=u.kind":"")+" WHERE t.rev=? "+(entity?"AND t.kind=? ":"")+"AND u.rev IS NULL";
  const union=left+' UNION ALL '+right,params=entity?[a,b,kind,b,a,kind]:[a,b,b,a];
  const counts=rows(db,'SELECT change,count(*) AS n FROM ('+union+') GROUP BY change',...params);
  return {from:a,to:b,kind,counts:Object.fromEntries(counts.map(x=>[x.change,x.n])),total:counts.reduce((n,x)=>n+x.n,0),
    items:rows(db,'SELECT * FROM ('+union+') ORDER BY change,id LIMIT ? OFFSET ?',...params,limit,offset)};
}
