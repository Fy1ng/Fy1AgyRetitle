# Agent 自动安装指南 (`Fy1 Agy Retitle`)

本文档面向受用户委托安装 `fy1-agy-retitle` 的 AI Agent（如 Antigravity 桌面端、Claude Code、Codex CLI 等）。请严格遵守以下安全边界与步骤。

## 安全边界

1. **不要强制退出或重启正在运行的 Antigravity 客户端**：结束宿主进程会中断当前对话。完成安装后提示用户自行按需重启即可。
2. **不要修改 Antigravity 客户端本体（`app.asar`）**，也不要删除或修改用户现有的聊天记录、账号凭据和其他已安装插件。
3. **不要覆盖已有个人配置**：覆盖安装会自动保留 `~/.gemini/antigravity/plugin_data/fy1-agy-retitle/config.json` 与历史快照。
4. **冲突提醒（不擅自卸载）**：若检测到用户已安装其他 `Stop` Hook 自动改名插件（如 `oil-agy-title`），仅在最终回复中提醒用户在插件面板停用即可，不要未经同意删除它。

## 安装步骤

1. **获取仓库**（若当前工作目录还不是本仓库，克隆到临时目录或用户指定目录）：

   ```bash
   git clone https://github.com/Fy1ng/Fy1AgyRetitle.git
   cd Fy1AgyRetitle
   ```

2. **执行对应平台的统一安装脚本**（会自动优先使用系统 `node >= 22.13`，缺失时回退到 Antigravity 内置 `agy-node`，零第三方依赖，无需 `npm install`）：

   - **Windows (PowerShell)**：
     ```powershell
     powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
     ```
   - **macOS / Linux**：
     ```bash
     sh ./install.sh
     ```

3. **运行自检确认安装结果**：

   - **Windows (PowerShell)**：
     ```powershell
     node "$env:USERPROFILE\.gemini\config\plugins\fy1-agy-retitle\skills\fy1-agy-retitle\scripts\run.mjs" doctor
     ```
   - **macOS / Linux**：
     ```bash
     node "$HOME/.gemini/config/plugins/fy1-agy-retitle/skills/fy1-agy-retitle/scripts/run.mjs" doctor
     ```

4. **向用户汇报结果**：
   - 告知插件已安装到 `~/.gemini/config/plugins/fy1-agy-retitle`；
   - 汇报 `doctor` 中的运行环境、Sidecar 状态与 CDP 端口检测结果；
   - 若这是首次安装且 Sidecar 尚未加载，提醒用户在当前任务结束后重启一次 Antigravity 即可在侧边栏看到效果。
