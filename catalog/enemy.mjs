import {ensure} from './source.mjs';
// Follow the level's explicit useDb switch. An undefined patch inherits,
// an explicit zero or false overrides, and a level-only enemy has no base.
function unwrap(o){
  if(o==null)return undefined;
  if(Array.isArray(o))return o;
  if(typeof o!=='object')return o;
  if('m_defined' in o)return o.m_defined?o.m_value:undefined;
  return Object.fromEntries(Object.entries(o).flatMap(([k,v])=>{
    const value=unwrap(v);
    return value===undefined?[]:[[k,value]];
  }));
}
export function resolveEnemy(ref,table){
  let base={},patch={};
  if(ref.useDb){
    const entry=table instanceof Map?table.get(ref.id):table.find(x=>x.Key===ref.id);
    ensure(entry,'缺少公用敌人 '+ref.id);
    const levels=entry.Value;
    ensure(levels.some(e=>e.level===ref.level),'缺少敌人等级 '+ref.id);
    base=unwrap(levels.find(e=>e.level===0)?.enemyData)??{};
    patch=unwrap(levels.find(e=>e.level===ref.level)?.enemyData)??{};
  }
  const local=unwrap(ref.overwrittenData)??{};
  return {id:ref.id,level:ref.level,usesDatabase:!!ref.useDb,hasOverrides:!!ref.overwrittenData,overrides:local,
    data:{...base,...patch,...local,attributes:{...base.attributes,...patch.attributes,...local.attributes}}};
}
