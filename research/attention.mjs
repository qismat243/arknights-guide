import {readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const src=new URL('attention.json',import.meta.url);
const {asOf,unit,source,records,examples}=JSON.parse(readFileSync(src,'utf8'));
const rows=records.filter(a=>!a.flag),first=rows.filter(a=>a.rank===1);
const pairs=first.flatMap(a=>{
  const b=rows.find(r=>r.rank===2&&r.stage===a.stage&&r.level===a.level&&r.people===a.people);
  return b?[{...a,other:b.playWan,ratio:a.playWan/b.playWan}]:[];
});
const median=xs=>{const a=[...xs].sort((a,b)=>a-b);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;};
const x={total:records.length,excluded:records.length-rows.length,first:first.length,overMillion:first.filter(a=>a.playWan>=100).length,
  pairs:pairs.length,larger:pairs.filter(a=>a.ratio>1).length,median:+median(pairs.map(a=>a.ratio)).toFixed(2)};
const line=(...cols)=>'| '+cols.join(' | ')+' |';
const list=examples.map(a=>line(a.stage,'['+a.topic+'](https://www.bilibili.com/video/'+a.id+'/)',a.playWan>=1?a.playWan+' 万':Math.round(a.playWan*10000),a.date));
const doc=[
  '# 观赏型攻略的选题依据',
  '',
  '## 同一张图，先看观众能理解的挑战',
  '',
  '先看同一难度下的公开挑战。比如[四狙 H7-4](https://www.bilibili.com/video/BV1744y1k77x/)，四名狙击如何抵挡爱国者方阵是选题，控血和门前解围是看点。[绝境自忍通天塔](https://www.bilibili.com/video/BV1GC411E7nZ/)在多张绝境图沿用一套固定阵容和自忍限制，观众不必每一关重新理解规则。',
  '',
  'H8-4 已有双人、低练、单核等公开作品。五人混编的换位和控伤只是机制素材。在本项目的[对照试验](../docs/观赏性.md)里，原来的五人候选没有通过首轮选题。新一批先固定 H6-2 开服三速射手同排忍宗，再比较操作时机。',
  '',
  '## 同图同分同人数的配对',
  '',
  '截至 '+asOf+' 整理了 [B 站高难纪录汇编]('+source+') 中的 '+x.total+' 项。剔除标注外服、未结算的 '+x.excluded+' 项后，收录顺位为一的 '+x.first+' 项中有 '+x.overMillion+' 项展示量超过或等于百万。存在同图、同分、同人数第二条纪录的 '+x.pairs+' 对中，第一条播放更高的有 '+x.larger+' 对。逐对计算比值后取中位数，得到 '+x.median+' 倍。顺位沿用该汇编的纪录顺序，非平台播放量排名。',
  '',
  line('关卡','分值或等级','人数','首条 / 万','第二条 / 万','比值'),
  '|---|---:|---:|---:|---:|---:|',
  ...pairs.map(p=>line(p.stage,p.level,p.people,p.playWan,p.other,p.ratio.toFixed(2))),
  '',
  '汇编来自特定作者的高难纪录选集，首条有更早发布、抢先曝光等优势，作者、推荐、标题、解说和历史热度均未控制。配对无法证明抢发、少人或某个操作会带来多少播放。把“尽快给出可验证的新解”作为开发方向，不用比值预测播放。',
  '',
  '## 单关、对比题和合集分开看',
  '',
  '用 H8-4、H7-4、职业限制、单核、低练、危机合约和活动攻略等关键词定向查找，选择同图里不同关注度的例子。下列主题为简述，可点开原页面。'+unit+'。搜索样本不代表全站排行，合集累计量不能归给其中单关。',
  '',
  line('关卡或形式','主题及原页','播放','发布日'),
  '|---|---|---:|---|',
  ...list,
  '',
  '## 求解和展示的取舍',
  '',
  '1. 先选高难和观众能立即理解的整局挑战。以同关少人、单职业、自忍、孤岛等条件分别构造阵容，达标后再看聚怪、控血、换位和救场。',
  '2. 首先满足用户所有硬条件。展示前用相同人手、相同的其余时机，只改一件事做对照。能稳定过关且对照明显变差的动作，值得做成回放跳点。换位次数本身不能证明精彩。',
  '3. 只报一条有明确核心的候选，允许空选。追求纪录时独立深搜，分开标记名义过关、压力检查全过和实战通过。不能把合约分数、普通主线和绝境作战直接换算。',
  '4. 现阶段优先主线绝境和新活动 EX / S 关。合约要先把词条组合、禁用地块、属性倍率和敌人增益适配到同一版本，才能谈相同分数的挑战。',
  '',
  '可复核[原始数字](attention.json)。运行 `node research/attention.mjs --verify` 校验本文，去掉参数即可重建。'
].join('\n')+'\n';
const file=new URL('BILIBILI.md',import.meta.url);
if(process.argv.includes('--verify'))assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),doc);
else writeFileSync(file,doc);
console.log(x);
