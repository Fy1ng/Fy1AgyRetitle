<p align="center">
  <img src="assets/readme/hero.svg" width="100%" alt="Fy1 AGY Retitle: Sidebar organizer and per-project unread manager for Antigravity 2.0 Desktop.">
</p>

<p align="center">
  A zero-dependency native sidebar companion for <strong>Antigravity 2.0 Desktop</strong>:<br>
  background auto-retitling with 64 offline vector icons, a cross-project Pending Inbox, and 1:1 native per-project unread controls.
</p>

<p align="center">
  <a href="https://github.com/Fy1ng/Fy1AgyRetitle/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Fy1ng/Fy1AgyRetitle/ci.yml?branch=main&style=flat-square&label=CI&labelColor=18181b" alt="CI Status"></a>
  <img src="https://img.shields.io/badge/Antigravity-2.0%20Desktop-3b82f6?style=flat-square&labelColor=18181b" alt="Antigravity 2.0 Desktop">
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-10b981?style=flat-square&labelColor=18181b" alt="Node.js >= 22.13">
  <img src="https://img.shields.io/badge/Runtime%20Deps-0-60a5fa?style=flat-square&labelColor=18181b" alt="Zero Runtime Dependencies">
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-475569?style=flat-square&labelColor=18181b" alt="Windows | macOS | Linux">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-f4f4f6?style=flat-square&labelColor=18181b" alt="MIT License"></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> | <strong>English</strong>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#how-it-works">How It Works</a> ·
  <a href="#cli-and-configuration">CLI &amp; Configuration</a> ·
  <a href="#privacy-and-limits">Privacy &amp; Limits</a> ·
  <a href="#development">Development</a>
</p>

> Runs through Antigravity's native Hooks and local debug bridge without patching `app.asar` or opening external web windows. Coexists cleanly with [`agy-powertools`](https://github.com/WhiteBr1ck/agy-powertools) and [`obsidian-prism`](https://github.com/RMvdesi/obsidian-prism).
>
> <sub>Independent open-source project; not affiliated with or endorsed by Google LLC.</sub>

<p align="center">
  <img src="assets/readme/before-after.svg" width="100%" alt="Before and after comparison showing noisy default sidebar titles vs Fy1 AGY Retitle with Pending Inbox, vector icons, structured titles, and per-project read/mute buttons.">
</p>

## Why Fy1 AGY Retitle

When you juggle a dozen parallel Antigravity conversations, the default sidebar quickly turns into noise: titles only generate once on turn one, pure text rows look identical, conversations waiting on your confirmation get buried, and automated/high-frequency projects keep spawning unread blue dots with no way to mark a project read or mute it.

Fy1 AGY Retitle restores native-feeling order to the sidebar without reskinning the client:

- **Auto-retitling + 64 dual-layer icons**: Maintains concise `Subject｜Goal` titles in your conversation's language, paired with 32 Lucide task icons + 32 tech-stack vector icons. Falls back cleanly to 32+ semantic emojis when offline or in CLI mode.
- **Tri-state status pills + top Pending Inbox**: Automatically classifies turns as `Done`, `Awaiting Confirmation`, or `Incomplete`, surfaces them alongside native unread chats at the top of the sidebar, and syncs icons/menus into hover cards and the `Ctrl+K` palette.
- **Per-project Mark Read & Unread Mute**: Hover any project header (or any row inside it) to mark that project's unread chats read in one click or mute noisy projects—styled 1:1 with Antigravity's native `⋮` and `+` buttons and glass tooltips.

## Quick Start

Requires **Antigravity 2.0 Desktop** (Windows / macOS / Linux). Uses your system **Node.js >= 22.13** or falls back automatically to Antigravity's bundled `agy-node`—no `npm install` or admin privileges required.

### Option 1: Ask Your Agent to Install (Recommended)

Paste this prompt to Antigravity or any local coding agent:

> Please install Fy1 AGY Retitle from https://github.com/Fy1ng/Fy1AgyRetitle. Read README.md and docs/INSTALL_AGENT.md first, run the bundled install script using existing Node.js or Antigravity's bundled agy-node, keep all existing plugins, settings, and chats intact, and do not force-quit the running client. Run `doctor` afterward and tell me the result.

### Option 2: Command Line

**Windows (PowerShell)**:

