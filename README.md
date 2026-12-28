# 作战档案 · 明日方舟个人攻略求解

**[下载 Windows x64 便携包](https://raw.githubusercontent.com/qismat243/arknights-guide/downloads/ArknightsGuide-v1.1.0-win-x64.zip)　·　[校验文件](https://raw.githubusercontent.com/qismat243/arknights-guide/downloads/ArknightsGuide-v1.1.0-win-x64.zip.sha256)　·　[版本说明](https://github.com/qismat243/arknights-guide/releases/tag/v1.1.0)**

选一张图，告诉作战档案你想怎样过关。你可以只指定「最多三人、摆完挂机、零漏怪」，也能锁定阵容或禁用特定干员。程序在本机重新搜索编队、站位与操作，核对结果后保存一套，再按需生成可拖动的动态跟打。

[模型与可用范围](docs/SEARCH.md)　·　[个人档案与截图导入](docs/PLAYER.md)　·　[AI 与 MCP](docs/AI.md)　·　[数据来源和依赖](THIRD_PARTY.md)

## 快速开始

1. Windows x64 解压完整便携包，双击 **启动攻略库.cmd**。首次联网下载并校验国服资料，保留窗口。源码版安装 Node.js 24，在项目目录执行 `npm ci --ignore-scripts` 和 `npm start`。需要在浏览器中打开时访问 [生成攻略](http://127.0.0.1:4174/#plan)。
2. 从侧栏下方切换账号。已绑定森空岛的 B 服或官服可以扫码选择角色，也可导入表格、手动填写或选择示例练度。个人档案仅保存在本机。
3. 点「搜索或切换关卡」，输入关卡号、名称、活动或首领。选择打法、人数上限和出战要求。可以在输入框里追加「不凹概率，零漏怪」等限制。需要模型建议时，选好模型并点击「AI 拆解」。
4. 点「开始计算」或「开始试算」。选中的方案自动写入当前档案。点「播放攻略」核对方向、技能、模组、部署前费用与走位。可暂停、跳转到关键事件、逐步跟打或从菜单导出手机单文件。

遇到网络中断可直接重启，已导入的资料会保留。完全离线时可先打开根目录的单文件示例。只需检查首装环境，可运行 `node scripts/launch.mjs --prepare`。


告诉 AI 关卡与限制，先确定少人、自忍、全狙击等整局挑战，再批量算操作。默认只报一条，选中后才为支持的关卡导出回放。无需登录或控制游戏客户端，操作由玩家完成。

## H7-4 历史专项与手机跟打

**[手机单文件](H7-4-手机跟打.html)**　·　[相册速查图](H7-4-手机速查.png)　·　[五步攻略和潜能要求](docs/H7-4.md)　·　[局域网扫码启动器](手机打开%20H7-4.cmd)

手机和电脑连同一可信 Wi-Fi。双击「手机打开 H7-4.cmd」，点「仅分享本条，显示二维码」。地址 10 分钟后失效，手机载入后可立即停止分享。也能把 HTML 直接发到手机，在浏览器里打开。无需账号或云服务器。只用手机看图时可保存 PNG。

三名深海猎人全地面。部署前看 **14、23、15 费**。第 2 步一亮卡就下乌尔比安。在 D4 数乌尔比安命中爱国者的次数，第 3 击开归鲨 S3，再次亮起就开第二轮。默认依次 4、5、4 潜，其他潜能点「练度」重算。数值模拟 96/96，额外扰动通过 972/1,024，实战待验。严格挂机、忍宗和自忍均不成立。

## 高难专项示例

[观赏性复盘](docs/观赏性.md) · [公开作品和播放样本](research/BILIBILI.md) · [批量计算与流派](docs/批量与流派.md)

**[H6-2 零模组，开服三速射手同排忍宗](docs/H6-2-classic.md)** · [五步动态回放](results/H6-2-classic.html)。两套基准模拟均清掉 36 敌，零阻挡、友方无伤。只需部署三次、手动开技两次。一潜模型中约 3:40，蓝毒收右上，白金把左下另一只组长压到 126 血，赶在进门前自行流失退场。部分压力条件仍会漏怪，尚未实战。

H8-4 的[五人控伤对照](results/H8-4-pairs.json)保留作研究。在这个已有双人先例的关卡，普通五人混编没有通过选题。

```powershell
node ai/cli.mjs shortlist
node ai/cli.mjs challenge_targets 爱国者
node ai/cli.mjs gallery H7-4
node ai/cli.mjs hunt --file requests/H7-4-hunt.json
node ai/cli.mjs simulate --file requests/H6-2-classic-simulate.json
node ai/cli.mjs hunt --file requests/H6-2-classic-hunt.json
node ai/cli.mjs hunt --file requests/H8-4-precision.json
node ai/cli.mjs styles
node ai/cli.mjs solve "H8-4，最多5人，至少2次重部署，必须换位"
```

`shortlist` 从已存高难解中筛选。`hunt` 在 H7-4、H6-2 和 H8-4 做专项批量计算，只生成 JSON。`no_headline` 表示没有候选通过选题。`fragile` 表示有失败场景，详情在 [数值复核](docs/VALIDATION.md)。只要求挂机时可查 [带模组三步版](docs/H6-2.md)。

## 历史示例回放

**[7-18 一潜双人](results/7-18-duo.html)**　·　**[自忍、单人、单核对照](results/challenges.html)**　·　[7-18 全部八套](results/7-18.html)　·　[常规 30 关合集](index.html)

| 关卡 | 方案 | 结果 |
| --- | --- | --- |
| [7-18 爱国者之死](results/7-18-duo.html) | 两人一潜，乌尔比安 G7→，歌蕾蒂娅 B7↑。另放四枚关卡装置 | 模拟 45/45，78 秒后无需操作 |
| [7-18 三人同排](results/7-18.html) | 增加原版斯卡蒂，不用关卡装置 | 模拟 45/45，49 秒摆完 |
| [SK-1 自忍](results/SK-1-relay.html) | 三人接力或双人接力，开技、撤退、部署都可定位 | 模拟 22/22，最多一人在场，全程零受伤 |
| [1-7 单人](results/1-7-solo.html) | 煌或暴行 | 模拟 41/41，分别在 14 秒、12 秒下场 |
| [1-7 能天使单核](results/1-7-core.html) | 泡普卡收尾或两个三星狙击辅助 | 模拟 41/41，可对照去掉任一侧后的结果 |
| [0-8 同格自忍](results/0-8-relay.html) | E4 接力，白金在 64 秒开一技能 | 模拟 40/40，取消开技漏 15 个。压力测试有失败场景 |
| [UR-1 嘈杂的天空](results/UR-1.html) | 未许之地·复刻。四人精二 70 和六人精二 60 | 模拟 30/30，四人约 55 秒摆完 |
| [DS-1 小仙女](results/DS-1.html) | 星星不愿入睡。四种收尾人选 | 模拟 13/13，白金版约 41 秒摆完 |
| [1-7 暴君](index.html) | 全三星、三人、只带自动技能 | 模拟 41/41，全三星约 48 秒摆完 |

点「从头演示」或数字步骤。可以按击杀数定位、拖动进度、输入 `01:20` 或 `80`、逐步暂停、调整部署秒数、存独立 HTML。格子从屏幕左上角 A1 开始数，外圈也算。上表没有实战背书。活动时间及入口以游戏内为准。

## 用整个项目

本机服务运行时可直接进入下面的页面。按 Ctrl+C 停止服务。源码版可以运行 `npm run restore:data` 补齐回归验证用的三个历史快照。

- [生成攻略](http://127.0.0.1:4174/#plan) 先选地图和限制。页面从本机资料计算，即便攻略库为空也能发起搜索。
- [攻略库](http://127.0.0.1:4174/#home) 合并展示同关解法。通过[目录](http://127.0.0.1:4174/#directory)检索章节、活动、干员和标签。可从个人攻略里隐藏旧版，在「更多 → 已隐藏」恢复。实战与模拟分开记录。
- [数据库](http://127.0.0.1:4174/#database) 可查地图、关内敌人、波次、路线、干员成长、技能各级、模组、材料和基建。点击关卡详情中的「生成攻略」会带入这条记录对应的难度。
- [设置](http://127.0.0.1:4174/#system) 提供更新检查与版本管理。运行期间默认每天检查国服资料，也可改手动或自动同步。公开数据可能晚于 B 服更新。

## 让 AI 直接调用

无需先开网页。本项目提供 [命令行与 MCP 接入说明](docs/AI.md)，也有给后续助手的 [AGENTS.md](AGENTS.md)。常见说法有「更新国服数据，列出新增活动关」「1-7，最多 4 人，三星及以下，零漏怪」「用我的限制复算 UR-1，给我能拖动的版本」。不支持的条件必须明确指出。

```powershell
node ai/cli.mjs catalog_search '{"kind":"stage","query":"H5-2","battle":true}'
node ai/cli.mjs plan_solve '{"stage":"hard_05-02","source":"example","maxOperators":3,"noRng":true,"preset":"idle","save":false}'
node ai/cli.mjs guide_directory H5-2
node ai/cli.mjs solve "7-18，双人，允许地雷"
node ai/cli.mjs solve "SK-1，自忍，观赏优先"
node ai/cli.mjs solve "1-7，煌单人"
node ai/cli.mjs solve "1-7，能天使单核，精二80，最多2人"
node ai/cli.mjs status
node ai/cli.mjs check
node ai/cli.mjs sync
node ai/cli.mjs diff stage
node ai/cli.mjs solve "1-7，最多4人，三星及以下，零漏怪"
node ai/cli.mjs solve --file requests/UR-1.json
node ai/cli.mjs guide_list "克洛丝"
node ai/cli.mjs config
```

网页和 `plan_solve` 从头计算，默认只输出所选方案。支持本机规则、DeepSeek Harness 模型连接组件、Codex CLI 和自配兼容接口。使用模型时费用由自己的密钥或 CLI 额度承担。

历史入口 `solve` 保留已有解法的复算功能。存档匹配时检查版本、硬条件和摘要，重跑基准战斗并沿用同版本的压力检查。无匹配项时进行快速搜索。设 `effort:"deep"` 扩大搜索范围，`useLibrary:false` 禁用攻略复用。详见[本机计时](docs/VALIDATION.md)。

历史入口普通挂机默认最多四人、精一 40、技能 7 级、零漏零倒下。单人、单核、自忍默认精二 60，低星按自身上限，单核辅助另有练度限制。自忍支持高台输出接力及部分一技能手动释放。普通 7-18 采用深海猎人专项规则，带装置须明确指定。见[挑战口径](docs/CHALLENGES.md)与[首领战计算](docs/7-18.md)。未向 AI 客户端写入全局配置。

## 本版覆盖

当前数据锁为 [947d8064](https://github.com/Kengxxiao/ArknightsGameData/tree/947d8064edd40d0b0174d6cb87525d5153944d84/zh_CN/gamedata)，保留两份历史数据。示例使用 9aeb1e8b 归档，见[跨版本复算](results/update-comparison.json)。源表含 4,154 个关卡文件，其中 4,153 个有地形。5,851 条索引含难度、环境、替换地图、子图及剧情等，5,489 条成功关联地图。保留 122 条缺少地图的源引用。干员目录 473 条，含 441 位标记为可获取的干员、30 条特殊记录和 2 条其他形态。

在这版快照的 4,747 条可检索作战记录中，78 条使用内置模型，89 条可按现有规则动态建模且未检出明确缺项。其余 4,099 条有已知缺项，最多保留为战术草稿，481 条暂无法建立有效场景。数量按关卡记录计，同图不同难度可能分别计入。没有发现缺项也不能保证模拟准确或一定有解。

常规编队池含 99 名干员，每人只实现部分技能或基础行为。H7-4 与普通 7-18 支持独立的自由编队求解，H6-2 的三狙同排为可选专项。各条件与技能范围见[使用说明](docs/SEARCH.md)。随包保留 65 条用于回归核对的历史示例，其中 UR-1 的两条在新版仍需人工复核。模型结果均需演习验证，检查通过数不能换算成通关概率。

集成战略、生息演算、剿灭、保全派驻、危机合约等可以查资料和存带条件的笔记。相关规则、分支和随机状态还没有接入自动求解。

## 保存和迁移

账号档案保存在本机 `ArknightsGuide` 用户目录，攻略、收藏与实战反馈进入该档案的 SQLite。见[档案迁移](docs/PLAYER.md)。访客存档在 `library/mine/`，访客批量搜索缓存保留在 `results/runs/`（选中的结果用 `hunt_save` 另存后才随攻略备份迁移），版本数据库在 `store/catalog.sqlite`，导出的网页在 `results/generated/`。更新程序时建议保留原目录，先用 `npm run backup` 备份存档，再在新目录运行 `npm run restore -- "备份文件路径" --dry-run` 预览，去掉 `--dry-run` 后合并。备份不含游戏资料，缺少旧版本时可按完整提交号补回。发布包不含个人存档。

- [数据更新、校验与回退](docs/DATA_PIPELINE.md)
- [模型假设和压力测试](docs/MODEL.md)
- [项目结构、版本管理与后续玩法](docs/PROJECT_PLAN.md)
- [版本记录](CHANGELOG.md) · [本次验证结果](docs/VALIDATION.md) · [示例攻略目录](docs/GUIDES.md)
