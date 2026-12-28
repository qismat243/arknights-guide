import {openDB,rows,version,revStats} from '../catalog/db.mjs';
import {getStage} from '../catalog/query.mjs';
import {spawnTimeline} from '../catalog/timeline.mjs';
import assert from 'node:assert/strict';
const db=openDB(),ref=version(db,process.argv[2]),stats=revStats(db,ref).stats;
const maps=new Set(),tally={};
let waves=0,events=0;
const records=rows(db,'SELECT id,mode,level FROM stages WHERE rev=? AND hash IS NOT NULL',ref);
for(const item of records){
  const data=getStage(db,{ref,stage:item.id,view:'all'});
  assert(data.map&&data.waves&&data.mechanics&&data.routes,item.id);
  if(data.summary.shape)assert.equal(data.map.symbols.length,data.summary.shape.rows,item.id);
  if(!maps.has(item.level)){
    let count=0;
    for(let wave=1;wave<=data.summary.waveCount;wave++){
      const t=spawnTimeline(db,{stage:item.id,ref,wave,limit:1});
      waves++;events+=t.total;count+=t.total;
    }
    assert.equal(count,data.summary.nominalSpawns,item.id);
  }
  tally[item.mode]=(tally[item.mode]??0)+1;
  maps.add(item.level);
}
assert.equal(records.length,stats.linkedRecords);
assert.equal(maps.size,stats.levelFiles);
console.log(JSON.stringify({ref,records:records.length,files:maps.size,waves,events,tally},null,2));
db.close();
