import {existsSync,readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {Script} from 'node:vm';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const sha=value=>createHash('sha256').update(value).digest('hex');
// Check the existing offline release without invoking the renderer. Also
// check embedded plans against fresh numerical results and the scene pin.
export function verifyPublished(file,rev,entries,{allowLegacy=false}={}){
  const url=new URL(file,root);
  assert(existsSync(url),'缺少历史回放 '+file);
  const html=readFileSync(url,'utf8').replaceAll('\r\n','\n');
  const m=html.match(/<script[^>]*id="payload"[^>]*>([\s\S]+?)<\/script>/);
  assert(m,'无回放数据 '+file);
  const data=JSON.parse(m[1]),cards=data.original?.cards??data.cards;
  assert.equal(data.db?.meta?.commit??data.d?.rev,rev,'数据版本不同 '+file);
  assert(!/<script[^>]*\ssrc=|<link[^>]*rel="stylesheet"/i.test(html),'离线回放不能引用外部脚本');
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert(scripts.length>0);for(const block of scripts)new Script(block[1]);
  const normalized=x=>JSON.parse(JSON.stringify(x));
  if(!allowLegacy)assert.equal(cards.length,entries.length,file+' 方案数变化');
  for(const [i,card]of cards.entries()){
    const ref=allowLegacy?entries.find(a=>a.id===card.id):entries[i];
    assert(ref,'找不到对应记录 '+file+' '+card.id);
    const plan=ref.solution?.plan??ref.plan;
    assert.deepEqual(card.plan,normalized(plan),'操作轴变化 '+file);
    if(!allowLegacy){
      const r=ref.solution??ref;
      assert.deepEqual(card.request,normalized(ref.request),'练度或条件变化 '+file);
      assert.deepEqual([card.held,card.checkCount,card.gridHeld,card.gridTotal],
        [r.held,r.checks.length,r.grid.held,r.grid.total],'检查数量变化 '+file);
    }
  }
  return {file,count:cards.length,sha:sha(html)};
}
