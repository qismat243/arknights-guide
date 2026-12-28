// Bind a successful numerical comparison to two exact snapshots and an
// exact plan. A new data commit, operator, rule hash, or model fails closed.
import {readFileSync,existsSync} from 'node:fs';
import {revStats,project} from '../catalog/db.mjs';
import {contentId} from '../catalog/source.mjs';
import {join} from 'node:path';

const sources=['crew/stats.mjs','crew/archive.mjs','battle-sim.js','src/roster.js','src/stage.js','src/lanes.js','src/relay.js','src/refine.js','src/checks.js','solver.js',
  'patriot/data.mjs','patriot/engine.js','patriot/checks.js','styles/rules.js','styles/special.mjs',
  'starfire/check-open.mjs','starfire/field.js','starfire/roster.mjs',
  'starfire/data.mjs','starfire/solver.mjs','starfire/routes.mjs','starfire/search.mjs',
  'erebus/data.mjs','erebus/core.js','erebus/adapter.mjs','frost/data.mjs','frost/classic.mjs',
  'frost/engine.mjs','frost/potential.mjs','frost/checks.mjs','frost/frame-check.mjs',
  'catalog/compile.mjs','catalog/enemy.mjs','catalog/indexer.mjs','catalog/query.mjs','catalog/runtime.mjs','scripts/normalize.mjs',
  'scripts/check-upgrade.mjs','library/archive.mjs','library/compatibility.mjs'];
export const signature=()=>contentId(sources.map(p=>readFileSync(join(project,p),'utf8').replaceAll('\r\n','\n')));
const path=join(project,'results','update-comparison.json');
let local;
function reviewed(){
  if(local!==undefined)return local;
  local=null;
  if(!existsSync(path))return null;
  try{
    const {digest,...obj}=JSON.parse(readFileSync(path,'utf8'));
    if(obj.schema===1&&contentId(obj)===digest&&obj.code===signature())local=obj;
  }catch{}
  return local;
}
export function certifiedFor(db,g,rev,dep){
  const v=reviewed();
  if(!v||g.kind!=='simulation'||g.rev!==v.from||rev!==v.to||g.model==null||g.revision!==1)return false;
  const line=v.checked.find(c=>c.id===g.id&&c.digest===g.digest&&c.stageId===g.stageId);
  if(!line?.ok||!line.equivalent||line.manualReview||line.dependency!==dep.hash||line.model!==g.model)return false;
  return revStats(db,g.rev)?.digest===v.before&&revStats(db,rev)?.digest===v.after;
}
