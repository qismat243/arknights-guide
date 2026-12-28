import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {validateSnapshot} from '../scripts/normalize.mjs';
export function loadData(dir=new URL('../data/',import.meta.url)){
  const meta=JSON.parse(fs.readFileSync(new URL('source-status.json',dir)));
  if(meta.schema!==2)throw Error('数据格式已改变，请重新生成快照');
  const db={meta:{...meta,model:JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8')).solverVersion}};
  for(const key of ['operators','ranges','enemies','stages']){
    const file=key+'.json';
    const text=fs.readFileSync(new URL(file,dir),'utf8').replace(/\r\n/g,'\n');
    if(createHash('sha256').update(text).digest('hex')!==meta.sha256[file])throw Error('数据完整性校验未通过 '+file);
    db[key]=JSON.parse(text);
  }
  validateSnapshot(db);
  return db;
}
