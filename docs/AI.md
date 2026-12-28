# 让 AI 调用攻略库

在项目根目录使用 Node.js 24，源码版先运行 `npm ci --ignore-scripts` 和 `npm run restore:data`。纯数值求解无需 API 密钥或常驻网页。通过命令行或 MCP 查资料和模拟时，只有检查、同步等明确标明的请求访问网络。若通过第三方 AI 服务调用，发送给该服务的工具结果可能含本机攻略或文件路径，请自行选择可信的客户端。

## 按档案出攻略

优先调用 `player_status`，用 `catalog_search` 的 `kind:"stage",battle:true` 找到唯一关卡 ID。给 `plan_options` 传这个 ID，再用 `plan_check` 查候选池及缺失机制。只看不带关卡参数的内置列表会漏掉可动态建模的地图。无档案时可显式使用 `source: "example"`。有档案时默认只用已录入值。未知技能和信赖的估算模式分别为 `minimum`、`standard`、`specialized`，请说明假设。模组级别不做推断。MCP 的 `plan_solve` 只有 `save:true` 才入库，CLI 的同名命令默认保存。选定后再用 `rehearsal` 或网页的动态跟打。

```powershell
node ai/cli.mjs player_status
node ai/cli.mjs player_operators 白金
node ai/cli.mjs catalog_search '{"kind":"stage","query":"H5-2","battle":true}'
node ai/cli.mjs plan_options hard_05-02
node ai/cli.mjs plan_solve '{"stage":"hard_05-02","source":"example","maxOperators":3,"preset":"idle","noRng":true,"save":false}'
node ai/cli.mjs plan_check "H6-2，全狙击"
node ai/cli.mjs plan_solve '{"stage":"H6-2","source":"example","preset":"snipers","noModules":true,"allow":["白金","能天使","蓝毒"],"locked":true}'
```

设置页面提供 DeepSeek Harness 的官方模型适配器，使用自配 Key。也可在启动前设置 `DEEPSEEK_API_KEY` 和可选的 `ARK_DEEPSEEK_MODEL`。兼容接口使用 `ARK_MODEL_BASE_URL`、`ARK_MODEL_NAME` 和可选的 `ARK_MODEL_API_KEY`。根地址应含 API 前缀，程序会追加 `/chat/completions`。使用 Codex 时可通过 `ARK_CODEX_BIN` 指向已安装 CLI 的可执行程序。不要提交本地配置或密钥。

`plan_solve` 重新计算，不读旧方案作种子。核对 `search.teams`、`screened`、`screenPass`、`cacheHit` 和 `libraryAttempts`。显示 `draft` 时须说明 `gaps`，不可称作可靠通关。若 `skillGrid` 存在，分别报告保留技能、关闭技能的检查。次数不能当胜率。详见[个人求解与数据范围](SEARCH.md)。

## 命令行

观赏性优先时，先定整局核心。用 shortlist 挑已存高难方案，或用 hunt 批量搜索 H7-4、H6-2、H8-4。查看[选题和流派](批量与流派.md)。个人求解用 plan_solve，旧版回归和存档复用可用 solve。默认不生成回放，玩家明确选定后才为支持的模型调用 export_replay。

每次输出一份 JSON。格式为 `node ai/cli.mjs 工具名 参数`。省略工具名列出帮助，`node ai/cli.mjs help solve` 返回结构定义。可以用 UTF-8 文件 `--file` 或标准输入 `--stdin`。以下示例按 PowerShell 7 编写。

```powershell
node ai/cli.mjs shortlist
'{"mode":"hard","bossOnly":true}' | node ai/cli.mjs challenge_targets --stdin
'{"scope":"featured","tags":["全地面"]}' | node ai/cli.mjs gallery --stdin
node ai/cli.mjs hunt --file requests/H7-4-hunt.json
'{"id":"example-h74-hunters","text":"忍宗，摆完挂机"}' | node ai/cli.mjs style_check --stdin
node ai/cli.mjs revalidate example-h74-hunters
node ai/cli.mjs hunt --file requests/H6-2-classic-hunt.json
node ai/cli.mjs simulate --file requests/H6-2-classic-simulate.json
node ai/cli.mjs hunt --file requests/H8-4-precision.json
node ai/cli.mjs styles
node ai/cli.mjs solve "1-7，煌单人"
node ai/cli.mjs solve "1-7，能天使单核，最多3人"
node ai/cli.mjs solve "SK-1，自忍，观赏优先"
node ai/cli.mjs solve "7-18，最多3人，少人优先"
node ai/cli.mjs solve "7-18，双人，允许地雷"
node ai/cli.mjs solve --file requests/7-18-duo-sl7.json
node ai/cli.mjs status
node ai/cli.mjs stages "DS-1"
node ai/cli.mjs stage_detail act56side_01
node ai/cli.mjs solve "1-7，最多4人，老干员，零漏怪"
node ai/cli.mjs solve --file requests/1-7-low.json
node ai/cli.mjs solve --file requests/UR-1.json
node ai/cli.mjs solve_batch --file requests/batch.json
node ai/cli.mjs guide_read example-ur-1
node ai/cli.mjs guide_read example-h62-marksmen
'{"kind":"operator","query":"克洛丝","modeled":true}' | node ai/cli.mjs entities --stdin
```

