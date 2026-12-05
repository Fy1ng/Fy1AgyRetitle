# Fy1 AGY Retitle (`fy1-agy-retitle`)

Antigravity 2.0 桌面端原生跨平台（**Windows / macOS / Linux**）会话自动重命名与双层图标插件。全栈纯 Node.js（`>= 22.13`，零第三方运行时依赖），不修改 Antigravity 客户端安装包，可与 `agy-powertools` 等插件和平共存。

## 核心特性

- **双层渐进增强图标体系（不再局限于 8 个 Emoji）**
  - **底层 32+ 细粒度语义 Emoji**：覆盖缺陷修复 `🐛`、新功能 `✨`、重构 `♻️`、性能 `⚡`、测试 `🧪`、发布 `🚀`、数据库 `🗄️`、鉴权 `🔒`、插件/MCP `🔌`、AI Agent `🤖`、桌面端 `🖥️`、网络 `🌐` 等 32 个类别，支持在 `config.json` 中自定义映射。
  - **桌面端离线 SVG 矢量库（`svg_overlay` 默认模式）**：内置 32 类 Lucide 风格任务图标 + 32 个常见技术栈品牌图标（TypeScript、Python、Rust、Go、React、Vue、Docker、Redis、SQLite、Git 等）。Sidecar 通过本机 CDP 以**零 React 冲突**方式在侧边栏无缝替换为高清 SVG；离线或 CLI 模式下自动无损退化为底层语义 Emoji。
- **后台秒级热刷新侧边栏**
  - 三级写回：官方 `ConversationService` RPC → 本机 CDP 原生 `updateConversationAnnotations` 秒级热刷 → 原子写 `.pbtxt` + SQLite/FTS5 兜底。
- **旧会话智能批量整理 + 一键回滚**
  - `scan`（纯只读统计）→ `batch`（干跑预览对照）→ `batch --apply`（自动创建 SQLite + `.pbtxt` 快照）；自动跳过手工改名、归档与子 Agent；支持 `undo [id]` / `undo --batch <batchId>` 一键撤销。
  - 可选显式开启 `autoBackfill` 在空闲时按限额低速补齐历史会话。
- **多模型后端路由**
  - **`openai`（推荐）**：直连任意 OpenAI 兼容接口（DeepSeek / Gemini OpenAI 端点 / 硅基流动 / 本地 Ollama），摆脱 Agent 系统提示词包袱，单次约 1–2 秒、< 1,500 tokens，API Key 支持 `${ENV_VAR}` 引用不明文落盘。
  - **`agy` CLI（默认零配置兜底）**：复用本机 Antigravity 登录，默认 `gemini-4-hydrogen-low`，内建 Windows `worker-cwd` 防 `WinError 32` 与无黑框调用。
  - **`codex` CLI（可选）**：支持原生解析 Windows `codex.cmd` → `codex.exe`。
- **单项目未读管理与免打扰**
  - 在侧边栏项目标题行（含未分组会话）悬停可一键将该项目的未读标为已读，或开启该项目未读免打扰（支持后台自动静默已读与仅隐藏蓝点两种模式，默认跳过运行中、等待确认及手动标为未读的会话）。
- **克制消耗 & 隐私边界**
  - 保护手工标题（检测到外部改名自动锁定）、跳过纯确认轮次与同轮子任务重复触发、精准邮箱正则放行 `@types/node` 等 scoped package、全量 token 账本记录在本地。

## 环境要求

- Antigravity 2.0 桌面端（Windows / macOS / Linux）
- Node.js `>= 22.13`（若系统未安装，安装脚本会自动回退到 Antigravity 内置的 `agy-node`）
- 启用侧边栏 SVG 图标与热刷新需客户端开启本地 `DevToolsActivePort`（未开启时自动降级为纯 Emoji + 磁盘落盘，核心命名功能照常工作）

## 安装

### 方式一：命令行一键安装

**Windows (PowerShell)**：

```powershell
git clone https://github.com/Fy1ng/Fy1AgyRetitle.git
cd Fy1AgyRetitle
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

或使用 Antigravity CLI 直接安装插件包：

```powershell
agy plugin install .\plugin
```

**macOS / Linux**：

```bash
git clone https://github.com/Fy1ng/Fy1AgyRetitle.git
cd Fy1AgyRetitle
sh ./install.sh
# 或: agy plugin install ./plugin
```

> 若此前启用了其他自动重命名插件（如 `oil-agy-title`），建议在 Antigravity Customizations 面板中将其停用，避免双 `Stop` Hook 同时抢改同一会话标题。

## 日常使用

安装后新开对话即可后台自动维护标题，也可在对话中通过内置 `fy1-agy-retitle` Skill 或终端管理：

```powershell
$RUN = "$env:USERPROFILE\.gemini\config\plugins\fy1-agy-retitle\skills\fy1-agy-retitle\scripts\run.mjs"

node $RUN doctor                    # 检查环境、Sidecar、CDP 与模型后端
node $RUN status                    # 查看配置、心跳与最近 8 条事件
node $RUN scan --limit 50           # 只读扫描待整理的旧会话
node $RUN batch --limit 20          # 预览批量改名结果（不写入）
node $RUN batch --limit 20 --apply  # 批量整理旧会话（自动创建备份快照）
node $RUN undo                      # 撤销最近一次自动改名
node $RUN undo --batch <batchId>    # 按批次整批撤销
node $RUN icons                     # 列出全部 32 语义类别 + 32 技术栈图标
node $RUN usage                     # 查看按模型汇总的 Token 用量
node $RUN unread                    # 查看各项目未读统计与免打扰状态
node $RUN unread --read-project <项目ID或名称>  # 一键将单个项目的未读标为已读

# 开启 / 恢复单个项目未读免打扰（支持 auto_read | hide_dot）
node $RUN configure --mute-project-unread <项目ID或名称> --project-unread-mode auto_read
node $RUN configure --unmute-project-unread <项目ID或名称>

# 切换到 OpenAI 兼容 API（如 DeepSeek，1-2 秒出结果且不耗 Antigravity 额度）
node $RUN configure --provider openai --base-url https://api.deepseek.com/v1 --api-key-env DEEPSEEK_API_KEY --model deepseek-chat

# 切换图标显示模式（svg_overlay | emoji_only | svg_only）
node $RUN configure --icon-mode svg_overlay
```

## 测试

仅使用 Node.js 内置 `node:test`，零第三方依赖、不触碰真实用户会话：

```bash
npm test
agy plugin validate ./plugin --strict
```

## 致谢与许可证

- 「对象｜目标」标题结构、多语言稳定与手工标题保护思路致敬 [oil-oil/oil-agy-title](https://github.com/oil-oil/oil-agy-title)。
- Antigravity 2.0 Sidecar 与本机 CDP 桥接实践参考 [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools) 与 [dancha0fan/agy-title-zh](https://github.com/dancha0fan/agy-title-zh)。
- 本项目基于 [MIT License](LICENSE) 开源。
