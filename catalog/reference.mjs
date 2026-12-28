// Optional reference data. Deliberately separate from battle manifests:
// browsing a construction skill must never change an old simulation digest.
import {existsSync,readFileSync,writeFileSync,renameSync,mkdirSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {store} from './db.mjs';
import {ensure,gitId,commitOK,parse,remoteReference,referenceKinds} from './source.mjs';

const locks=JSON.parse(readFileSync(new URL('./reference.lock.json',import.meta.url),'utf8'));
const cache=new Map();
const place=(rev,base=store)=>{ensure(commitOK(rev),'资料版本错误');return join(base,'reference',rev+'.json')};
function validate(key,bytes,pin){
  ensure(pin&&bytes.length===pin.size&&gitId(bytes)===pin.sha,'扩展表校验失败 '+key);
  return parse(bytes);
}
export function packReference(rev,files,pins=locks[rev],base=store){
  const dest=place(rev,base),value={};
  for(const key of referenceKinds)value[key]=validate(key,files[key],pins?.[key]);
  const {item_table:items,building_data:b,handbook_team_table:t}=value;
  ensure(items.items&&b.buffs&&b.chars&&t.rhodes,'缺少干员和道具字段');
  const tables={
    items:Object.fromEntries(Object.entries(items.items).map(([id,v])=>[id,v.name])),
    teams:Object.fromEntries(Object.entries(t).map(([id,v])=>[id,v.powerName])),
    base:Object.fromEntries(Object.entries(b.chars).map(([id,o])=>[id,(o.buffChar??[]).flatMap(one=>(one.buffData??[]).map(x=>{
      const z=b.buffs[x.buffId];return {id:x.buffId,name:z?.buffName,room:z?.roomType,text:z?.description,unlock:x.cond};
    }))]))
  };
  mkdirSync(join(base,'reference'),{recursive:true});
  const tmp=dest+'.'+randomUUID()+'.tmp';
  try{writeFileSync(tmp,JSON.stringify({rev,pins,tables}),{flag:'wx'});renameSync(tmp,dest)}
  finally{rmSync(tmp,{force:true})}
  cache.delete(dest);
  return tables;
}
export function supplements(rev,base=store){
  const dest=place(rev,base);
  if(cache.has(dest))return cache.get(dest);
  if(!existsSync(dest))return null;
  try{
    const a=JSON.parse(readFileSync(dest,'utf8'));
    if(a.rev!==rev||!a.tables?.teams?.rhodes||!a.tables?.items||!a.tables?.base)return null;
    if(cache.size>=3)cache.clear();
    cache.set(dest,a.tables);
    return a.tables;
  }catch{return null}
}
export async function loadReference(rev,{pins=locks[rev],archive,base=store}={}){
  if(supplements(rev,base))return 'ready';
  if(!pins||!referenceKinds.every(k=>pins[k]))return 'no_manifest';
  const files={};
  for(const key of referenceKinds){
    const pin=pins[key],path='excel/'+key+'.json';
    files[key]=archive?archive.read({...pin,path}).raw:await remoteReference(rev,key,pin);
  }
  packReference(rev,files,pins,base);
  return 'installed';
}
