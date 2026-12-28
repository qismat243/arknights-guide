import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,existsSync,readFileSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inflateRawSync} from 'node:zlib';
import {parse,gitId,ensure} from './source.mjs';

export const project=fileURLToPath(new URL('../',import.meta.url));
export const model=JSON.parse(readFileSync(join(project,'package.json'),'utf8')).solverVersion;
export const store=resolve(process.env.ARK_STORE||join(project,'store'));
export const schema=1,indexRevision='2';
export const modeNames={main:'主线',activity:'活动',hard:'绝境作战',daily:'物资筹备',promote:'芯片搜索',
 campaign:'剿灭作战',rogue:'集成战略',sandbox:'生息演算',memory:'悖论模拟',legion:'保全派驻',crisis:'危机合约',
 training:'教学训练',multi:'联机活动',autochess:'自走棋活动',other:'其他'};
export const jobNames={WARRIOR:'近卫',TANK:'重装',SNIPER:'狙击',CASTER:'术师',PIONEER:'先锋',SPECIAL:'特种',SUPPORT:'辅助',MEDIC:'医疗'};
export const row=(db,q,...a)=>db.prepare(q).get(...a);
export const rows=(db,q,...a)=>db.prepare(q).all(...a);
export const run=(db,q,...a)=>db.prepare(q).run(...a);
export function transaction(db,fn){
  db.exec('BEGIN IMMEDIATE');
  try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}
}
export function getMeta(db,key){return row(db,'SELECT value FROM kv WHERE key=?',key)?.value??null;}
export function setMeta(db,key,value){run(db,'INSERT OR REPLACE INTO kv(key,value) VALUES(?,?)',key,String(value));}
export function version(db,ref){
  if(!ref){
    const id=getMeta(db,'active');
    ensure(id,'数据尚未初始化，请先运行 npm run sync');return id;
  }
  ensure(/^[a-f0-9]{7,40}$/.test(ref),'使用 7 至 40 位提交号');
  const candidates=rows(db,'SELECT rev FROM versions WHERE rev LIKE ?',ref+'%');
  ensure(candidates.length===1,'无法唯一匹配版本 '+ref);
  return candidates[0].rev;
}
export function openDB({path=join(store,'catalog.sqlite'),create=false,write=false}={}){
  if(create)mkdirSync(dirname(path),{recursive:true});
  if(!existsSync(path)&&!create)throw Error('尚无数据仓库，请先执行 npm run sync 或恢复随项目提供的 store/catalog.sqlite');
  const db=new DatabaseSync(path,{readOnly:!(write||create)});
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY;');
  const current=row(db,'PRAGMA user_version').user_version;
  if(create&&current===0){
    db.exec('PRAGMA page_size=8192; PRAGMA journal_mode=DELETE;');
    transaction(db,()=>db.exec(`
      CREATE TABLE kv(key TEXT PRIMARY KEY,value TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE versions(rev TEXT PRIMARY KEY, built TEXT NOT NULL, source_date TEXT, data_version TEXT, version_text TEXT, digest TEXT NOT NULL, stats TEXT NOT NULL);
      CREATE TABLE blobs(hash TEXT PRIMARY KEY, size INTEGER NOT NULL, packed BLOB NOT NULL, sha256 TEXT NOT NULL);
      CREATE TABLE files(rev TEXT NOT NULL REFERENCES versions(rev), path TEXT NOT NULL, hash TEXT NOT NULL REFERENCES blobs(hash), PRIMARY KEY(rev,path)) WITHOUT ROWID;
      CREATE TABLE maps(hash TEXT PRIMARY KEY REFERENCES blobs(hash), summary TEXT NOT NULL);
      CREATE TABLE stages(rev TEXT NOT NULL REFERENCES versions(rev), id TEXT NOT NULL, mode TEXT NOT NULL, topic TEXT NOT NULL,
          group_id TEXT NOT NULL, zone TEXT NOT NULL, code TEXT NOT NULL, name TEXT NOT NULL, difficulty TEXT NOT NULL, environment TEXT NOT NULL,
          level TEXT, hash TEXT, kind TEXT NOT NULL, source TEXT NOT NULL, details TEXT NOT NULL, fp TEXT NOT NULL,
          PRIMARY KEY(rev,id)) WITHOUT ROWID;
      CREATE INDEX st_code ON stages(rev,code COLLATE NOCASE);
      CREATE INDEX st_mode ON stages(rev,mode,group_id);
      CREATE INDEX st_level ON stages(rev,level);
      CREATE TABLE entities(rev TEXT NOT NULL REFERENCES versions(rev), kind TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,
        category TEXT NOT NULL, owner TEXT NOT NULL, rarity INTEGER, tags TEXT NOT NULL, brief TEXT NOT NULL, fp TEXT NOT NULL, PRIMARY KEY(rev,kind,id)) WITHOUT ROWID;
      CREATE INDEX et_name ON entities(rev,kind,name);
      CREATE INDEX et_owner ON entities(rev,kind,owner);
      CREATE TABLE changes(rev TEXT NOT NULL, previous TEXT, kind TEXT NOT NULL, key TEXT NOT NULL, change TEXT NOT NULL, PRIMARY KEY(rev,kind,key)) WITHOUT ROWID;
      PRAGMA user_version=1;
    `));
  }else ensure(current===schema,'数据库结构版本不兼容，已停止');
  return db;
}
export function fileBytes(db,rev,path){
  const f=row(db,'SELECT f.hash,b.packed,b.size FROM files f JOIN blobs b ON b.hash=f.hash WHERE f.rev=? AND f.path=?',rev,path);
  ensure(f,'快照缺少 '+path);
  const data=inflateRawSync(f.packed,{maxOutputLength:f.size+1});
  ensure(data.length===f.size&&gitId(data)===f.hash,'文件完整性检查失败 '+path);
  return data;
}
export function reader(db,rev){
  const cache=new Map();
  function get(path){
    if(!cache.has(path))cache.set(path,parse(fileBytes(db,rev,path)));
    return cache.get(path);
  }
  return {rev,get,table:k=>get('excel/'+k+'.json'),level:key=>get('levels/'+key+'.json'),cache};
}
export function revStats(db,rev){
  const v=row(db,'SELECT * FROM versions WHERE rev=?',rev);
  return {...v,stats:JSON.parse(v.stats)};
}
export function status(db,ref){
  const rev=version(db,ref),v=revStats(db,rev);
  const other=rows(db,'SELECT rev,source_date,built,data_version FROM versions ORDER BY built DESC');
  const storage=row(db,'SELECT count(*) AS objects,sum(size) AS sourceBytes,sum(length(packed)) AS packedBytes FROM blobs');
  const modes=rows(db,'SELECT mode,COUNT(*) AS records,SUM(hash IS NOT NULL) AS linked,COUNT(DISTINCT level) FILTER (WHERE hash IS NOT NULL) AS maps FROM stages WHERE rev=? GROUP BY mode ORDER BY records DESC',rev);
  return {...v,source:'https://github.com/Kengxxiao/ArknightsGameData/tree/'+rev+'/zh_CN/gamedata',active:getMeta(db,'active'),versions:other,storage,
    lastChecked:getMeta(db,'lastChecked'),remote:getMeta(db,'remote'),indexRevision:getMeta(db,'indexRevision'),
    modes:modes.map(x=>({...x,label:modeNames[x.mode]??x.mode})),model};
}
export const modeOf=key=>{
  if(key.startsWith('activities/')){
    const group=key.split('/')[1];
    return /autochess/.test(group)?'autochess':/multi/.test(group)?'multi':group==='act12d6'?'rogue':
      /sandbox/.test(group)?'sandbox':group.includes('rune')?'crisis':'activity';
  }
  const k=key.split('/')[1];
  return ({main:'main',roguelike:'rogue',hard:'hard',weekly:'daily',promote:'promote',campaign:'campaign',sandbox:'sandbox',memory:'memory',legion:'legion',rune:'crisis',crisis:'crisis',recalrune:'crisis',training:'training',guide:'training'})[k]??'other';
};
export const asMode=k=>Object.keys(modeNames).find(x=>x===k||modeNames[x]===k)??({肉鸽:'rogue',生息:'sandbox',保全:'legion',剿灭:'campaign',合约:'crisis',支线:'activity',活动关:'activity',主线关:'main',日常:'daily'})[k];
export function objBrief(x){
  if(!x)return null;
  const {details,fp,hash,source,rev,...rest}=x;
  return {...rest,modeName:modeNames[x.mode],hasMap:!!hash};
}
export function snapshotFiles(db,rev){return rows(db,'SELECT f.path,f.hash AS sha,b.size FROM files f JOIN blobs b ON b.hash=f.hash WHERE f.rev=? ORDER BY f.path',rev);}
