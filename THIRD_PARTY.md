# 第三方组件、数据与网络

本项目是玩家制作的非官方工具。明日方舟相关名称、游戏内容和用户提供的图片归各自权利人所有。程序不包含客户端、完整美术包或游戏登录信息。请在个人研究范围内使用社区资料，并尊重各来源的使用要求。

## 数据和网络

| 功能 | 连接对象 | 何时使用 |
| --- | --- | --- |
| 公开资料 | [Kengxxiao/ArknightsGameData](https://github.com/Kengxxiao/ArknightsGameData) 的国服资料，GitHub API、raw 和 codeload | 初次建库、手动更新、中枢运行期间按设置检查或同步 |
| 森空岛 | [skland-kit](https://github.com/AEtherside/skland-kit) 0.3.5，MIT，社区实现 | 仅主动登录。会连接 `as.hypergryph.com`、`zonai.skland.com` 和 SDK 需要的设备校验服务，如 `fp-it.portal101.cn`。第三方接口可能改变 |
| DeepSeek | [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)，MIT | 主动请求模型建议时使用官方 DeepSeek 连接组件和自己的 API Key |
| Codex CLI | [非交互模式](https://developers.openai.com/codex/noninteractive/) 与 [MCP](https://developers.openai.com/codex/mcp/) | CLI 由用户另外安装和登录。也可只启用本机标准输入输出 MCP |
| 兼容接口 | 用户配置的服务 | 主动选择后才发送建议请求 |
| 手机跟打 | 用户选定的局域网地址 | 仅在启用临时分享时监听。得到链接的人可读取选中攻略，请只在可信网络使用 |

## 软件

- `@deepseek-ai/dsh-llm` 和 `@deepseek-ai/dsh-llm-deepseek` 固定为 `0.4.0-rc.1`。这里只引入 Harness 的语言模型接口和官方适配器，不启动代理执行器。
- [saxes](https://github.com/lddubeau/saxes) 6.0.0，ISC，用于解析表格里的文本和数字。
- [qrcode-terminal](https://github.com/gtanner/qrcode-terminal) 0.12.0，Apache-2.0，用于本机生成扫码图。
- [Node.js](https://nodejs.org/) 便携包使用 Windows x64 官方发行版。所含第三方代码和许可声明见便携包的 `runtime/LICENSE`。源码版需自己安装 Node.js 24。
- npm 依赖和完整性摘要见 [package-lock.json](package-lock.json)。便携包保留随 npm 依赖分发的授权文件。重新打包时请一起保留对应声明。
