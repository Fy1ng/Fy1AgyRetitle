<p align="center">
  <img src="assets/readme/hero.svg" width="100%" alt="Fy1 AGY Retitle: Antigravity 2.0 侧边栏秩序与未读管家。自动维护「对象｜目标」标题与 64 枚高清 SVG 图标，顶部汇总待处理会话，支持单项目一键已读与未读免打扰。">
</p>

<p align="center">
  给 Antigravity 2.0 桌面端用的侧边栏效率插件：后台自动起好名字、配好高清矢量图标，<br>
  把跨项目的「待处理」与单项目未读提醒理得像客户端原生功能一样清楚。
</p>

<p align="center">
  <a href="https://github.com/Fy1ng/Fy1AgyRetitle/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Fy1ng/Fy1AgyRetitle/ci.yml?branch=main&style=flat-square&label=CI&labelColor=18181b" alt="CI 状态"></a>
  <img src="https://img.shields.io/badge/Antigravity-2.0%20Desktop-3b82f6?style=flat-square&labelColor=18181b" alt="Antigravity 2.0 桌面端">
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-10b981?style=flat-square&labelColor=18181b" alt="Node.js >= 22.13">
  <img src="https://img.shields.io/badge/%E8%BF%90%E8%A1%8C%E6%97%B6%E4%BE%9D%E8%B5%96-0-60a5fa?style=flat-square&labelColor=18181b" alt="零第三方运行时依赖">
  <img src="https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Windows%20%7C%20macOS%20%7C%20Linux-475569?style=flat-square&labelColor=18181b" alt="支持 Windows、macOS、Linux">
  <a href="LICENSE"><img src="https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF-MIT-f4f4f6?style=flat-square&labelColor=18181b" alt="MIT License"></a>
</p>

<p align="center">
  <strong>简体中文</strong> | <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="#三步开始">三步开始</a> ·
  <a href="#核心能力">核心能力</a> ·
  <a href="#和原版和其他改名插件相比">对比</a> ·
  <a href="#怎么工作">怎么工作</a> ·
  <a href="#配置与命令">配置与命令</a> ·
  <a href="#不适合的情况">不适合的情况</a> ·
  <a href="#常见问题">常见问题</a> ·
  <a href="#给开发者">给开发者</a>
</p>

