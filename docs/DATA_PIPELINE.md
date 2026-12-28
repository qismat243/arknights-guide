# 国服数据、更新和回退

## 选用的数据源

主要输入是 [Kengxxiao/ArknightsGameData 国服目录](https://github.com/Kengxxiao/ArknightsGameData/tree/master/zh_CN/gamedata)。项目取公开维护的结构化数据，按完整 Git 提交号固定，不混用不同时间点的单表。取数速度取决于社区发布、GitHub 服务及本机网络。B 服可能先于社区仓库更新。资源号、提交日期、抓取时间和真实开放时间要分别看。

| 锁定快照 | 提交时间 UTC | 社区标注的数据版本 | 关卡文件 |
| --- | --- | --- | --- |
| [历史版 a4a8be6d](https://github.com/Kengxxiao/ArknightsGameData/commit/a4a8be6de10f69f96490c0d3e7282759b8b0941c) | 2026-12-03 15:48:29 | 26-11-27-15-06-12-14016618 | 4,146 |
| [示例版 9aeb1e8b](https://github.com/Kengxxiao/ArknightsGameData/commit/9aeb1e8b025ba6719a299dd915161b92a989af3e) | 2026-12-09 08:01:51 | 26-12-04-09-48-45-58069949 | 4,154 |
| [当前版 947d8064](https://github.com/Kengxxiao/ArknightsGameData/commit/947d8064edd40d0b0174d6cb87525d5153944d84) | 2026-12-23 12:41:29 | 26-12-17-13-52-54-91223755 | 4,154 |

这次变更了 6 份文件，新增对象原文 68,446,656 字节，复用了 4,189 份文件。单文件传输中断后用同提交归档补齐。最新关卡索引变化只有悖论模拟「请闭上眼」，干员索引无变化。H7-4 五步和额外 1,024 组扰动一致。H6-2 两种配置各重新做了 2,048 组额外扰动。[版本对比](../results/update-comparison.json)保留 UR-1 两条待核。

发布锁在 [catalog.lock.json](../catalog.lock.json)，完整版本数据保存在 `store/catalog.sqlite`。Git 记录程序、解析规则、锁文件、精选示例和单文件回放。公开包仅附 [对象清单](../catalog/files.lock)。首次启动按清单从源仓库获取所需对象，不需要查询 GitHub 文件树。当前版本导入后只需补充示例的差异文件。执行 `npm run restore:data` 可补全三个版本，旧版本不会替换当前活动版本。更换数据锁后用 `node scripts/restore-data.mjs --write-pins` 更新校验清单。

## 日常操作

```powershell
npm run status
npm run check:data
npm run sync -- --dry-run
npm run sync
node ai/cli.mjs diff stage
node ai/cli.mjs diff operator
node ai/cli.mjs guide_list '{"needsReview":true}'
node ai/cli.mjs revalidate_batch
```

- status 和 diff 是本地查询。check 只取上游引用并缓存 ETag 与时间。未变时 sync 不再下载关卡或资料文件。可直接运行 sync，不必每次先 check。
- 变更时通过 [GitHub 递归文件树](https://docs.github.com/en/rest/git/trees) 取同一提交的清单。清单不完整、截断、路径异常或缺必需表时终止。按文件路径、Git 对象号和长度生成 SHA-256 清单摘要。
- 首次或变化过大时下载固定提交的 ZIP，在内存读取选定条目，不解压到游戏目录。日常只取缺失的对象，每组最多并行下载 4 份。超过 100 个对象或原始体积超过 130 MB 转整包。失败文件保留已完成对象的缓存，下次继续。单文件连接不稳时可回退同一提交的 ZIP，也可用 `npm run sync -- --archive` 显式选择整包。校验失败时停止更新。
- 在 Windows 上，大文件默认可用系统 PowerShell 的 Invoke-WebRequest，参数只接收代码生成的固定公开 GitHub 地址。其余用 Node fetch。可设 `ARK_TRANSPORT=node` 只用 Node，或设为 `powershell` 使大文件通道失败时直接报告。网络端限流时按 [GitHub 的重试建议](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api) 等待恢复，继续使用本机快照。
- 校验对象的 Git 哈希，按内容哈希去重压缩，存每个对象的 SHA-256。SQLite 事务完成对象映射、关联校验、索引、变化清单，最后切换激活版本。中途中断或另一进程先切换会保留可用数据。上次检查时间单独保存，不能用它代表已入库时间。
- 活动、主线等按唯一 ID 登记。不同难度可共用关卡文件。部分玩法另有替换地图、表内子图、无索引地图或只有剧情。缺失引用明确标为 unresolved，绝不拿同名普通关代替。
- 数据先入库。求解从所选快照即时构建所需模型，并再次检查范围、技能、地形、行进和特殊能力。未适配或规则检查失败时仍能查资料、记攻略。新关入库后需要补相应规则才会开始模拟。

## 恢复或指定版本

```powershell
npm run restore:data
node ai/cli.mjs switch a4a8be6d
node ai/cli.mjs switch 9aeb1e8b
node ai/cli.mjs switch 947d8064
node ai/cli.mjs fetch 9aeb1e8b025ba6719a299dd915161b92a989af3e
npm run reindex
npm run check:maps
npm run verify
```

`restore:data` 从发布锁核对或补齐快照。已有激活版本时保留它。切换传七位以上无歧义前缀。预取后第一次启用较新的快照会补记与当前版本的差异，再次切换保留已有对比关系。上游提交已在库中但用户主动回退时，sync 只报告 already_imported。用 switch 显式切回。fetch 只接收完整的 40 位提交号，补历史数据时不切换已有激活版本。恢复历史依赖上游仍然提供该提交。

`reindex` 在事务内仅重建派生索引和历史差异，不下载新包。索引版本是 2。碰到结构不兼容请保留旧库，先在另一个 `ARK_STORE` 目录初始化。无须删除现有数据。复制数据库或迁移整个库前，先结束正在写入的同步。SQLite 数据和 JSON 个人存档可独立备份。

## 数据目录

| 数据 | 文件或索引 | 用途 |
| --- | --- | --- |
| 关卡与区域 | stage_table、zone_table、activity_table、levels 下的活动和常规关卡文件 | 代号、环境、网格、波次、路线、装置、词条、特殊地形 |
| 干员 | character_table、char_patch_table、skill_table、range_table | 面板关键帧、技能、天赋、职业、转职、攻击范围 |
| 敌人 | enemy_database、enemy_handbook_table、关内 enemyDbRefs | 按等级继承，保留零值覆盖，关内独立定义优先 |
| 模组 | uniequip_table、battle_equip_table | 模组资料与归属，只在已实现的关卡和干员模型中生效 |
| 多玩法 | roguelike、sandbox、climb_tower、crisis、handbook_info 等表 | 主题、藏品、子图、关卡分组和笔记条件 |
| 程序与数据锁 | package.json、catalog.lock.json、source-status.json | 分离算法版本、完整数据库、轻量快照 |

完整取数白名单见 [source.mjs](../catalog/source.mjs)。当前快照取 4,195 份文件，覆盖该提交国服 levels 目录中的全部关卡文件，不含剧情文本、角色图片、音乐、语音等资源。尊重各游戏素材和上游仓库的权利及使用条件。本项目为本地研究用途，未对外发布数据镜像。

## 本机对照

需要手动只读校验时，设置 `ARK_CLIENT` 为本机安装目录，再运行 `npm run check:client`。只对比资源清单和已适配的同名关卡场景，没有配置时跳过。场景摘要与游戏资源清单一致，只能说明这些本地文件匹配清单。数据源私有计算表、跨渠道发布时间和演习结论不能据此推断。

## 攻略如何随更新保留

每条攻略有独立编号、修订、数据提交、模型版本、约束、步骤、来源、标签和依赖摘要。依赖包含关卡、出场和间接引用的敌人、所用干员及技能/模组/阶段范围、特殊地形、全局规则和对应脚本。全局常量仅剔除 dataVersion 元数据。current 表示同快照，same-inputs 表示比较版本中跟踪的输入未变，revalidated 表示数据规则有变化且经两版完整对照复算一致，review 表示需要检查，missing 表示目标快照中无此关。对尚未适配的玩法跨版本保守提示复核。即使被标记需复核也不代表已失效。

`npm run backup` 保存个人攻略修订、实战反馈、收藏、隐藏状态和个人标签历史到 `backups/`，另记所需版本和被引用的示例摘要。`npm run restore -- "备份路径" --dry-run` 可先检查。恢复前会校验摘要、结构、引用、版本链和冲突。已存在的同一记录跳过，有冲突会拒绝覆盖。只导入自己信任的备份。恢复中途被打断可重复合并。JSON 摘要用于检测意外损坏，不构成身份认证。

日常 sync 不改随包示例。维护者运行 `npm run refresh:lite` 可用当前数据再生成精简回放，`npm run build:examples` 重新复核发布样例。两者会改动 Git 中的文件，只在准备发布时使用。常规新解用 `solve` 和 `export_replay`。

环境变量可将数据库、个人库、备份或网页端口分别设为 `ARK_STORE`、`ARK_LIBRARY`、`ARK_BACKUPS`、`ARK_PORT`。推荐用绝对路径。MCP 与命令行需要相同配置才能共享数据。