```powershell
git clone https://github.com/Fy1ng/Fy1AgyRetitle.git
cd Fy1AgyRetitle
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

**macOS / Linux**:

```bash
git clone https://github.com/Fy1ng/Fy1AgyRetitle.git
cd Fy1AgyRetitle
sh ./install.sh
# Or directly via Antigravity CLI:
agy plugin install ./plugin
```

> If you previously enabled another `Stop`-hook retitling plugin (such as `oil-agy-title`), disable it in Antigravity's Plugins panel to avoid concurrent title rewrites.

**Uninstall**: run `uninstall.ps1` (Windows) or `sh ./uninstall.sh` (macOS / Linux). Your chats, accounts, and other plugins remain untouched.

## Highlights

- **Zero-React-conflict live refresh**: Three-tier writeback (`ConversationService` RPC → local CDP instant annotation sync → atomic `.pbtxt` + SQLite fallback) updates the sidebar in seconds without mutating React text nodes.
- **Per-project unread safety boundaries**: Supports `auto_read` (debounced background silence) and `hide_dot` (visual-only) mute modes while protecting running chats (including active subagents), conversations awaiting confirmation, and chats you manually marked as unread (`respectManualUnread: true`).
- **Safe batch cleanup with snapshots & undo**: Read-only `scan` → dry-run preview `batch` → snapshot-backed `batch --apply` → single or whole-batch `undo`. Manually edited titles are automatically locked against overwrites.
- **Pluggable LLM backends**:
  - `agy` CLI (default, zero-config, warm ACP transport with `agy -p` fallback);
  - `openai` compatible endpoints (recommended for 1–2s speed & zero Antigravity quota spend: DeepSeek, Gemini OpenAI endpoint, local Ollama, etc., with `${ENV_VAR}` key indirection);
  - `codex` CLI (optional).

## How It Works

<p align="center">
  <img src="assets/readme/architecture.svg" width="100%" alt="Runtime architecture connecting Antigravity hooks and sidebar UI to the zero-dependency Node.js Sidecar and pluggable LLM backends.">
</p>

## CLI and Configuration

Run via the bundled entry script (`$RUN` = `~/.gemini/config/plugins/fy1-agy-retitle/skills/fy1-agy-retitle/scripts/run.mjs`):

```bash
node "$RUN" doctor                              # Check environment, Sidecar, CDP & backend
node "$RUN" status                              # Inspect config, heartbeat & recent events
node "$RUN" scan --limit 50                     # Read-only scan of unnormalized history
node "$RUN" batch --limit 20                    # Dry-run preview (no writes)
node "$RUN" batch --limit 20 --apply            # Apply with automatic backup snapshot
node "$RUN" undo --batch <batchId>              # Roll back an entire batch
node "$RUN" unread                              # List per-project unread & mute status
node "$RUN" unread --read-project <idOrName>    # Mark one project's unread chats as read
node "$RUN" configure --mute-project-unread <idOrName> --project-unread-mode auto_read
node "$RUN" configure --provider openai --base-url https://api.deepseek.com/v1 --api-key-env DEEPSEEK_API_KEY --model deepseek-chat
```

For the full configuration table, environment variables, and FAQ, see [README.md](README.md#配置与命令).

## Privacy and Limits

- **No telemetry**: All settings, token ledgers, and undo snapshots stay locally under `~/.gemini/antigravity/plugin_data/fy1-agy-retitle/`.
- **Minimal context**: Only recent user/assistant summaries (default 5 turns, capped at 12,000 chars) are sent to your chosen backend; API keys are referenced by env var name instead of plaintext.
- **Graceful degradation**: If Antigravity runs without a local `DevToolsActivePort`, SVG overlays and sidebar widgets step back cleanly while background naming and semantic emoji titles continue working.

## Development

Pure Node.js ESM (`>= 22.13`) with zero third-party runtime or test dependencies:

```bash
npm test
npm run validate
```

## Credits & License

- Title structure (`Subject｜Goal`), language stability, and manual title locking inspired by [oil-oil/oil-agy-title](https://github.com/oil-oil/oil-agy-title).
- Antigravity 2.0 Sidecar, local CDP bridging, and native UI reuse informed by [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools) and [dancha0fan/agy-title-zh](https://github.com/dancha0fan/agy-title-zh).
- Community link: [LINUX DO](https://linux.do).
- Licensed under the [MIT License](LICENSE).