单关 CLI `solve` 默认把数值解存进个人库。传入 `"save":false` 可只计算。导出需另行指定。MCP 的 solve、批量求解、模拟与复核都默认只算不写。返回的 `replay.file` 是可复制的独立文件，`saved.url` 是本地服务内的链接。未找到或不支持关卡时返回对应 state，输入错误或调用异常返回 error 和非零退出码。

## H7-4 调用边界

个人求解使用 `plan_solve`。它允许自由选人、禁用指定干员或强制摆完挂机，当前只支持指定的精二技能池。H7-4 和普通 7-18 的自由编队模型不做同人重部署。后面的 `hunt` 和 `solve` 段落针对老版三人专项。

默认 `hunt` 从 H7-4 开始，预算 1,400，按需可设置到 24,000 套站位。用 `requests/H7-4-hunt.json` 固定 4,800 套。常规 `solve` 先重算已选三人阵，潜能写在 request.training 内。若没有通关，按原条件用 hunt 进一步搜索。非零漏怪、挂机、忍宗、老干员、指定禁用或单职业与本专项不兼容时，应返回不支持。

玩家要看选中的方案再用 `export_replay` 或 `rehearsal`。前者输出单文件，后者提供详细画面，数据很大，不能拿来给批次排序。潜能数组顺序是当前攻略部署顺序。触发信号看 actions 的 cueAt 和 signal。at 含假定的反应延迟，部署前读 dp，击杀数只辅助核对。见 [H7-4](H7-4.md)。

## MCP

运行 `node ai/cli.mjs config` 获得本机准确路径。使用 JSON 的客户端复制结果中的 `mcpServers` 配置，使用 TOML 的客户端按 `codexToml` 字符串的内容配置。路径包含空格时仍要保留独立的参数。只需要加载一个项目实例。未修改你的全局配置。以 Windows TOML 为例，把两个路径换成 config 对应值。

```toml
[mcp_servers.arknights]
command = 'node'
args = ['<项目绝对路径>/ai/mcp.mjs']
tool_timeout_sec = 480
```

