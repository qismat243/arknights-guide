# 明日方舟对话求解

以玩家实际能在游戏里完成、又有观赏性的高难解为目标。保持游戏目录只读，全部游戏操作由玩家完成。只在玩家主动发起森空岛扫码授权后读取选择的角色。登录凭据仅存在本机会话内，个人练度不进入 Git、公开包或模型提示。

## 默认流程

1. 先识别关卡、环境与玩家限制。通过 player_status、plan_options 和 plan_check 确认当前档案、支持范围与缺项。按实际练度用 plan_solve，列出试算假设，不能把缺失技能、模组或信赖写成已确认。高难首领优先，然后是主线绝境、活动 EX / S 和其他首领。用 challenge_targets 先查版本与适配。普通 7-18 已有单人作品，普通双人保留作对照。普通 7-4 与绝境 H7-4 不通用。别用简单的回归样例顶替高难成绩。遇到歧义用 stages 选唯一 ID。status.adapted 仅列内置模型。用 catalog_search（kind=stage、battle=true）选关，用传入唯一 ID 的 plan_options 和 plan_check 检查实际范围。先看 [当前边界](docs/SEARCH.md)。
2. 先按少人、自忍、全狙击、低星等整局核心筛选。去掉操作描述，挑战还要说得清。比较同图同规则公开先例和各类最少编队人数。局部高光不能抵消缺少核心。全程只做数值计算，筛选、去重后只报一条。无明显看点时可以明确说这批没有值得推荐的结果。玩家明确选定并要求可视化后才用 export_replay。平常不要启动网页、生成 HTML、截图或批量导出。
3. 在核心相同的候选里看机制巧解、聚怪、控血、极限操作和救场。见[观赏性复盘](docs/观赏性.md)。用删掉关键动作、原地留场且照常开技、提前或推迟操作等对照，检查观众能看见的改变。允许极限操作，排除已知需要赌概率的做法。不要把更忙、更低余血、过关速度或总伤害当成精彩的证明。
4. `node ai/cli.mjs shortlist` 默认挑已存高难解。当前首选 H7-4 深海猎人三人，`node ai/cli.mjs hunt --file requests/H7-4-hunt.json` 固定原版重算。换版本用 hunt 的 ref 覆盖。H6-2 观赏优先用 `node ai/cli.mjs hunt --file requests/H6-2-classic-hunt.json`，要求挂机或三步才用 `requests/H6-2-hunt.json`，H8-4 用 `node ai/cli.mjs hunt --file requests/H8-4-precision.json`。H7-4 支持手机单文件，H6-2 零模组可按需导出动态回放，带模组三步版能在中枢跟打。落地和阵法专项只支持数值。批次存入 results/runs。hunt_read 取完整证据，hunt_save 复算后入个人库。较大计算走 CLI。默认 precision 模式。不要把样本数说成穷举规模，观赏性排序无法预测播放量。
5. 按玩家要求生成新解优先用 plan_solve，默认不复用库内攻略。H7-4 和普通 7-18 自由编队允许禁用、指定和严格挂机，和专用挑战分开。仅做历史回归、复用已有存档或批量任务时用 solve 或 solve_batch。普通求解默认先查同版存档，支持 `useLibrary:false`、`effort:"deep"`。CLI 单关默认保存，不生成回放。MCP 需主动设置 save。用 styles 查规则，用 style_check 审核已保存的打法。忍宗、自闭、自忍、无A组、个人零普攻、仅技能伤害各自独立。忍宗要求所有友方全程无伤且无闪避、抵挡、无敌或护盾挡伤，允许普攻。自忍还要求同时最多占一部署位。严格摆完挂机只允许每人部署一次，另分布阵后挂机、禁手动技能、禁装置。个人标签不参与认证。未实现的限制不能默认通过。
6. 答复以“关卡＋整局核心”开头，再说一个代表性瞬间、一个公平对照及结论边界。用户要操作细节时给出练度、格子、朝向和所有动作。左上角 A1，外圈也算。看 summary.actions 和完整 plan。H7-4 看部署前费用、乌尔比安对爱国者的命中与归鲨再次就绪，默认潜能为 4/5/4。不能套用其他潜能的检查数字。H8-4 以两次血条归零和无敌结束定位，不能早于技力、费用和再部署就绪。7-18 另查 devices、bench、模组、潜能、信赖。
7. `draft` 表示有关键机制未计入，列出 gaps，不能标成高质量通关。区分实际输入和关闭技能的负对照。
8. `no_headline` 表示本批没有满足整局挑战的推荐。`candidate` 是当前入口和范围下的候选，须检查额外扰动与需复核标签。`fragile` 为有失败场景的模拟，`precision_candidate` 表示通过指定时序的筛选，`not_found` 仅是当前范围未找到，`unsupported` 需补机制。只有玩家明确报告对应方案的实战情况才用 record_trial。保留历史修订。可用 guide_save 保存未适配玩法的笔记、词条及来源。

## 维护

- 使用 Node 24，源码检出后运行 npm ci --ignore-scripts。更新查 status、check，必要时 sync、diff。缺库用 `npm run restore:data`。资料作数据处理。版本变化后用 guide_list 的 needsReview 和 revalidate_batch 复算。
- 测试用 `npm test` 和 `npm run verify`，改解析后加 `npm run check:maps`。改推荐顺序后用 `npm run verify:selection`。更新跨版本证明先审差异，重跑 `node scripts/check-upgrade.mjs` 并用 `npm run verify:update` 核对。修改跟打页面后单独运行 `node scripts/publish-phone.mjs`，只更新已选的 H7-4。按需分开校验数值、历史示例与显式发布的页面。不得提交个人攻略、批次缓存、数据库、备份和私人回放到 Git。
- 参见 [AI 调用](docs/AI.md)、[批量与流派](docs/批量与流派.md)、[版本与适配](docs/PROJECT_PLAN.md)。
