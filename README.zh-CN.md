<div align="center">

# Antigravity Codex MCP (`antigravity-codex-mcp`)

**让 Google Antigravity（尤其是 Orchestrator 编排模式）无缝调度本机官方 OpenAI Codex 模型，内置 Frosted Graphite 极简监控面板与中英文实时切换**

[English](./README.md) · **简体中文**

[![CI](https://github.com/poliucode/antigravity-codex-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/poliucode/antigravity-codex-mcp/actions/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.11%2B%20(Zero%20Deps)-3776ab?style=flat-square)](https://www.python.org/)
[![Protocol](https://img.shields.io/badge/Protocol-Official%20codex%20app--server-10b981?style=flat-square)](https://openai.com/codex/)
[![MCP Apps](https://img.shields.io/badge/MCP-Tools%20%2B%20SEP--1865%20Apps-6366f1?style=flat-square)](https://modelcontextprotocol.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](./LICENSE)

</div>

---

## 官方协议直连 · 无风控与封号风险说明

> [!IMPORTANT]
> **本项目 100% 基于 OpenAI 官方本地客户端与官方 `codex app-server --stdio` 协议运行，绝非逆向网页版、抓包 Cookie、劫持 OAuth 或第三方中转反代。**

为什么没有非官方接入导致的封号/风控风险？

1. **纯官方二进制与官方协议**：服务端直接拉起你本机安装的 OpenAI 官方 Codex 可执行文件执行 `codex app-server --stdio`——这是 OpenAI 官方 Codex 桌面端与官方 IDE 插件自身使用的标准本地 JSON-RPC 接口。
2. **零凭证接触**：代码**不会**读取、解析或上传 `~/.codex` 中的任何 Cookie、Session 或 Token；所有登录与鉴权完全交由 OpenAI 官方客户端自身维护。
3. **零外部网络请求、零第三方中转**：本 MCP 服务本身不发起任何对外 HTTP 请求，不伪造请求头，也不经过任何中转服务器；网络通信 100% 由官方 `codex` 进程直连 OpenAI 官方服务，**与你在终端中正常使用官方 `codex` 完全等价**。
4. **遥测数据仅存本机**：所有调用统计仅保存在本机 `~/.gemini/config/codex-mcp-telemetry.jsonl`，不上传任何第三方。

| 安全维度 | 本项目 (`antigravity-codex-mcp`) | 常见非官方反代 / Cookie 逆向工具 |
| :--- | :--- | :--- |
| **底层协议** | OpenAI 官方 `codex app-server --stdio` | 逆向网页接口 / 非公开私有 API |
| **凭证处理** | 不接触任何凭证，完全由官方 CLI 管理 | 提取并转发 ChatGPT Cookie / OAuth Token |
| **网络链路** | 本机官方 `codex` 进程直连 OpenAI | 经由第三方代理服务器 / 共享号池 |
| **遥测隐私** | 仅存本机 JSONL 文件，零外传 | 常在远程中转端留存请求日志 |
| **账号安全性** | **无非官方接入封号/风控风险**（遵循官方正常配额） | 高风控，极易触发异常风控或封号 |

> 提示：正常开发使用完全遵循 OpenAI 官方 ChatGPT 订阅配额，无封号风险；如果你有超高频自动化批处理需求，希望使用更高的按量配额上限，可设置环境变量 `CODEX_ALLOW_API_KEY=1` 切换为官方 API Key 计费模式。

---

## 核心特性（v2.0）

- **零外部 Python 依赖**：纯 Python 3.11+ 标准库模块化包（`codex_mcp/`），预打包单文件前端 UI（`ui/dist/*.html`），拉取即用，普通使用无需 `pip install` 或 Node.js。
- **Frosted Graphite 简洁高级 UI（v2.0）+ 中英文实时切换**：
  - 柔和圆角与冷灰蓝中性色调，无缝自适应 Antigravity 深色 / 浅色宿主主题；
  - 基于 CSS Container Queries 自动适配 **Antigravity 窄侧栏（`< 560px`）** 与 **宽屏 Bento 双栏视图**；
  - 卡片与监控面板均内置一键 **`中文 / EN`** 实时切换；
  - 面板内置 **Official Protocol Health（官方协议健康卡）**，直观展示 `codex app-server --stdio`、认证模式与零代理状态。
- **专为 Orchestrator 编排打造**：
  - 支持同步读写（`codex_run_task`）、异步后台任务（`codex_start_task` / `codex_task_status` / `codex_cancel_task`）、只读二审/问答（`codex_ask`）与 `thread_id` 多轮返工复用；
  - 每次返回明确展示实际使用的 **`model`**、**`reasoning_effort`**、**`sandbox`**、**`token_usage`**、**`changed_files`** 与 **`diff_stat`**。
- **生产级工程健壮性**：非阻塞 MCP stdio 工作池、单 `thread_id` 串行锁、60 行 `stderr` 环形日志缓冲、带内存缓存的 2,000 条 JSONL 遥测存储、脏工作区 Git 指纹变更审计，以及 `--doctor` 一键环境自检。

---

## 快速开始

### 1. 前置条件
- Python **3.11+**（推荐 Python 3.13，无需安装第三方包）
- 本机已安装并登录 **OpenAI 官方 Codex**（桌面版或 CLI 均可，确认 `codex login` 状态正常）

### 2. 克隆仓库并注册 MCP

```powershell
git clone https://github.com/poliucode/antigravity-codex-mcp.git
```

打开 Antigravity 全局 MCP 配置文件 `~/.gemini/config/mcp_config.json`，参考 [examples/mcp_config.json](./examples/mcp_config.json) 添加 `"codex"` 服务：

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
        "codex_clear_telemetry": { "approval_mode": "approve" },
        "codex_app_health": { "approval_mode": "approve" },
        "codex_app_models": { "approval_mode": "approve" },
        "codex_app_threads": { "approval_mode": "approve" }
      }
    }
  }
}
```

运行环境自检：

```powershell
python run_server.py --doctor
```

### 3. 开启 Orchestrator 自主分派（推荐）
将仓库自带的规则与 Skill 复制到你的 Antigravity 全局配置目录：
- Rule：[examples/rules/codex-orchestrator.md](./examples/rules/codex-orchestrator.md) → `~/.gemini/config/rules/codex-orchestrator.md`
- Skill：[examples/skills/codex-orchestration/SKILL.md](./examples/skills/codex-orchestration/SKILL.md) → `~/.gemini/config/skills/codex-orchestration/SKILL.md`

---

## MCP 工具与资源一览

| 名称 | 类型 | 可见性 | 说明 |
| :--- | :--- | :--- | :--- |
| `codex_list_models` | 只读查询 | Model | 列出本机官方 Codex 可用模型、推理等级与默认配置 |
| `codex_ask` | 只读问答 | Model | 只读技术咨询、架构二审、根因分析与代码评审（聊天内零卡片干扰） |
| `codex_run_task` | 同步任务 | Model | 在指定 `cwd` 串行执行编码任务，返回精简 JSON、`changed_files` 与 `diff_stat` |
| `codex_start_task` | 异步任务 | Model | 后台启动长耗时任务并立即返回 `job_id` |
| `codex_task_status` | 状态查询 | Model | 查询异步任务实时进度、模型、耗时与最终结果 |
| `codex_cancel_task` | 任务控制 | Model + App | 中断运行中的异步任务 |
| `codex_manage_threads` | 会话管理 | Model | 查看活跃 `thread_id`、关闭或重置 `app-server` 进程 |
| `codex_open_monitor` | Dashboard | Model + 右侧面板 | 在右侧辅助面板打开带 **3D 连线粒子球** 的 Frosted Graphite 监控台（中英切换） |
| `codex_get_telemetry` | 数据拉取 | App-only | 供面板轮询实时在途调用、7 天趋势、统计与历史（零主模型 Token） |
| `codex_clear_telemetry` | 数据清理 | App-only | 清空本地持久化遥测记录 |
| `codex_app_health` | 健康诊断 | App-only | 供面板展示官方协议直连状态、认证模式、二进制路径与 UI 产物健康度 |
| `codex_app_models` | 模型列表 | App-only | 供 `系统与线程` 面板读取本机 Codex 模型矩阵 |
| `codex_app_threads` | 线程管控 | App-only | 供 `系统与线程` 面板列出、关闭或重置 `app-server` 线程 |

---

## 环境变量说明

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `CODEX_BIN` | 自动探测 | 显式指定官方 `codex.exe`（或 `codex`）可执行文件路径 |
| `CODEX_ALLOW_API_KEY` | 未开启 | 设为 `1` / `true` 时使用官方 `OPENAI_API_KEY` / `CODEX_API_KEY` 按量计费 |
| `CODEX_TELEMETRY_FILE` | `~/.gemini/config/codex-mcp-telemetry.jsonl` | 自定义本机遥测历史文件路径 |

---

## 二次开发与测试

```powershell
# 运行 Python 单元测试（零依赖）
python -m unittest discover -s tests -v

# 修改 ui/src/ 后重新打包单文件 UI
cd ui && npm install && npm run build
```

版本变更记录请参见 [CHANGELOG.md](./CHANGELOG.md)。
