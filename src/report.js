import {xml} from './diagram.js';

// The CLI only emits a diagnostic summary when no feasible solution was found.
export function report(s,meta,cards,info){
  if(cards.length)throw Error('有解时应输出动态回放');
  const r=info.search;
  return '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>'+xml(s.code)+' · 搜索结果</title><style>body{margin:9vh auto;max-width:630px;padding:25px;font:16px/1.7 "Microsoft YaHei",sans-serif;color:#122f3e}h1{font-size:25px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#eff4f3;padding:16px}small{color:#506978}</style></head><body>'+
    '<main><h1>'+xml(s.code+' '+s.name)+' · 本次搜索未找到符合条件的方案</h1>'+
    '<p>初筛 '+r.screened+' 组，复核 '+r.checked+' 组。没有证明无解。可以增加搜索预算，或尝试放宽练度和名单限制。</p>'+
    (r.closest?'<p>最接近的粗筛记录有 '+r.closest.leaks+' 个漏怪，'+r.closest.down+' 人倒下。该记录不作为通关攻略。</p>':'')+
    '<details><summary>本次限制和可用干员</summary><pre>'+xml(JSON.stringify(info.request,null,2))+'</pre><p>'+xml(info.available.join('、'))+'</p></details>'+
    '<small>国服数据 '+xml(meta.commit.slice(0,8))+' · 离线近似模拟</small></main></body></html>';
}
