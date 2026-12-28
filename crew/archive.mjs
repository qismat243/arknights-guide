// Per-player SQLite is deliberately independent of the read-only catalog.
// Old unscoped records retain their original append-only JSON format.
import {DatabaseSync} from 'node:sqlite';
import {join,basename} from 'node:path';
import {existsSync,mkdirSync} from 'node:fs';
import {localPath,scopeId} from './home.mjs';
import {ensure} from '../catalog/source.mjs';

function use(fn,write=false){
  const id=scopeId(),dir=localPath(id),path=join(dir,'guides.sqlite');
  if(!write&&!existsSync(path))return [];
  if(write)mkdirSync(dir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(path,{readOnly:!write});
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=8000;');
    if(write)db.exec(`CREATE TABLE IF NOT EXISTS entries(
      collection TEXT NOT NULL, record_key TEXT NOT NULL, guide_id TEXT NOT NULL, revision INTEGER NOT NULL,
      recorded TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(collection,record_key)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS guide_index ON entries(guide_id,revision);
    PRAGMA user_version=1;`);
    return fn(db);
  }finally{db.close()}
}
export function accountRecords(sub){
  ensure(['guides','trials','shelf'].includes(sub),'不支持的数据类型');
  return use(db=>db.prepare('SELECT body FROM entries WHERE collection=? ORDER BY record_key').all(sub).map(x=>JSON.parse(x.body)));
}
export function appendAccount(folder,name,record){
  const sub=basename(folder);
  ensure(['guides','trials','shelf'].includes(sub),'不能写入该项');
  return use(db=>{
    const sql='INSERT INTO entries(collection,record_key,guide_id,revision,recorded,body) VALUES(?,?,?,?,?,?)';
    // A shelf's saved property is a boolean. Its timestamp lives in at.
    const time=({guides:record.saved,shelf:record.at,trials:record.recorded})[sub];
    ensure(typeof time==='string'&&Number.isFinite(Date.parse(time)),'记录时间缺失');
    try{db.prepare(sql).run(sub,name,record.id,record.revision,time,JSON.stringify(record));}
    catch(e){if(String(e.message).includes('UNIQUE'))throw Error('同一版记录已保存，请刷新列表');throw e}
    return name;
  },true);
}
