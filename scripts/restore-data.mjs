import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {project,openDB,getMeta,version,schema,revStats} from '../catalog/db.mjs';
import {repo,ensure} from '../catalog/source.mjs';
import {syncRemote,switchTo} from '../catalog/sync.mjs';
import {loadReference} from '../catalog/reference.mjs';
import {readPins,encodePins} from '../catalog/pinned.mjs';
const lock=JSON.parse(readFileSync(join(project,'catalog.lock.json'),'utf8'));
ensure(lock.repository===repo&&lock.region==='zh_CN'&&lock.schema===schema&&lock.format===1,'发布锁与数据源不匹配');
const db=openDB({create:true}),old=getMeta(db,'active');
try{
  if(process.argv.includes('--write-pins'))writeFileSync(join(project,'catalog/files.lock'),encodePins(db,lock));
}finally{db.close()}
const pins=readPins(lock);
const primary=[lock.active,lock.examples];
const selected=process.argv.includes('--current')?[lock.active]:process.argv.includes('--quick')?primary:[...new Set([...primary,...lock.versions.map(v=>v.rev)])];
const phases={tree:'校验数据清单',archive:'下载国服源数据包',fallback:'切换至完整源数据包',install:'建立地图和干员索引'};
for(const [n,rev] of selected.entries()){
  const v=lock.versions.find(t=>t.rev===rev);
  console.log('['+(n+1)+'/'+selected.length+'] 国服数据 '+rev.slice(0,10)+'　'+v.dataVersion);
  let lastDone=-1;
  const state=await syncRemote({ref:rev,expectedDigest:v.manifest,activate:!old&&rev===lock.active,
    pinned:pins.get(rev),metadata:{dataVersion:v.dataVersion,date:v.sourceDate},progress:p=>{
      if(phases[p.phase])console.log('  '+phases[p.phase]+'…');
      if(p.phase==='file'&&p.done%8===0&&p.done!==lastDone){lastDone=p.done;console.log('  补充差异数据 '+p.done+'/'+p.total)}
    }});
  if(!state.reference)await loadReference(rev).catch(()=>console.log('  扩展资料暂不可用，可在数据库中补充。'));
  console.log('  '+(state.state==='installed'?'已导入':'本机已有'));
}
const b=openDB({write:true});
try{
  for(const rev of selected)ensure(revStats(b,rev).digest===pins.get(rev).digest,'发布快照错误');
  if(!old&&version(b)!==lock.active)switchTo(b,lock.active);
  console.log('快照校验完成。当前数据 '+version(b).slice(0,10));
}finally{b.close()}
