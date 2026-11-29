import { App } from "@modelcontextprotocol/ext-apps";
import {
  applyThemeFromContext,
  bindThemeLifecycle,
  escapeHtml,
  extractStructuredPayload,
  formatDuration,
  formatTokens,
  PRISM_BASE_CSS,
  shortCwd,
  type TelemetryRecord,
  type TelemetrySnapshot,
} from "./shared.js";

const DASHBOARD_CSS = `
${PRISM_BASE_CSS}

body {
  padding: 12px;
}

.dash {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 1120px;
  margin: 0 auto;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  flex-wrap: wrap;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.brand-title {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.01em;
}

.actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.btn {
  border: 1px solid var(--prism-border);
  background: var(--prism-surface-muted);
  color: var(--prism-text);
  border-radius: 8px;
  padding: 5px 10px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  font-family: var(--prism-font);
}

.btn:hover {
  border-color: var(--prism-accent-info);
}

.btn-danger:hover {
  border-color: var(--prism-accent-err);
  color: var(--prism-accent-err);
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 10px;
}

.kpi-card {
  padding: 11px 13px;
}

.kpi-label {
  font-size: 11px;
  color: var(--prism-text-subtle);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.kpi-value {
  font-size: 20px;
  font-weight: 700;
  margin-top: 3px;
  font-family: var(--prism-mono);
}

.kpi-sub {
  font-size: 11px;
  color: var(--prism-text-muted);
  margin-top: 3px;
}

.section {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.section-title {
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.active-item {
  padding: 10px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--prism-accent-warn) 35%, var(--prism-border));
  background: color-mix(in srgb, var(--prism-accent-warn) 7%, var(--prism-surface-muted));
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.active-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.model-row {
  display: grid;
  grid-template-columns: minmax(120px, 180px) 1fr auto;
  align-items: center;
  gap: 10px;
}

.bar-track {
  height: 8px;
  border-radius: 999px;
  background: var(--prism-surface-muted);
  border: 1px solid var(--prism-border);
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #38bdf8, #818cf8);
}

.model-meta {
  font-size: 11px;
  font-family: var(--prism-mono);
  color: var(--prism-text-muted);
  white-space: nowrap;
}

.filter-bar {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.filter-chip {
  border: 1px solid var(--prism-border);
  background: var(--prism-surface-muted);
  color: var(--prism-text-muted);
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.filter-chip.active {
  color: var(--prism-accent-info);
  border-color: var(--prism-accent-info);
  background: color-mix(in srgb, var(--prism-accent-info) 12%, transparent);
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

details.hist-row {
  border: 1px solid var(--prism-border);
  border-radius: 9px;
  background: var(--prism-surface-muted);
  padding: 8px 10px;
}

details.hist-row summary {
  cursor: pointer;
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.hist-left {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.hist-right {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  font-family: var(--prism-mono);
  color: var(--prism-text-subtle);
}

.hist-time {
  font-family: var(--prism-mono);
  font-size: 11px;
  color: var(--prism-text-subtle);
}

.hist-body {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--prism-border);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.hist-pre {
  margin: 0;
  padding: 8px;
  border-radius: 7px;
  background: var(--prism-bg);
  border: 1px solid var(--prism-border);
  font-family: var(--prism-mono);
  font-size: 11px;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 200px;
  overflow: auto;
}

.empty {
  padding: 18px;
  text-align: center;
  color: var(--prism-text-subtle);
  font-size: 12px;
}
`;

const root = document.getElementById("app") as HTMLDivElement;
const styleEl = document.createElement("style");
styleEl.textContent = DASHBOARD_CSS;
document.head.appendChild(styleEl);

let currentSnapshot: TelemetrySnapshot | null = null;
let currentFilter: "all" | "task" | "ask" | "failed" = "all";
let pollTimer: number | null = null;

function formatTimeOnly(iso?: string): string {
  if (!iso) return "";
  const idx = iso.indexOf("T");
  if (idx === -1) return iso;
  return iso.slice(idx + 1, idx + 9);
}

function filterRecords(records: TelemetryRecord[]): TelemetryRecord[] {
  if (currentFilter === "task") {
    return records.filter((r) => r.tool === "codex_run_task" || r.tool === "codex_start_task");
  }
  if (currentFilter === "ask") {
    return records.filter((r) => r.tool === "codex_ask");
  }
  if (currentFilter === "failed") {
    return records.filter((r) => r.status !== "completed");
  }
  return records;
}

