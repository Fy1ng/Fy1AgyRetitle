---
name: fy1-agy-retitle
description: 管理 Antigravity 2.0 桌面端会话的后台自动命名、双层图标（语义 Emoji + 侧边栏 SVG 矢量覆盖）、旧会话批量整理与撤销回滚、多模型后端与用量统计。当用户明确要求管理 Antigravity 会话标题、批量整理历史会话或配置 Fy1 AGY Retitle 插件时使用；不用于文章标题、视频标题或文件重命名，也不在普通对话结束时由主 Agent 主动调用。
license: MIT
compatibility: Antigravity 2.0 桌面端（Windows / macOS / Linux）；需要 Node.js >= 22.13（或 Antigravity 自带 agy-node）。
metadata:
  version: "0.1.0"
---

# Fy1 AGY Retitle

管理 Antigravity 2.0 桌面端的会话自动命名与双层图标插件。每轮对话的自动命名由插件根目录 `Stop` Hook + 常驻 `retitle` Sidecar 在后台静默完成，不占用主对话轮次。

## 定位入口

执行本 Skill 内的 `scripts/run.mjs`（自动定位插件根目录的 `scripts/cli.mjs`）。下文 `<入口>` 代表 `scripts/run.mjs` 的绝对路径。默认会话 ID 自动读取 `$ANTIGRAVITY_CONVERSATION_ID`。

## 常用操作

- **检查环境、Sidecar、CDP 与模型后端**：
  `node "<入口>" doctor`
- **查看状态、最近日志与 Sidecar 心跳**：
  `node "<入口>" status`
- **扫描历史未规范会话（纯只读，不调模型）**：
  `node "<入口>" scan --limit 50`
- **预览批量整理历史旧会话（不写入）**：
  `node "<入口>" batch --limit 20`
- **执行批量整理历史旧会话（自动创建备份快照，仅在用户确认后执行）**：
  `node "<入口>" batch --limit 20 --apply`
- **三态状态前缀与侧边栏一键切换（`✅ 已完成` / `❓ 待确认` / `⏳ 未完成`）**：
  - 侧边栏直接点击状态胶囊：左键将 `待确认`/`未完成` 一键标为完成 `✓`（或将 `✓` 反向标为 `待确认`）；右键弹出三态选择器
  - 侧边栏顶部「待处理」置顶分组：自动汇总跨项目 `待确认`、`未完成` 与原生未读 `待查看` 会话，支持 `全部 / 待确认 / 未完成 / 待查看` 筛选、左键胶囊一键标完成/标已读、右键忽略/恢复指定项目未读；配置命令：`node "<入口>" configure --sidebar-inbox on|off --include-unread on|off --inbox-sort attention_first|recent|status_group --ignore-unread-project <项目名>`
  - **单项目未读管理与免打扰**：在侧边栏各项目标题行（含未分组会话）悬停即可一键将该项目的未读会话全部标为已读（同步清零原生蓝点、搜索 `Only Unread`、顶部收件箱与任务栏未读数），或开关该项目未读免打扰（支持 `auto_read` 自动静默已读与 `hide_dot` 仅隐藏蓝点两种模式，默认尊重手动「标为未读」且跳过运行中/待确认会话）；命令行：`node "<入口>" unread [--list] [--read-project <项目ID或名称>]`、`node "<入口>" configure --mute-project-unread <项目ID或名称> --unmute-project-unread <项目ID或名称> --project-unread-mode auto_read|hide_dot --respect-manual-unread on|off`
  - 扫描历史最后一条回复：`node "<入口>" attention --apply --limit 500 --concurrency 4`
  - 零 Token 为已完成旧会话补齐 `✅` 前缀：`node "<入口>" attention --backfill-done`
  - 手动标记完成 / 设置状态 / 清除全部：`node "<入口>" attention --done <会话ID>`、`attention --set <会话ID> <done|awaiting_confirmation|incomplete|none>`、`attention --clear-all [--strip]`
  - 开关或调整严格度 / 首轮抢跑占位：`node "<入口>" configure --attention on|off --attention-strictness strict|relaxed --early-naming on|off`
- **撤销最近一次或指定会话/批次的改名**：
  `node "<入口>" undo`
  `node "<入口>" undo <会话ID>`
  `node "<入口>" undo --batch <batchId>`
- **预览或立即重命名当前会话**：
  `node "<入口>" rename`
  `node "<入口>" rename --apply`
- **锁定 / 解锁当前会话标题**：
  `node "<入口>" lock` / `node "<入口>" unlock`
- **暂停 / 恢复全局自动命名**：
  `node "<入口>" pause` / `node "<入口>" resume`
- **查看图标目录与切换图标模式（`svg_overlay` / `emoji_only` / `svg_only`）**：
  `node "<入口>" icons`
  `node "<入口>" configure --icon-mode svg_overlay`
- **切换命名模型后端**：
  - 切到 OpenAI 兼容 API（如 DeepSeek / 本地 Ollama，1~2s 极速）：
    `node "<入口>" configure --provider openai --base-url https://api.deepseek.com/v1 --api-key-env DEEPSEEK_API_KEY --model deepseek-chat`
  - 切回 `agy` CLI（默认 `gemini-4-hydrogen-low`，Sidecar 与批量任务默认启用常驻温热 `acp` 提速并自动降级 `agy -p`）：
    `node "<入口>" configure --provider agy --model gemini-4-hydrogen-low --agy-transport auto`
- **查看用量统计**：
  `node "<入口>" usage`

## 安全与交互约束

- 执行 `batch --apply` 前，先运行 `scan` 或 `batch`（不带 `--apply`）向用户展示待处理数量或预览对照表，获得确认后再写盘。
- 若返回 `locked` / `manual_title`，绝不擅自覆盖用户手工标题，仅在用户明确要求覆盖时执行 `unlock` 或 `--force`。
- 若本机同时启用了其他自动改名插件（如 `oil-agy-title`），提醒用户在 Customizations 中停用冲突插件。