该进程通过标准输入输出收发逐行 JSON-RPC，不经过 HTTP。不宜用会往标准输出写提示的 npm 包装器作为客户端命令。支持 [MCP 工具协议](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) 的 initialize、tools/list、tools/call，以及 [逐请求版本发现](https://modelcontextprotocol.io/specification/2026-07-28/server/discover)。工具错误返回 `isError`。未提供任意命令、通用 SQL 或任意文件读写工具。

## 41 个工具

| 目的 | 调用 | 关键参数 |
| --- | --- | --- |
| 个人档案 | player_status、player_operators | query、limit、offset。不会返回验证码、完整 UID 或登录凭据 |
| 个性化求解 | plan_options、plan_check、plan_solve | stage、source、preset、idea、allow、required、exclude、locked、assumption、save |
| 查本地状态 | status、modes、client_version | ref、verifyScenes，客户端只读资源 |
| 在线更新 | check、sync | dryRun、forceArchive。默认保留旧版 |
| 比较版本 | diff、compare | diff 按分类汇总，compare 用 id 查具体字段。两者接受 from、to、kind |
| 搜全库及看详情 | catalog_search、catalog_detail | kind、query、id、ref、battle、mode、job、rarity。用技能或阵营搜干员，用首领名搜关卡 |
| 查关卡 | stages、stage_detail、stage_enemies、spawn_timeline | query、mode、group、environment、difficulty、stage、view、id 或从 1 开始的 wave |
| 查资料 | entities、entity_detail | kind 可选 operator、skill、module、enemy、event、rogueItem、tile |
| 求解 | solve、solve_batch、simulate | request、stage 或 group、plan、save、exportReplay |
| 高难与首领选题 | challenge_targets | query、mode、bossOnly、hardOnly、adapted、ref |
| 发现与收藏 | gallery、shelf_set | scope、tags、query、id、revision、saved、hidden、labels、index |
| 已选方案的事件提示与帧 | rehearsal | id、revision，H7-4 可另给 potential，如 [4,5,4] |
| 筛已有高难攻略 | shortlist | topics、stage、job、noRng、fewMax、ref |
| 观赏性批量计算 | hunt、hunt_read、hunt_save | profile、text 或 request、budget、finalists、workers、run、key、useLibrary、force |
| 自限规则及复核 | styles、style_check | id、revision、text 或 styles、noBasicBy、onlySkillBy |
| 分类目录 | guide_directory | mode、group、query、mine、saved |
| 查存档 | guide_list、guide_read | id、revision、stage、query、tag、mine、needsReview、history |
| 写存档 | guide_save、record_trial | title、notes、steps、context、prior 或 result、note |
| 复算和导出 | revalidate、revalidate_batch、export_replay | id、revision、ref、original、save |

查询默认用激活版本。对话中要固定版本时把 status 返回的完整 rev 作为后续 ref。分页用 offset 与 limit。一个 stage 可能有多条不同难度、环境或活动记录，遇到 AMBIGUOUS_STAGE 时先查看 candidates，优先传长 ID。DS-1 小仙女用 `act56side_01`，1-7 普通用 `main_01-07`。阿米娅的形态也应按 ID 区分，求解时的“阿米娅”只表示术师形态。

## 执行范例

要找新活动，先查 check，有更新按需 sync。用 `diff {"kind":"stage"}` 看变化，`entities {"kind":"event"}` 查看最新一批活动记录。用 `stages {"mode":"activity","group":"act47sre","difficulty":"NORMAL","kind":"battle"}` 枚举本次复刻。遇到未适配的关卡，用单关详情查询原始机制并给出仍需核实的内容。

```json
{"stage":"act47side_01","view":"all","limit":30}
```

`spawn_timeline` 按一波的表内相对秒数返回出场与路径节点，wave 从 1 起。多波不要直接连接成实战绝对时间。`stage_detail` 的 view 可选 brief、map、waves、routes、mechanics、all。waves 返回相对延时，不能当作从开局起算的绝对时间。地图中 `nominalTargets` 已去掉标记为无害且自动计完的对象，未执行分支、召唤、词条及随机组。`stage_enemies` 用基础、等级、本关覆盖依次合并。比如可查 `{"stage":"act56side_ex01","id":"enemy_10251_dctpmg_a"}`。

将玩家条件翻译给 solve。干员的 training 覆盖只能低于显式全局上限。未显式给出上限时，可以单独指定某位更高的练度。

```json
{
  "stage":"main_01-07",
  "request":{
    "maxOperators":4,"maxRarity":4,"elite":1,"level":40,"skillLevel":7,
    "required":["史都华德"],"exclude":["杰西卡"],"banClasses":["MEDIC"],
    "training":{"米格鲁":{"level":30}},
    "strict":true,"maxLeaks":0,"noDeaths":true,"finishBy":55,"prefer":"low"
  },
  "budget":1800,"finalists":30,"solutions":2,"save":true,"exportReplay":false
}
```

- `allow` 表示允许的全部人选，空列表表示不限定。`required` 表示必须出场。`exclude` 表示禁用。`banClasses` 可传 WARRIOR、TANK、SNIPER、CASTER、PIONEER、SPECIAL、SUPPORT、MEDIC。
- `maxCost` 限制总费用，`finishBy` 限制末位部署秒数，7-18 装置版计入最后一次放置。`minOperators` 与 `maxOperators` 相同表示固定人数。`prefer` 可取 safe、low、few、early、show。设 `allowManualEquipped:false` 后不允许部署携带手动技能的人。
- 新字段放在 request 内，`challenge` 可取 idle、solo、single_core、relay、device、maneuver、rescue、starfire、frost、drop、phalanx。单核用 `core` 指定精二六星，`supportStars` 可改为 4。自忍用 `prefer:"show"`，结果按 summary.actions 完整执行，summary.split 表示各段击杀。SK-1 示例只需 `{"text":"SK-1，自忍，观赏优先"}`。
- 普通 7-18 的唯一 ID 为 main_07-16。关卡装置用 `challenge:"device"`，看 summary.devices，`maxDevices` 限制数量。可在 [双人请求](../requests/7-18-duo.json) 中指定每个装置。无装置版看 [三人请求](../requests/7-18.json)。bench 计入人数且不部署，required 必须出场。training 可按人给 module、potential、trust、skill、skillLevel。专一至专三依次填 8 至 10。首领与流派专项只使用已适配技能和模组，常规关经典池使用一技能，最高 7 级。
- `effort`、`budget`、`finalists`、`solutions`、`useLibrary` 放在 request 外。默认 fast 只取一套，常规预算 120、复核 3，自忍 180 和 6，首领专项 48 和 2。deep 默认一套，常规 1000 和 18，7-18 为 360 和 7。H8-4 的快搜与深搜分别为 18 和 2、180 和 6。显式传预算且未指定 effort 时会重新搜索。`useLibrary:false` 禁用存档复用与存档种子。快速搜索不保证最优，复杂约束可扩大预算。
- `search.cacheHit` 表示曾检查与本次约束兼容、同数据及模型版本的完整存档，重跑当前基准后沿用已完成的压力结果。`search.reusedTests` 不含额外时序扰动。`archivedSensitivity` 有值时表示发布版对应的附加结果。`elapsedMs` 是本机调用内部耗时。CLI 默认 save，若命中同一条且未改标题、正文、标签或上下文，则直接返回已有存档编号，避免重复写入。
- 显式“观赏优先”或 `prefer:"show"` 时，先筛人数、职业或全程自限，再核对概率依赖和同题操作。只接受已核验的无随机条件。缺主题返回 no_headline，缺少充分数值证据返回 no_verified。普通求解仍可用于诊断。H6-2 的 `noModules:true` 固定零模组，蓝毒二技能使用绝对秒数 casts。完整时间轴见 summary.actions。潜能通过 training 按人填写 1 至 6。
- 返回 candidate 时仍注明未实战。fragile 会列出失败项目。not_found 时保留限制和预算信息。unsupported 时只能查数据、记笔记或开发适配。
- `solve_batch` 接受一组 stages 或一个活动 group，单页最多 12 条。group 默认只查带地图的普通战斗记录，next 为下一页 offset。每关按相同限制独立计算。若开启 save，每关至多写入一个候选。

复算手工布局用 `simulate`，传 [示例](../requests/simulate.json)。坐标为 A1 左上，方向 N/E/S/W 对应上右下左，earliest 是不得早于的秒数。模型会等待足够费用。保留失败布局时会写成 negative，禁止将其当作成功候选推荐。

自忍的 `skillAt`、`retreatAt` 均为开局起算的秒数。常规 relay、maneuver 接受该格式。H8-4 用 casts、retire 和 deployAfter 设置多次操作，也兼容单次简写。普通挂机方案会拒绝这些操作。下面是一条能直接传给 simulate 的请求。

```json
{
  "stage":"wk_armor_1",
  "request":{"challenge":"relay","elite":2,"level":60,"maxOperators":3},
  "plan":[
    {"name":"克洛丝","cell":"G5","facing":"W","earliest":1,"retreatAt":31},
    {"name":"阿米娅","cell":"G5","facing":"W","earliest":33,"skillAt":58,"retreatAt":78},
    {"name":"能天使","cell":"D3","facing":"E","earliest":80}
  ],
  "exportReplay":false
}
```

未建模攻略可以存成笔记。下例只演示结构，不代表通关。

```json
{"stage":"ro1_b_1","title":"开门请当心 · 观察记录","notes":"记录分路与首位招募的关系，尚未实战。","context":{"squad":"自选","hope":6,"relics":[]},"tags":["集成战略","待验证"]}
```

`guide_save` 的步骤类型有 deploy、skill、retreat、device、wait、note、select、shop。修订需传 `prior: {"id":"已有攻略编号","revision":1}`。仅在玩家明确提供结果后使用 `record_trial`，传 id、revision、result、note，可附时间 at、kills、leaks、证据说明 evidence。result 仅允许 passed、failed、inconclusive。反馈绑定攻略修订和数据版本，不能用压力检查推断。

复核时，`revalidate` 默认用当前快照，original 选原快照。`revalidate_batch` 默认只扫描待检查项，all 可覆盖其余存档。对文字、目标版本缺失或尚无模型的记录只返回待人工复核。默认不写入，save 为 true 才生成新修订。批量写入后清单会变化，后续按剩余数量重新查，避免跳过记录。
