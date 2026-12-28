import {openDB} from '../catalog/db.mjs';
import {sweep} from '../showcase/sweep.mjs';
const db=openDB();
try{
  const [budget,seed,finalists,workers,top,trials]=process.argv.slice(2).map(Number);
  const a=await sweep(db,{budget,seed,finalists,workers,top,trials},r=>console.error(r.state,r.count??'',r.total??'',r.stats.coarsePass,r.elapsedMs));
  console.log(JSON.stringify(a,null,2));
}finally{db.close();}
