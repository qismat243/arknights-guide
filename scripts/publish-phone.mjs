// Only one selected record. Ordinary numerical commands never call this file.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {openDB,project} from '../catalog/db.mjs';
import {getRecord} from '../library/archive.mjs';
import {mobilePage} from '../guideplay/portable.mjs';
import {rehearsal} from '../guideplay/tracks.mjs';
import {pocketAvailable} from '../hub/pocket.js';
import {strict as assert} from 'node:assert';
const db=openDB(),id='example-h74-hunters';
try{
  const g=getRecord(id,1),plan=rehearsal(db,{id,revision:1});
  assert.equal(plan.kills,96);assert(plan.eligible&&plan.proof&&pocketAvailable(plan));
  const html=mobilePage(db,g);
  for(const file of ['results/H7-4.html','H7-4-手机跟打.html']){
    if(process.argv.includes('--verify'))assert.equal(readFileSync(join(project,file),'utf8').replaceAll('\r\n','\n'),html);
    else writeFileSync(join(project,file),html);
  }
  console.log('H7-4 手机页',Buffer.byteLength(html),'字节。需要更新相册图时，从页面打开速查图并下载。');
}finally{db.close()}