> 通过 Antigravity 原生 Hook 与本机调试接口运行，**不修改客户端安装包（`app.asar`）**，不打开外部网页，可与 [`agy-powertools`](https://github.com/WhiteBr1ck/agy-powertools)、[`obsidian-prism`](https://github.com/RMvdesi/obsidian-prism) 等界面增强插件互补共存。
>
> <sub>独立开源项目，与 Google LLC 无隶属或背书关系；文中对 “Antigravity” 与 “Google” 的提及仅用于兼容性说明。</sub>

<p align="center">
  <img src="assets/readme/before-after.svg" width="100%" alt="原版侧边栏与装上 Fy1 AGY Retitle 后的对比：左侧标题杂乱、无图标区分、定时项目持续冒蓝点且无法单独静音；右侧顶部聚合待处理事项、统一高清 SVG 图标与对象｜目标标题，并在项目标题行提供一键已读与免打扰开关。">
</p>

## 这是什么

在 Antigravity 2.0 里同时开着十几个并行会话时，原版侧边栏很快就会失控：默认只在第一轮起一个英文短语标题，聊着聊着换了主题也不更新；满屏纯文字分不清哪条在修 Bug、哪条在配环境；哪几条停在「等你确认」或「还没收尾」得一个个点进去翻；定时任务类项目更是天天冒未读蓝点，却没法按项目一键已读或单独静音。

Fy1 AGY Retitle 把左侧边栏的秩序一次理顺，同时坚持**1:1 复刻客户端原生视觉**，不破坏原版审美：

- **自动命名 + 双层高清图标**：每轮对话结束在后台静默维护「`对象｜目标`」格式标题，搭配 32 类任务图标 + 32 个常见技术栈矢量图标；离线或 CLI 下自动无损退化为底层语义 Emoji。
- **三态任务角标 + 顶部「待处理」收件箱**：自动识别 `✅ 已完成`、`❓ 待确认`、`⏳ 未完成`，与原生未读蓝点一起汇总到侧边栏顶部，支持一键切换状态或已读。
- **单项目一键已读与未读免打扰**：在每个项目标题行（含未分组会话）悬停即可一键清零该项目未读，或开启免打扰——按钮尺寸、圆角、显隐时机和上方磨砂气泡均与原生 `⋮`、`+` 严格对齐。

## 和原版和其他改名插件相比

| | 原版 Antigravity | 纯 Hook 改名插件 | Fy1 AGY Retitle |
| --- | --- | --- | --- |
| 标题维护 | 仅首轮起一次，常为英文 | 每轮后台改名，通常仅 8 类 Emoji | 首轮抢跑占位 + 每轮按需更新，**32 语义 + 32 技术栈双层 SVG** |
| 侧边栏生效速度 | — | 多依赖 `.pbtxt` 落盘，刷新有延迟 | RPC → 本机 CDP 秒级热刷 → `.pbtxt` 兜底 |
| 跨项目「待处理 / 未读」 | 散落在各项目，逐个翻找 | 不支持 | 侧边栏顶部聚合收件箱 + 三态可点击胶囊 + `Ctrl+K` 面板同步增强 |
| 单项目未读控制 | 无法按项目已读或静音 | 不支持 | 项目行悬停**一键已读**与**未读免打扰**（跳过运行中、待确认与手动未读） |
| 历史旧会话整理 | 手动逐条重命名 | 通常不支持批量 | `scan` 统计 → `batch` 预览 → `batch --apply` 快照执行 → `undo` 整批撤销 |
| 模型与额度消耗 | 内置固定模型 | 依赖本机 `agy` CLI | 默认 `agy`（常驻 ACP 零配置），支持切 **DeepSeek / 本地 Ollama** 省额度 |
| 安装侵入性 | — | 零侵入 | 零第三方依赖、不改 `app.asar`，卸载不留痕迹 |

## 三步开始

<p align="center">
  <img src="assets/readme/steps.svg" width="100%" alt="三步上手：第一步一键安装插件，第二步正常开聊自动命名或预览整理旧会话，第三步侧边栏与未读即刻有序且全程可随时撤销。">
</p>

> 环境要求：已安装并启动过一次 Antigravity 2.0 桌面端。优先使用本机 Node.js `>= 22.13`，若未安装会自动回退到客户端自带的 `agy-node`，无需 `npm install` 或管理员权限。

### 方式一：复制给 Agent 自动安装（推荐）

把下面这段话直接发给 Antigravity 或其他可执行本地命令的 Agent：

> 请帮我安装 Fy1 AGY Retitle：https://github.com/Fy1ng/Fy1AgyRetitle 。先阅读 README.md 和 docs/INSTALL_AGENT.md，使用项目自带的 install 脚本完成安装，优先复用已有 Node.js 或 Antigravity 自带的 agy-node。保留我现有的其他插件、配置与聊天记录，不要强制退出当前客户端；安装完成后运行一次 doctor 检查并告诉我结果，需要重启时最后提醒我。

详细步骤与安全边界见 [Agent 安装指南](docs/INSTALL_AGENT.md)。

### 方式二：命令行一键安装

**Windows (PowerShell)**：

```powershell
git clone https://github.com/Fy1ng/Fy1AgyRetitle.git
cd Fy1AgyRetitle
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

**macOS / Linux**：

```bash
git clone https://github.com/Fy1ng/Fy1AgyRetitle.git
cd Fy1AgyRetitle
sh ./install.sh
```

也可以直接使用 Antigravity CLI 安装插件包：

```bash
agy plugin install ./plugin
```

> 若此前启用了其他自动重命名插件（例如 `oil-agy-title`），建议在 Antigravity 插件管理面板中将其停用，避免双 `Stop` Hook 同时改写同一条会话标题。

### 更新与卸载

- **覆盖更新**：在仓库目录执行 `git pull` 后重新运行 `install.ps1` / `install.sh` 即可，已保存的个人配置、标题锁与账本快照都会保留。
- **彻底卸载**：运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1`（Windows）或 `sh ./uninstall.sh`（macOS / Linux）。卸载不会改动你的聊天记录、账号和其他插件。

## 核心能力

**命名与双层图标**

- **「对象｜目标」结构与多语言跟随**：按最近几轮你表达需求的主要语言决定标题语言，避免被大段英文报错或代码带偏；首轮发送消息时即抢先生成简洁占位标题，抢在原生自动摘要之前。
- **64 枚离线矢量图标 + 无损降级**：内置 32 类 Lucide 风格任务图标（缺陷修复、新功能、重构、性能、测试、数据库、安全、插件/MCP 等）与 32 个常见技术栈品牌图标（TypeScript、Python、Rust、Go、React、Vue、Docker、Redis、SQLite、Git 等）。桌面端通过本机 CDP 无缝显示高清 SVG，无 CDP 端口、离线或 CLI 模式下自动退化为底层 32+ 语义 Emoji。
- **不覆写手工标题**：一旦检测到你在客户端手动改过某条会话的标题，自动锁定该会话，后续不再改动（也可手动 `lock` / `unlock`）。

**三态角标与顶部「待处理」收件箱**

- **自动识别会话尾态**：每轮结束同步判断属于 `✅ 已完成`、`❓ 待确认` 还是 `⏳ 未完成`。在侧边栏左键点击状态胶囊即可一键标为完成或切换待确认，右键弹出三态选择器。
- **顶部「待处理」聚合分组**：把跨项目的 `待确认`、`未完成` 和原生未读 `待查看` 集中置顶，支持按类型筛选、一键「全部已读」以及按项目忽略。点击纯未读条目时会就地保留方便回看，切到其他会话后再自动移出。
- **全区域视觉一致**：侧边栏悬停卡片与 `Ctrl+K` 命令搜索面板同步渲染 SVG 图标并补齐右键/更多操作菜单；统一协调顶部收件箱与下方列表的单轴滚轮滚动，不再出现双滚动条卡顿。

**单项目未读管理与免打扰**

- **1:1 对齐原生按钮**：悬停任意项目标题行（或项目内任意会话行）时，在原生 `⋮` 与 `+` 左侧同步出现「一键已读」与「免打扰开关」，零延迟显隐、同款圆形悬停高亮与上方磨砂气泡。
- **按项目一键清零未读**：仅将目标项目下「非归档、非运行中、当前未读」的顶层会话标为已读，原生蓝点、搜索面板 `Only Unread`、顶部收件箱及任务栏未读数同步清零。
- **两种免打扰模式 + 四重保护边界**：
  - `auto_read`（默认）：后台防抖自动将免打扰项目的新未读标为已读，同时从顶部收件箱屏蔽；
  - `hide_dot`（可选）：仅视觉隐藏蓝点，不改动底层已读时间戳；
  - 默认自动跳过**正在运行中（含活跃子智能体）**、**等待审批确认**以及**你手动点过「标为未读」**的会话；开启免打扰的项目在标题旁保留低调的圆形免打扰徽章，点击即可恢复。

**旧会话批量整理与一键回滚**

- **先看再改，带快照可后悔**：`scan` 纯只读盘点待整理数量 → `batch` 干跑输出改前/改后对照表 → 确认后再跑 `batch --apply` 落盘，并自动备份 SQLite 与 `.pbtxt` 快照；随时可用 `undo` 撤销单条或按批次整批回滚。
- **零 Token 补齐已完成标记**：支持 `attention --backfill-done` 为历史已完成旧会话零模型消耗补齐 `✅` 前缀，也支持可选开启空闲低速 `autoBackfill`。

**多模型切换与主流插件互补共存**

- **三类模型后端自由选**：默认 `agy` CLI 复用本机登录（常驻温热 ACP，零配置开箱即用）；追求 1–2 秒极速或不消耗 Antigravity 额度时，可一键切到任意 **OpenAI 兼容接口**（DeepSeek、Gemini OpenAI 端点、硅基流动、本地 Ollama 等）；也支持本机 `codex` CLI。
- **与热门增强插件和平共存**：专注左侧边栏秩序、标题图标与项目未读，不碰聊天区排版、不抢快捷键、不覆写其他插件节点，实测可与 [`agy-powertools`](https://github.com/WhiteBr1ck/agy-powertools) 等插件同时稳定运行。

## 怎么工作

<p align="center">
  <img src="assets/readme/architecture.svg" width="100%" alt="运行时架构：Antigravity 桌面端通过 PreInvocation 和 Stop Hook 异步入队到本地纯 Node Sidecar；Sidecar 执行命名与状态判定、通过三级写回与 CDP 零冲突热刷新更新界面、维护本地快照与 Token 账本，并在 OpenAI 兼容 API、agy CLI 和 codex CLI 之间路由请求。">
</p>

1. **非阻塞异步触发**：`PreInvocation` 与 `Stop` Hook 入口在约 60ms 内把任务交由本地常驻 Sidecar（或脱离会话的后台进程）并立刻返回 `{}`，不阻塞对话输出，也不占用主会话上下文。
2. **零 React 冲突的界面叠加**：Sidecar 通过本机 `DevToolsActivePort` 挂载轻量桥接脚本，读取原生状态并渲染高清 SVG 图标、顶部「待处理」列表与项目未读控件，不篡改 React 文本节点，也不修改客户端安装文件。
3. **三级写回 + 隐私与防重护栏**：优先走官方本地服务接口与 CDP 秒级热刷，未连接调试端口时自动原子写回 `.pbtxt` 兜底；自动跳过纯确认轮次（「好的」「继续」）与子智能体，内置精准敏感信息过滤（放行 `@types/node` 等 scoped package，拦截邮箱、路径与密钥）。

## 配置与命令

安装后即可在 Antigravity 对话里直接喊插件帮你操作，也可以在终端调用内置 CLI（下文 `$RUN` 为 `~/.gemini/config/plugins/fy1-agy-retitle/skills/fy1-agy-retitle/scripts/run.mjs`）：

```powershell
# 环境诊断与状态查看
node $RUN doctor
node $RUN status
node $RUN usage

# 旧会话盘点、干跑预览、快照执行与撤销
node $RUN scan --limit 50
node $RUN batch --limit 20
node $RUN batch --limit 20 --apply
node $RUN undo
node $RUN undo --batch <batchId>

# 单项目未读查看、一键已读与免打扰开关
node $RUN unread
node $RUN unread --read-project <项目ID或名称>
node $RUN configure --mute-project-unread <项目ID或名称> --project-unread-mode auto_read
node $RUN configure --unmute-project-unread <项目ID或名称>

# 切到 OpenAI 兼容接口（例如 DeepSeek，1-2 秒出结果且不占 Antigravity 额度）
node $RUN configure --provider openai --base-url https://api.deepseek.com/v1 --api-key-env DEEPSEEK_API_KEY --model deepseek-chat
```

<details>
<summary><strong>展开查看完整配置项、CLI 子命令、环境变量与本地文件路径</strong></summary>

### 核心配置项（`config.json`）

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 全局总开关，可通过 `pause` / `resume` 快速启停 |
| `provider` | `"agy"` | 命名模型后端：`agy`（默认零配置）/ `openai`（推荐提速省额）/ `codex` |
| `agy.model` / `agy.transport` | `"gemini-4-hydrogen-low"` / `"auto"` | `agy` 模型与传输模式（`auto` 优先常驻 ACP 并自动回退 `agy -p`） |
| `openai.*` | `gpt-4o-mini` / `OPENAI_API_KEY` | OpenAI 兼容端点、模型与 `apiKeyEnv`（推荐仅填环境变量名，不明文存密钥） |
| `icons.mode` | `"svg_overlay"` | 图标模式：`svg_overlay`（双层高清，推荐）/ `emoji_only` / `svg_only` |
| `earlyNaming` | `true` | 首轮发送即抢跑生成占位标题，抢在原生默认摘要之前 |
| `attention.enabled` / `strictness` | `true` / `"strict"` | 三态状态角标（`✅` / `❓ 待确认` / `⏳ 未完成`）与判定严格度 |
| `sidebarInbox.enabled` / `includeUnread` | `true` / `true` | 侧边栏顶部「待处理」聚合收件箱及是否合并原生未读 |
| `sidebarInbox.sortMode` | `"recent"` | 排序方式：`recent` / `attention_first` / `status_group` |
| `projectUnread.mutedProjects` | `[]` | 已开启未读免打扰的项目列表（优先按稳定 `projectId` 保存，兼容项目名与 `outside-of-project`） |
| `projectUnread.muteMode` | `"auto_read"` | 免打扰策略：`auto_read`（自动静默已读）/ `hide_dot`（仅视觉隐藏蓝点） |
| `projectUnread.respectManualUnread` | `true` | 尊重用户手动点的「标为未读」，避免被自动秒清 |
| `autoBackfill.enabled` / `dailyLimit` | `false` / `20` | 可选空闲低速补齐历史旧会话（默认关闭，需显式开启） |
| `recentTurns` / `maxContextChars` | `5` / `12000` | 每次命名仅摘取最近几轮对话的精简上下文上限 |

### 常用补充命令

| 命令 | 作用 |
| --- | --- |
| `node $RUN rename` / `rename --apply` | 预览或立即重命名当前会话 |
| `node $RUN lock` / `unlock` | 锁定或解锁当前会话，防止后续自动改名 |
| `node $RUN pause` / `resume` | 暂停或恢复全局后台自动命名 |
| `node $RUN icons` | 列出全部 32 类语义图标与 32 个技术栈图标 |
| `node $RUN attention --backfill-done` | 零模型消耗为已完成旧会话补齐 `✅` 前缀 |
| `node $RUN attention --apply --limit 500` | 扫描历史会话末轮回复并标注三态状态 |
| `node $RUN configure --icon-mode <mode>` | 切换 `svg_overlay` / `emoji_only` / `svg_only` |
| `node $RUN configure --sidebar-inbox on\|off` | 开关顶部「待处理」聚合收件箱 |

### 环境变量与本地路径

| 名称 / 路径 | 说明 |
| --- | --- |
| `FY1_AGY_RETITLE_DATA` | 自定义插件数据目录（配置、日志、账本与快照） |
| `FY1_AGY_CDP_PORT_FILE` | 显式指定 `DevToolsActivePort` 文件路径（兼容 `ANTIGRAVITY_CDP_PORT_FILE`） |
| `ANTIGRAVITY_USER_DATA_DIR` | 使用自定义 Antigravity 用户数据目录时指定位置 |
| `~/.gemini/config/plugins/fy1-agy-retitle/` | 插件代码、Hook 与 Sidecar 安装目录 |
| `~/.gemini/antigravity/plugin_data/fy1-agy-retitle/` | 个人配置 `config.json`、运行状态、Token 账本与回滚快照目录 |

</details>

## 不适合的情况

- **完全离线生成新标题**：界面图标、本地未读管理与状态切换完全离线运行，但自动提炼新标题需要联网调用模型（除非你指向本机 Ollama 等本地 OpenAI 兼容服务）。
- **未开启本地调试端口时想要 SVG 图标与顶部收件箱**：如果客户端未启用 `DevToolsActivePort`，侧边栏增强界面会自动降级，但核心后台自动命名与底层 32+ 语义 Emoji 照常工作。
- **只用纯终端 `agy` CLI、不用桌面端**：插件仍可维护底层 Emoji 标题，但侧边栏高清 SVG 覆盖、顶部待处理收件箱与项目悬停未读按钮仅在 Antigravity 2.0 桌面端生效。
- **希望强行覆盖自己手动改过的标题**：检测到手工改名后插件会自动锁定保护，如需重新接管需手动执行 `unlock` 或 `--force`。

## 常见问题

<details>
<summary>怎么让它不消耗 Antigravity 额度、且 1–2 秒就出标题？</summary>

<br>

把模型后端切到任意 OpenAI 兼容接口即可（例如 DeepSeek、硅基流动或本机 Ollama）。以 DeepSeek 为例，先在系统环境变量中设置 `DEEPSEEK_API_KEY`，再执行：

```bash
node $RUN configure --provider openai --base-url https://api.deepseek.com/v1 --api-key-env DEEPSEEK_API_KEY --model deepseek-chat
```

这样每次命名只需不到 1,500 tokens，1–2 秒即可完成热刷，且 API Key 仅通过环境变量读取，不明文写入 `config.json`。

</details>

<details>
<summary>装好后侧边栏只有 Emoji，没有变成高清 SVG 图标或没看到顶部「待处理」？</summary>

<br>

先运行 `node $RUN doctor` 查看 `cdpConnected` 状态。Antigravity 新版本默认需要带 `--remote-debugging-port=0` 启动以生成 `DevToolsActivePort`。如果你同时装了 `agy-powertools` 或在快捷方式里启用了本地调试端口，Sidecar 会在数秒内自动连上并热加载界面，无需重启插件。

</details>

<details>
<summary>可以和 agy-powertools 或 obsidian-prism 一起装吗？</summary>

<br>

可以。Fy1 AGY Retitle 专注左侧边栏的会话标题、图标、待处理聚合与单项目未读控制，所有注入节点独立标记且遵循原生样式变量，实测可与 `agy-powertools` 等插件和平共存。唯一需要注意的是：**不要同时启用其他依赖 `Stop` Hook 改标题的插件**（如 `oil-agy-title`），以免两个插件互相覆盖标题。

</details>

<details>
<summary>历史会话有几百条，批量整理怕把好名字改坏怎么办？</summary>

<br>

放心，批量整理默认是三段式安全流程：
1. `scan` 纯只读统计，不调模型不写盘；
2. `batch --limit 20` 只输出改前/改后预览对照表，同样不写盘；
3. 确认满意后跑 `batch --limit 20 --apply`，写入前会自动跳过已归档、子智能体以及手工改名锁定的会话，并自动生成本地快照；任何时候都能用 `undo --batch <batchId>` 一键整批还原。

</details>

<details>
<summary>开启单项目免打扰后，我手动点「标为未读」的会话也会被清掉吗？</summary>

<br>

默认不会。`projectUnread.respectManualUnread` 默认为 `true`，插件会自动跳过你手动点过「标为未读」的会话，同时也会跳过正在运行中（含活跃子智能体）以及等待确认审批的会话，只静默清理该项目新产生的普通未读。

</details>

## 隐私与数据

- **零遥测、零统计上报**：插件没有任何埋点、遥测或第三方上报逻辑，所有配置、账本与回滚快照均只保存在你的本地数据目录。
- **最小上下文原则**：自动命名时仅摘取最近几轮对话的用户需求与最终回复摘要（默认 5 轮、上限 12,000 字符），不上传完整工程文件；使用默认 `agy` 后端时走本机已登录的 Antigravity 服务，使用 `openai` 后端时仅直连你自己配置的端点。
- **凭据不落盘**：推荐使用 `--api-key-env` 通过环境变量引用密钥，配置输出与日志自动脱敏。

---

## 给开发者

全栈纯 Node.js（ESM，`>= 22.13`），**零第三方运行时与测试依赖**，直接使用内置 `node:test` 与 `node:sqlite`。

| 目录 | 说明 |
| --- | --- |
| `plugin/lib/` | 核心引擎：命名与三态判定、批量整理与回滚账本、CDP 桥接、三模型路由与校验器 |
| `plugin/lib/page-bridge.js` | 挂载到 Antigravity 页面的纯前端桥接层（SVG 图标、顶部收件箱、单项目未读与原生气泡） |
| `plugin/sidecars/retitle/` | 常驻 Sidecar 守护进程（任务队列、CDP 保活与页面动作持久化） |
| `plugin/scripts/` | `PreInvocation` / `Stop` Hook 入口、脱离会话后台 Worker 与管理 CLI |
| `plugin/data/icons.json` | 32 类语义图标 + 32 个技术栈离线矢量路径表 |
| `plugin/skills/fy1-agy-retitle/` | 内置管理 Skill 与跨平台入口脚本 |
| `scripts/` & `install.*` | Windows / macOS / Linux 统一安装与卸载脚本 |
| `tests/` | 纯离线自动化单元测试（不触碰真实用户会话与配置） |

### 本地开发与校验

```bash
git clone https://github.com/Fy1ng/Fy1AgyRetitle.git
cd Fy1AgyRetitle

npm test                          # 运行全部离线单元测试（零第三方依赖）
npm run validate                  # agy plugin validate ./plugin --strict
npm run install:local             # 安装到本机 Antigravity 全局插件目录
```

欢迎提交 [Issue](https://github.com/Fy1ng/Fy1AgyRetitle/issues) 或 PR；反馈界面兼容问题时，建议附上操作系统、Antigravity 版本以及 `node $RUN doctor` 的脱敏输出。

## 致谢、友链与许可

- 「对象｜目标」标题结构、多语言稳定与手工标题保护思路致敬 [oil-oil/oil-agy-title](https://github.com/oil-oil/oil-agy-title)。
- Antigravity 2.0 Sidecar、本机 CDP 桥接与原生组件复用实践参考 [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools) 与 [dancha0fan/agy-title-zh](https://github.com/dancha0fan/agy-title-zh)。
- 友情链接：[LINUX DO](https://linux.do) — 新的理想型社区。
- 本项目基于 [MIT License](LICENSE) 开源。
