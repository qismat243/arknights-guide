import {openDB} from '../catalog/db.mjs';
import {enumerateZero} from './enum.mjs';
const db=openDB();
try{
  const [workers=6,max=20000]=process.argv.slice(2).map(Number);
  const r=await enumerateZero(db,{workers,max},s=>console.error(s.run,s.counters.plans,s.counters.eligible,s.elapsedMs));
  console.log(JSON.stringify(r,null,2));
}finally{db.close();}
