<div align="center">

# Antigravity Codex MCP (`antigravity-codex-mcp`)

**让 Google Antigravity（尤其是 Orchestrator 编排模式）无缝调度本机 OpenAI Codex 模型，并自带原生 MCP App 实时可视化监控面板**

[![Python](https://img.shields.io/badge/Python-3.11%2B%20(Zero%20Deps)-3776ab?style=flat-square)](https://www.python.org/)
[![Protocol](https://img.shields.io/badge/MCP-Tools%20%2B%20SEP--1865%20Apps-6366f1?style=flat-square)](https://modelcontextprotocol.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](./LICENSE)

</div>

---

## 为什么需要这个项目？

Google Antigravity 的模型选择器不支持直接添加第三方 OpenAI 兼容端点，而 OpenAI 新版 Codex CLI 也移除了早期 `codex mcp-server` 子命令，改用 `codex app-server` JSON-RPC 协议。

**`antigravity-codex-mcp`** 通过标准 **MCP stdio + MCP Apps（SEP-1865）** 桥接层，让你在 Antigravity 中直接复用本机已登录的 OpenAI Codex：

- **零外部 Python 依赖**：服务端纯 Python 标准库（3.11+，推荐 3.13），预打包单文件前端 UI（`ui/dist/*.html`），拉下来即用。
- **直接复用本机 Codex 登录态**：通过官方 `codex app-server --stdio` 协议运行，默认剥离 `OPENAI_API_KEY` / `CODEX_API_KEY`，直接走 `~/.codex` ChatGPT 订阅会话（也支持通过 `CODEX_ALLOW_API_KEY=1` 切换为 API Key）。
- **自动发现 Windows / PATH 上的 Codex 可执行文件**：支持 `CODEX_BIN`、从 `~/.codex/config.toml` 解析 Windows Store 版路径、`Get-AppxPackage OpenAI.Codex`、`~/.codex/.sandbox-bin/codex.exe` 与 `PATH`，不再因为桌面端自动更新导致路径失效。
- **专为 Orchestrator 编排模式打造**：
  - 支持同步读写（`codex_run_task`）、异步后台任务（`codex_start_task` / `codex_task_status` / `codex_cancel_task`）、只读二审/问答（`codex_ask`）以及 `thread_id` 多轮返工复用。
  - 每次返回都会显式标出实际使用的 **`model`**、**`reasoning_effort`**、**`sandbox`**、**`token_usage`**、**`changed_files`** 与 **`diff_stat`**。
- **双端实时可视化（深浅主题自适应）**：每次调用在对话内渲染实时卡片，同时提供全局 **Codex Monitor** 监控面板。

---

## 界面预览与详细说明

### 1. Codex Monitor 监控面板（Dark 深色主题）

![Codex Monitor Dark](./docs/images/dashboard-dark.png)

可通过 Antigravity **右侧辅助面板 `+` 菜单**、**左侧边栏** 或调用 `codex_open_monitor` 打开，面板内部通过 `app`-only 工具 `codex_get_telemetry` 自动轮询（在途任务每 2.5s 刷新、空闲每 8s 刷新），**不额外消耗主模型 Token**：

| 区域 | 说明 |
| :--- | :--- |
| **顶部状态栏** | 显示当前运行状态（`RUNNING (N)` / `READY`）、本机默认模型与推理等级（如 `default: gpt-6.2-sol / low`），以及手动 `Refresh` 与 `Clear History` 操作按钮。 |
| **Live In-Flight Codex Calls** | 仅在有调用执行中时展示：实时显示正在调用的工具名、实际模型（如 `gpt-6.2-astra`）、推理等级（`high`）、沙箱模式、工作目录、Prompt 摘要、阶段进度及实时计时器；异步任务支持一键 `Cancel`。 |
| **KPI 概览卡片（4 栏）** | 汇总展示 **今日 / 累计调用次数**、**总 Token 消耗与缓存命中率**、**成功率与平均耗时**、**最常使用的 Codex 模型**。 |
| **Model Distribution** | 横向柱状图展示各个 Codex 模型（如 `gpt-6.2-sol`、`gpt-6.2-astra`、`gpt-6.1-sol`）的调用次数占比、Token 消耗及各推理等级（`low` / `medium` / `high` / `xhigh`）分布。 |
| **Call History Timeline** | 支持按 `All` / `Task` / `Ask` / `Failed` 快速筛选历史调用；每行展示时间、状态、工具类型、精确模型与推理等级、改动文件数、Token 与耗时，点击任意行可展开查看 Prompt、Diff 统计、输出摘要和 `thread_id`。 |

---

### 2. 对话内实时调用卡片（Inline Call Card）

![Codex Call Card Dark](./docs/images/card-dark.png)

每次模型调用 `codex_ask`、`codex_run_task`、`codex_start_task` 或 `codex_task_status` 时，都会在当前对话步骤内直接渲染该卡片：

- **执行中状态**：显示棱镜流光顶条与 `RUNNING` 脉冲状态、目标模型/推理等级、工作目录和实时毫秒/秒计时器，让你在执行过程中即可确认当前是否调用了 Codex 以及所用模型。
- **完成后状态**：
  - 顶部徽章直观标出最终解析的 **`model`**（如 `gpt-6.2-sol`）、**`reasoning_effort`**（如 `medium`）、**`sandbox`**（`workspace-write` / `readOnly`）以及总耗时。
  - **Token Vial 进度条**：分段可视化 Cached Input（青色）、Uncached Input（靛蓝）与 Output（翠绿）占比。
  - **改动文件 Chips**：自动对比任务前后 `git status --porcelain`，直接列出被新增/修改的文件路径（`M` / `A`）。
  - **Details 折叠区**：展开可查看完整 `thread_id`、`git diff --stat` 与 Codex 输出摘要。

---

### 3. Codex Monitor 监控面板（Light 浅色主题自适应）

![Codex Monitor Light](./docs/images/dashboard-light.png)

卡片与监控面板均接入 `@modelcontextprotocol/ext-apps` 宿主主题上下文（`applyDocumentTheme` + `applyHostStyleVariables`），会随 Antigravity 的深色 / 浅色主题实时切换，无需额外配置。

---

## 架构与 Orchestrator 工作流

```mermaid
flowchart LR
    subgraph AGY["Google Antigravity (Orchestrator)"]
        P["Planner (强推理规划)<br/>读取 codex-orchestrator Rule"]
        E["Executor (轻量执行/验收)<br/>遵循 codex-orchestration Skill"]
        UI["MCP Apps Host<br/>行内卡片 + Codex Monitor"]
    end

    subgraph MCP["antigravity-codex-mcp (run_server.py)"]
        SRV["JSON-RPC 2.0 MCP Server<br/>Tools + ui:// Resources"]
        TEL["TelemetryStore<br/>实时在途 + JSONL 历史"]
        CLI["CodexAppServerClient<br/>常驻进程 + Git 变更审计"]
    end

    CODEX["本机 codex.exe app-server --stdio<br/>(复用 ~/.codex 登录态与模型列表)"]

    P -->|"拆解并标记派发给 Codex 的步骤"| E
    E <-->|"MCP stdio"| SRV
    SRV <--> UI
    SRV <--> CLI
    CLI <--> TEL
    CLI <-->|"Codex JSON-RPC"| CODEX
```

- **职责划分建议**：
  - **Antigravity Executor 直接处理**：1~2 个文件小改动、配置微调，或依赖 IDEA Debug、Chrome DevTools、数据库、K8s 日志等 Antigravity 专属工具链的任务。
  - **自主委派本机 Codex（`codex_run_task`）**：多文件实现、复杂算法/并发逻辑、大型重构、批量单测生成（在当前 `cwd` 串行执行 `workspace-write`，完成后由 Executor 核验 `changed_files` 并运行测试）。
  - **自主委派本机 Codex（`codex_ask`）**：架构方案二审、疑难 Bug 根因交叉诊断、独立代码评审。

---

## 快速开始

### 1. 前置条件

- Python **3.11+**（推荐 Python 3.13，无需 `pip install` 任何第三方包）
- 本机已安装并登录 OpenAI Codex（桌面版或 CLI 均可，确认 `codex login` 状态正常，存在 `~/.codex` 登录态）

### 2. 克隆仓库并注册 MCP

```powershell
git clone https://github.com/poliucode/antigravity-codex-mcp.git
```

打开你的 Antigravity 全局 MCP 配置文件 `~/.gemini/config/mcp_config.json`，参考 [examples/mcp_config.json](./examples/mcp_config.json) 添加 `"codex"` 服务（将路径替换为实际克隆路径）：

```json
{
  "mcpServers": {
    "codex": {
      "command": "python",
      "args": [
        "C:/path/to/antigravity-codex-mcp/run_server.py"
      ],
      "enabled": true,
      "tools": {
        "codex_list_models": { "approval_mode": "approve" },
        "codex_ask": { "approval_mode": "approve" },
        "codex_run_task": { "approval_mode": "approve" },
        "codex_start_task": { "approval_mode": "approve" },
        "codex_task_status": { "approval_mode": "approve" },
        "codex_cancel_task": { "approval_mode": "approve" },
        "codex_manage_threads": { "approval_mode": "approve" },
        "codex_open_monitor": { "approval_mode": "approve" },
        "codex_get_telemetry": { "approval_mode": "approve" },
        "codex_clear_telemetry": { "approval_mode": "approve" }
      }
    }
  }
}
```

### 3. 开启 Orchestrator 自主分派（推荐）

将仓库自带的规则与 Skill 模板复制到你的 Antigravity 全局配置目录：

- Rule：[examples/rules/codex-orchestrator.md](./examples/rules/codex-orchestrator.md) → `~/.gemini/config/rules/codex-orchestrator.md`
- Skill：[examples/skills/codex-orchestration/SKILL.md](./examples/skills/codex-orchestration/SKILL.md) → `~/.gemini/config/skills/codex-orchestration/SKILL.md`

重启（或刷新）Antigravity MCP Servers 后即可生效。

---

## MCP 工具与资源一览

| 名称 | 类型 | 可见性 | 说明 |
| :--- | :--- | :--- | :--- |
| `codex_list_models` | 只读查询 | Model | 列出本机 Codex 可用模型、推理等级与默认配置 |
| `codex_ask` | 只读问答 | Model + Card UI | 只读技术咨询、二审、根因分析与代码评审 |
| `codex_run_task` | 同步任务 | Model + Card UI | 在指定 `cwd` 串行执行编码任务，返回 `changed_files` 与 `diff_stat` |
| `codex_start_task` | 异步任务 | Model + Card UI | 后台启动长耗时任务并立即返回 `job_id` |
| `codex_task_status` | 状态查询 | Model + Card UI | 查询异步任务当前进度、模型与最终结果 |
| `codex_cancel_task` | 任务控制 | Model + App | 中断运行中的异步任务 |
| `codex_manage_threads` | 会话管理 | Model | 查看活跃 `thread_id`、关闭或重置 `app-server` 进程 |
| `codex_open_monitor` | Dashboard | Model + Aux/Sidebar | 打开 Codex Monitor 监控面板 |
| `codex_get_telemetry` | 数据拉取 | App-only | 供监控面板轮询实时在途调用、统计与历史记录 |
| `codex_clear_telemetry` | 数据清理 | App-only | 清空本地持久化遥测记录 |

UI 资源：
- `ui://codex/card.html`（`text/html;profile=mcp-app`）
- `ui://codex/dashboard.html`（`text/html;profile=mcp-app`）

---

## 环境变量说明

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `CODEX_BIN` | 自动探测 | 显式指定 `codex.exe`（或 `codex`）可执行文件路径 |
| `CODEX_ALLOW_API_KEY` | 未开启 | 设为 `1` / `true` 时保留 `OPENAI_API_KEY` / `CODEX_API_KEY` 走 API Key 计费，不再强制校验 ChatGPT 订阅登录态 |
| `CODEX_TELEMETRY_FILE` | `~/.gemini/config/codex-mcp-telemetry.jsonl` | 自定义调用遥测历史文件路径 |

---

## 二次开发与 UI 重新构建

仓库已经内置编译好的 `ui/dist/card.html` 与 `ui/dist/dashboard.html`，普通使用无需 Node.js。若修改了 `ui/src/` 下的 TypeScript UI 源码，请执行：

```powershell
cd ui
npm install
npm run build
```

运行单元测试与端到端冒烟测试：

```powershell
python -m unittest discover -s tests -v
python tests/smoke_test.py
```

---

## 隐私与账号使用提示

- 本项目通过官方本地 `codex app-server --stdio` 进程与本机 Codex 通信，**不会**提取或上传你的账号凭证，遥测历史仅保存在本机 JSONL 文件中。
- 如需高频自动化或无人值守批量执行，建议设置 `CODEX_ALLOW_API_KEY=1` 并使用官方 API Key，避免触及消费级订阅的异常频率风控。