function render(): void {
  if (!currentSnapshot) {
    root.innerHTML = `<div class="prism-shell"><div class="prism-hairline is-running"></div><div class="empty">Loading Codex telemetry...</div></div>`;
    return;
  }

  const { active_calls, stats, history, defaults } = currentSnapshot;
  const hasActive = active_calls.length > 0;
  const successRate = stats.total_calls
    ? `${Math.round((stats.success_count / stats.total_calls) * 100)}%`
    : "—";
  const topModel = stats.by_model[0]?.model || defaults.default_model || "—";
  const maxModelCalls = Math.max(1, ...stats.by_model.map((m) => m.calls));
  const filteredHistory = filterRecords(history);

  root.innerHTML = `
    <div class="dash">
      <div class="prism-shell">
        <div class="prism-hairline ${hasActive ? "is-running" : ""}"></div>
        <div class="topbar">
          <div class="brand">
            <span class="brand-title">◈ Codex Monitor</span>
            ${
              hasActive
                ? `<span class="pill pill-run"><span class="dot dot-pulse"></span>RUNNING (${active_calls.length})</span>`
                : `<span class="pill pill-ok"><span class="dot"></span>READY</span>`
            }
            ${
              defaults.default_model
                ? `<span class="pill pill-mono pill-model">default: ${escapeHtml(defaults.default_model)} / ${escapeHtml(defaults.default_reasoning_effort || "low")}</span>`
                : ""
            }
          </div>
          <div class="actions">
            <button class="btn" id="btn-refresh">Refresh</button>
            <button class="btn btn-danger" id="btn-clear">Clear History</button>
          </div>
        </div>
      </div>

      ${
        hasActive
          ? `<div class="prism-shell">
              <div class="prism-hairline is-running"></div>
              <div class="section">
                <div class="section-head"><span class="section-title">Live In-Flight Codex Calls</span></div>
                ${active_calls
                  .map(
                    (c) => `
                    <div class="active-item">
                      <div class="active-row">
                        <div class="hist-left">
                          <span class="pill pill-run"><span class="dot dot-pulse"></span>${escapeHtml(c.tool)}</span>
                          <span class="pill pill-mono pill-model">${escapeHtml(c.model || "default")}</span>
                          <span class="pill pill-mono">${escapeHtml(c.reasoning_effort || "default")}</span>
                          <span class="pill">${escapeHtml(c.sandbox)}</span>
                        </div>
                        <div class="hist-right">
                          ${c.cwd ? `<span>${escapeHtml(shortCwd(c.cwd))}</span>` : ""}
                          <span>${escapeHtml(formatDuration(c.elapsed_ms))}</span>
                          ${c.job_id ? `<button class="btn btn-danger btn-cancel" data-job="${escapeHtml(c.job_id)}">Cancel</button>` : ""}
                        </div>
                      </div>
                      ${c.prompt_preview ? `<div class="kpi-sub">${escapeHtml(c.prompt_preview)}</div>` : ""}
                      ${c.progress_note ? `<div class="hist-time">Stage: ${escapeHtml(c.progress_note)}</div>` : ""}
                    </div>`,
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }

      <div class="kpi-grid">
        <div class="prism-shell kpi-card">
          <div class="kpi-label">Calls (Today / Total)</div>
          <div class="kpi-value">${stats.today_calls} / ${stats.total_calls}</div>
          <div class="kpi-sub">${stats.success_count} ok · ${stats.failed_count} failed</div>
        </div>
        <div class="prism-shell kpi-card">
          <div class="kpi-label">Total Tokens</div>
          <div class="kpi-value">${formatTokens(stats.total_tokens)}</div>
          <div class="kpi-sub">Cache hit ${stats.cache_hit_rate}% · Out ${formatTokens(stats.output_tokens)}</div>
        </div>
        <div class="prism-shell kpi-card">
          <div class="kpi-label">Success & Latency</div>
          <div class="kpi-value">${successRate}</div>
          <div class="kpi-sub">Avg ${formatDuration(stats.avg_duration_ms)}</div>
        </div>
        <div class="prism-shell kpi-card">
          <div class="kpi-label">Top Codex Model</div>
          <div class="kpi-value" style="font-size:15px;margin-top:6px;">${escapeHtml(topModel)}</div>
          <div class="kpi-sub">${stats.by_model[0] ? `${stats.by_model[0].calls} calls` : "No calls yet"}</div>
        </div>
      </div>

      <div class="prism-shell section">
        <div class="section-head"><span class="section-title">Model Distribution</span></div>
        ${
          stats.by_model.length
            ? stats.by_model
                .map((m) => {
                  const pct = Math.max(4, Math.round((m.calls / maxModelCalls) * 100));
                  const efforts = Object.entries(m.efforts)
                    .map(([k, v]) => `${k}:${v}`)
                    .join(" ");
                  return `
                    <div class="model-row">
                      <span class="pill pill-mono pill-model">${escapeHtml(m.model)}</span>
                      <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
                      <span class="model-meta">${m.calls}x · ${formatTokens(m.total_tokens)} tok · ${escapeHtml(efforts)}</span>
                    </div>`;
                })
                .join("")
            : `<div class="empty">No Codex model invocations recorded yet.</div>`
        }
      </div>

      <div class="prism-shell section">
        <div class="section-head">
          <span class="section-title">Call History Timeline (${filteredHistory.length})</span>
          <div class="filter-bar">
            ${(["all", "task", "ask", "failed"] as const)
              .map(
                (f) =>
                  `<button class="filter-chip ${currentFilter === f ? "active" : ""}" data-filter="${f}">${
                    f === "all" ? "All" : f === "task" ? "Task" : f === "ask" ? "Ask" : "Failed"
                  }</button>`,
              )
              .join("")}
          </div>
        </div>
        <div class="history-list">
          ${
            filteredHistory.length
              ? filteredHistory
                  .map((rec) => {
                    const ok = rec.status === "completed";
                    const filesCount = rec.changed_files?.length || 0;
                    const tok = rec.token_usage?.total_tokens || 0;
                    return `
                      <details class="hist-row">
                        <summary>
                          <div class="hist-left">
                            <span class="hist-time">${escapeHtml(formatTimeOnly(rec.timestamp))}</span>
                            <span class="pill ${ok ? "pill-ok" : "pill-err"}">${ok ? "OK" : "ERR"}</span>
                            <span class="pill">${escapeHtml(rec.tool === "codex_ask" ? "ASK" : "TASK")}</span>
                            <span class="pill pill-mono pill-model">${escapeHtml(rec.model)}</span>
                            <span class="pill pill-mono">${escapeHtml(rec.reasoning_effort)}</span>
                          </div>
                          <div class="hist-right">
                            ${filesCount ? `<span>${filesCount} file(s)</span>` : ""}
                            ${tok ? `<span>${formatTokens(tok)} tok</span>` : ""}
                            <span>${escapeHtml(formatDuration(rec.duration_ms))}</span>
                          </div>
                        </summary>
                        <div class="hist-body">
                          ${rec.prompt_preview ? `<div><strong>Prompt:</strong> ${escapeHtml(rec.prompt_preview)}</div>` : ""}
                          ${rec.thread_id ? `<div class="hist-time">Thread: ${escapeHtml(rec.thread_id)} · CWD: ${escapeHtml(rec.cwd)}</div>` : ""}
                          ${rec.error ? `<pre class="hist-pre" style="color:var(--prism-accent-err)">${escapeHtml(rec.error)}</pre>` : ""}
                          ${rec.diff_stat ? `<pre class="hist-pre">${escapeHtml(rec.diff_stat)}</pre>` : ""}
                          ${rec.summary_preview ? `<pre class="hist-pre">${escapeHtml(rec.summary_preview)}</pre>` : ""}
                        </div>
                      </details>`;
                  })
                  .join("")
              : `<div class="empty">No matching calls in history.</div>`
          }
        </div>
      </div>
    </div>
  `;

  document.getElementById("btn-refresh")?.addEventListener("click", () => void refreshTelemetry());
  document.getElementById("btn-clear")?.addEventListener("click", () => void clearHistory());
  document.querySelectorAll<HTMLButtonElement>(".filter-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentFilter = (btn.dataset.filter as typeof currentFilter) || "all";
      render();
    });
  });
  document.querySelectorAll<HTMLButtonElement>(".btn-cancel").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const jobId = btn.dataset.job;
      if (!jobId) return;
      await app.callServerTool({ name: "codex_cancel_task", arguments: { job_id: jobId } });
      await refreshTelemetry();
    });
  });
}

function scheduleNextPoll(): void {
  if (pollTimer !== null) {
    window.clearTimeout(pollTimer);
  }
  const delayMs = currentSnapshot?.active_calls?.length ? 2500 : 8000;
  pollTimer = window.setTimeout(() => void refreshTelemetry(), delayMs);
}

const app = new App({ name: "Codex Monitor", version: "1.0.0" }, {});

async function refreshTelemetry(): Promise<void> {
  try {
    const res = await app.callServerTool({
      name: "codex_get_telemetry",
      arguments: { limit: 60 },
    });
    const parsed = extractStructuredPayload<TelemetrySnapshot>(res);
    if (parsed) {
      currentSnapshot = parsed;
      render();
    }
  } catch {
    // Keep existing view if polling fails transiently
  } finally {
    scheduleNextPoll();
  }
}

async function clearHistory(): Promise<void> {
  try {
    await app.callServerTool({ name: "codex_clear_telemetry", arguments: {} });
    await refreshTelemetry();
  } catch {
    // Ignore transient failure
  }
}

app.ontoolresult = (result) => {
  const parsed = extractStructuredPayload<TelemetrySnapshot>(result);
  if (parsed) {
    currentSnapshot = parsed;
    render();
    scheduleNextPoll();
  }
};
bindThemeLifecycle(app);

render();
await app.connect();
applyThemeFromContext(app.getHostContext());
void refreshTelemetry();
