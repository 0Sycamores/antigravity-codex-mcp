import { App } from "@modelcontextprotocol/ext-apps";
import {
  applyThemeFromContext, bindThemeLifecycle, copyWithFeedback, escapeHtml,
  extractStructuredPayload, formatDuration, formatTokens, modelTierClass, openFileInAuxPane,
  PRISM_BASE_CSS, PRISM_SVG, renderColorizedDiff, renderEffortPips, renderFileChips,
  renderModelBadge, renderTokenBreakdown, renderTokenVial, shortCwd, showToast,
  type ModelListPayload, type TelemetryDay, type TelemetryRecord,
  type TelemetrySnapshot, type ThreadListPayload,
} from "./shared.js";

const DASHBOARD_CSS = `
${PRISM_BASE_CSS}
body { padding: clamp(8px, 2vw, 20px); }
.dash { display: grid; gap: 10px; max-width: 1120px; margin: 0 auto; }
.dash h1, .dash h2, .dash h3, .dash p { margin: 0; }
.topbar, .section, .kpi-card {
  background: linear-gradient(133deg, color-mix(in srgb, #8a71ce 7%, transparent), transparent 56%), var(--prism-surface);
}
.topbar-inner, .section-head, .call-head {
  display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 7px 12px;
}
.topbar-inner { padding: 10px 13px; }
.brand h1 { font-size: 16px; letter-spacing: .015em; }
.topbar .tablist { border-top: 1px solid var(--prism-border); padding: 7px 13px; }
.dashboard-tab { display: grid; gap: 10px; min-width: 0; }
#live-overview:empty, #overview-chart:empty, #overview-models:empty { display: none; }
.section { display: grid; gap: 10px; padding: 12px 13px; }
.section h2 { font-size: 13px; letter-spacing: .01em; }
.kpi-grid, .model-grid { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 174px), 1fr)); }
.kpi-card { display: grid; align-content: start; gap: 4px; padding: 11px 12px; }
.kpi-card h2 { color: var(--prism-text-muted); font-size: 11px; font-weight: 650; }
.kpi-value { font: 700 20px/1.2 var(--prism-mono); overflow-wrap: anywhere; }
.kpi-model { font-size: 15px; color: var(--tier-ink); }
.kpi-foot { font-size: 11px; color: var(--prism-text-muted); }
.kpi-card .vial-track { margin: 3px 0; }
.notice { color: var(--prism-text-muted); padding: 7px 0; }
.error { color: var(--prism-accent-err); overflow-wrap: anywhere; }
.call, .local-model, .thread, .hist-row {
  min-width: 0;
  padding: 8px 9px;
  border: 1px solid var(--prism-border);
  border-radius: 8px;
  background: var(--prism-surface-muted);
}
.call { display: grid; gap: 7px; border-color: color-mix(in srgb, var(--prism-accent-warn) 32%, var(--prism-border)); }
.call p, .hist-body p, .local-model p { white-space: pre-wrap; overflow-wrap: anywhere; }
.call-meta { font-size: 11px; color: var(--prism-text-muted); }
.steps .pill { white-space: normal; overflow-wrap: anywhere; }
.step-time { color: var(--prism-text-subtle); font: 10px var(--prism-mono); }
.chart { width: 100%; max-width: 820px; height: auto; margin: auto; font: 11px var(--prism-mono); }
.chart text { fill: var(--prism-text-muted); }
.chart .chart-count { font-weight: 700; fill: var(--prism-text); }
.chart-axis { stroke: var(--prism-border); }
.chart-calls { color: #9d78e6; }
.chart-tokens { color: #3ab9d9; }
.chart-legend { color: var(--prism-text-muted); font-size: 11px; gap: 10px; }
.chart-legend i { margin-right: 4px; border-radius: 2px; }
.model-row { display: grid; gap: 5px; }
.model-row + .model-row { border-top: 1px solid var(--prism-border); padding-top: 8px; }
.bar-track { height: 6px; border-radius: 6px; overflow: hidden; background: var(--prism-surface-muted); }
.bar-fill { height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--tier-ink), var(--tier-glow)); }
.filters input, .filters select {
  min-width: 0; max-width: 100%; border: 1px solid var(--prism-border);
  border-radius: 7px; padding: 5px 8px; background: var(--prism-bg);
  color: var(--prism-text); font: inherit;
}
.filters input { flex: 1 1 175px; }
.filters select { max-width: min(100%, 200px); }
.filter-chip { border-radius: 999px; }
.history-list, .live-list, .thread-list { display: grid; gap: 6px; }
.hist-row summary { cursor: pointer; overflow-wrap: anywhere; }
.hist-row summary .call-head { display: inline-flex; width: calc(100% - 1.4em); vertical-align: top; }
.hist-body { display: grid; gap: 7px; margin-top: 8px; border-top: 1px solid var(--prism-border); padding-top: 8px; }
.local-model, .thread { display: grid; align-content: start; gap: 6px; }
.local-model h3 { font-size: 12px; overflow-wrap: anywhere; }
.thread .mono { min-width: 0; }
#telemetry-error:empty { display: none; }
`;

type Tab = "overview" | "timeline" | "manage";
type TypeFilter = "all" | "task" | "ask" | "failed";
const tabs: [Tab, string][] = [
  ["overview", "Overview"], ["timeline", "Timeline"], ["manage", "Models & Threads"],
];
const typeFilters: [TypeFilter, string][] = [
  ["all", "All"], ["task", "Task"], ["ask", "Ask"], ["failed", "Failed"],
];

let activeTab: Tab = "overview";
const expandedCallIds = new Set<string>();
let searchQuery = "";
let modelFilter = "";
let typeFilter: TypeFilter = "all";
let autoRefresh = true;
let lastSnapshotKey = "";
let snapshot: TelemetrySnapshot | null = null;

const app = new App({ name: "Codex Monitor", version: "1.2.0" }, {});
const style = document.createElement("style");
style.textContent = DASHBOARD_CSS;
document.head.append(style);
const root = document.getElementById("app") as HTMLDivElement;
root.innerHTML = `
  <main class="dash">
    <header class="prism-shell topbar">
      <div class="prism-hairline" id="top-light"></div>
      <div class="topbar-inner">
        <div class="controls brand">${PRISM_SVG}<h1>Codex Monitor</h1><span id="top-status"></span></div>
        <div class="controls">
          <button type="button" class="btn" id="auto" aria-pressed="true" title="Toggle automatic telemetry refresh">Auto</button>
          <button type="button" class="btn" id="refresh">Refresh</button>
          <button type="button" class="btn btn-danger" id="clear">Clear History</button>
        </div>
      </div>
      <div class="tablist" id="dash-tabs" role="tablist" aria-label="Codex Monitor">
        ${tabs.map(([id, label], i) => `<button type="button" class="tab-button" role="tab" data-tab="${id}"
          id="tab-${id}" aria-controls="${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${label}</button>`).join("")}
      </div>
    </header>
    <div class="error" id="telemetry-error" role="status"></div>
    <div class="dashboard-tab" id="overview" role="tabpanel" aria-labelledby="tab-overview" tabindex="0">
      <div id="live-overview"></div>
      <div id="overview-kpis"><div class="prism-shell section">Loading Codex telemetry…</div></div>
      <div id="overview-chart"></div>
      <div id="overview-models"></div>
    </div>
    <section class="dashboard-tab prism-shell section" id="timeline" role="tabpanel" aria-labelledby="tab-timeline" hidden>
      <div class="section-head"><h2>Call History</h2><span class="mono muted" id="history-count"></span></div>
      <div class="controls filters">
        <input type="search" id="history-search" placeholder="Search prompt, model, file, or thread ID" aria-label="Search call history">
        <select id="history-model" aria-label="Filter by model"><option value="">All models</option></select>
        <div class="controls" role="group" aria-label="Filter by call type">
          ${typeFilters.map(([id, label]) => `<button type="button" class="btn filter-chip" data-filter="${id}"
            aria-pressed="${id === "all"}">${label}</button>`).join("")}
        </div>
      </div>
      <div id="history-list" class="history-list"></div>
      <p id="history-empty" class="notice" hidden>No matching calls in history.</p>
    </section>
    <div class="dashboard-tab" id="manage" role="tabpanel" aria-labelledby="tab-manage" hidden>
      <section class="prism-shell section" aria-labelledby="models-heading">
        <h2 id="models-heading">Local Codex Models</h2><div id="local-models"></div>
      </section>
      <section class="prism-shell section" aria-labelledby="threads-heading">
        <div class="section-head"><h2 id="threads-heading">Active App-Server Threads</h2>
          <button type="button" class="btn btn-danger" id="reset">Reset App-Server</button></div>
        <div id="thread-list" class="thread-list"></div>
      </section>
    </div>
  </main>`;

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const timelineList = byId("history-list");
const searchInput = byId<HTMLInputElement>("history-search");
const modelSelect = byId<HTMLSelectElement>("history-model");
const domMarkup = new Map<string, string>();

function updateMarkup(id: string, html: string): void {
  if (domMarkup.get(id) === html) return;
  byId(id).innerHTML = html;
  domMarkup.set(id, html);
}

function updateText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

function formatTime(timestamp: string): string {
  return timestamp.match(/T(\d\d:\d\d:\d\d)/)?.[1] || timestamp;
}

const activeClocks = new Map<string, number>();

function updateClocks(): void {
  const now = performance.now();
  byId("live-overview").querySelectorAll<HTMLElement>("[data-clock]").forEach((clock) => {
    const start = activeClocks.get(clock.dataset.clock!);
    if (start !== undefined) updateText(clock, formatDuration(now - start));
  });
}

function renderLive(calls: TelemetryRecord[]): string {
  if (!calls.length) return "";
  return `<section class="prism-shell section">
    <h2>Live In-Flight Codex Calls</h2>
    <div class="live-list">${calls.map((call) => `
      <article class="call">
        <div class="call-head">
          <div class="controls">
            <span class="pill pill-run"><span class="dot dot-pulse"></span>${escapeHtml(call.tool)}</span>
            ${renderModelBadge(call.model)}${renderEffortPips(call.reasoning_effort)}
          </div>
          <div class="controls mono call-meta">
            ${escapeHtml(shortCwd(call.cwd))}
            <span data-clock="${escapeHtml(call.call_id)}"></span>
            ${call.job_id ? `<button type="button" class="btn btn-danger" data-cancel="${escapeHtml(call.job_id)}">Cancel</button>` : ""}
          </div>
        </div>
        ${call.prompt_preview ? `<p>${escapeHtml(call.prompt_preview)}</p>` : ""}
        ${call.steps?.length ? `<div class="controls steps">${call.steps.map((step) => `
          <span class="pill" title="${escapeHtml(step.kind)}"><time class="step-time" datetime="${escapeHtml(step.ts)}">${escapeHtml(formatTime(step.ts))}</time>${escapeHtml(step.label)}</span>`).join("")}</div>`
          : call.progress_note ? `<p class="muted">${escapeHtml(call.progress_note)}</p>` : ""}
      </article>`).join("")}</div>
  </section>`;
}

function renderChart(days: TelemetryDay[]): string {
  if (!days.length) return '<p class="notice">No daily telemetry available.</p>';
  const maxCalls = Math.max(1, ...days.map(({ calls }) => calls));
  const maxTokens = Math.max(1, ...days.map(({ tokens }) => tokens));
  const width = days.length * 62;
  return `<svg class="chart" viewBox="0 0 ${width} 122" role="img" aria-labelledby="chart-title chart-desc">
    <title id="chart-title">Calls and tokens over the last seven days</title>
    <desc id="chart-desc">${escapeHtml(days.map((d) => `${d.label || d.date}: ${d.calls} calls, ${d.tokens} tokens`).join("; "))}</desc>
    <defs>
      <linearGradient id="calls-gradient" x2="0" y2="1"><stop stop-color="#b28df3"/><stop offset="1" stop-color="#7153bb"/></linearGradient>
      <linearGradient id="tokens-gradient" x2="0" y2="1"><stop stop-color="#67d7ec"/><stop offset="1" stop-color="#247caa"/></linearGradient>
    </defs>
    <path class="chart-axis" d="M0 48.5H${width} M0 94.5H${width}" fill="none"/>
    ${days.map((day, i) => {
      const center = 31 + i * 62;
      const calls = day.calls ? Math.max(2, 73 * day.calls / maxCalls) : 0;
      const tokens = day.tokens ? Math.max(2, 73 * day.tokens / maxTokens) : 0;
      const title = escapeHtml(`${day.date} · ${day.calls} calls · ${day.tokens.toLocaleString()} tokens · ${day.failed} failed`);
      return `<g>
        <title>${title}</title>
        <rect x="${center - 30}" y="0" width="60" height="122" fill="transparent"/>
        <rect x="${center - 16}" y="${94 - calls}" width="14" height="${calls}" rx="2" fill="url(#calls-gradient)"/>
        <rect x="${center + 2}" y="${94 - tokens}" width="14" height="${tokens}" rx="2" fill="url(#tokens-gradient)"/>
        <text class="chart-count" x="${center - 9}" y="${89 - calls}" text-anchor="middle">${day.calls}</text>
        <text x="${center}" y="113" text-anchor="middle">${escapeHtml(day.label || day.date.slice(-5))}</text>
      </g>`;
    }).join("")}
  </svg>`;
}

function renderOverview({ active_calls, stats, defaults }: TelemetrySnapshot): void {
  const success = stats.total_calls ? `${Math.round(100 * stats.success_count / stats.total_calls)}% success` : "No calls yet";
  const models = [...stats.by_model].sort((a, b) => b.calls - a.calls);
  const top = models[0];
  const topModel = top?.model || defaults.default_model || "—";
  updateMarkup("live-overview", renderLive(active_calls));
  updateMarkup("overview-kpis", `
    <div class="kpi-grid">
      <article class="prism-shell kpi-card">
        <h2>Calls (Today / Total)</h2><div class="kpi-value">${stats.today_calls} / ${stats.total_calls}</div>
        <div class="kpi-foot">${success} · ${stats.failed_count} failed</div>
      </article>
      <article class="prism-shell kpi-card">
        <h2>Total Tokens</h2><div class="kpi-value">${formatTokens(stats.total_tokens)}</div>
        ${renderTokenVial(stats)}<div class="kpi-foot">${stats.cache_hit_rate}% cache hit</div>
      </article>
      <article class="prism-shell kpi-card">
        <h2>Latency</h2><div class="kpi-value">${formatDuration(stats.avg_duration_ms)}</div>
        <div class="kpi-foot">Avg · P95 ${formatDuration(stats.p95_duration_ms)}</div>
      </article>
      <article class="prism-shell kpi-card">
        <h2>Top Codex Model</h2><div class="kpi-value kpi-model ${modelTierClass(topModel)}">${escapeHtml(topModel)}</div>
        <div class="kpi-foot">${top ? `${top.calls} calls` : defaults.default_model ? "Configured default · No calls yet" : "No calls yet"}</div>
      </article>
    </div>`);
  updateMarkup("overview-chart", `
    <section class="prism-shell section">
      <div class="section-head">
        <h2>7-Day Activity &amp; Token Trend</h2>
        ${stats.daily_7d?.length ? `<div class="controls chart-legend" title="Calls and tokens use separate scales">
          <span><i class="dot chart-calls"></i>Calls</span><span><i class="dot chart-tokens"></i>Tokens</span>
        </div>` : ""}
      </div>
      ${renderChart(stats.daily_7d || [])}
    </section>`);
  updateMarkup("overview-models", `
    <section class="prism-shell section">
      <h2>Model &amp; Effort Distribution</h2>
      ${models.length ? models.map((model) => `<div class="model-row ${modelTierClass(model.model)}">
        <div class="call-head">${renderModelBadge(model.model)}
          <span class="mono call-meta">${model.calls} calls · ${formatTokens(model.total_tokens)} tokens</span>
        </div>
        <div class="bar-track" aria-hidden="true"><div class="bar-fill" style="width:${100 * model.calls / Math.max(1, top?.calls ?? 0)}%"></div></div>
        <div class="controls">${Object.entries(model.efforts).map(([effort, count]) => renderEffortPips(effort, count)).join("")}</div>
      </div>`).join("") : '<p class="notice">No model calls recorded yet.</p>'}
    </section>`);
  updateClocks();
}

const historyRows = new Map<string, { key: string; node: HTMLDetailsElement }>();
let timelineRecords = new Map<string, TelemetryRecord>();

function renderHistoryRow(record: TelemetryRecord): string {
  const ok = record.status === "completed";
  const kind = record.tool === "codex_ask" ? "Ask" : "Task";
  const tokens = record.token_usage;
  return `<summary>
    <span class="call-head">
      <span class="controls">
        <time class="mono call-meta" datetime="${escapeHtml(record.timestamp)}" title="${escapeHtml(record.timestamp)}">${escapeHtml(record.date)} ${escapeHtml(formatTime(record.timestamp))}</time>
        <span class="pill ${ok ? "pill-ok" : "pill-err"}">${escapeHtml(record.status)}</span>
        <span class="pill">${kind}</span>${renderModelBadge(record.model)}${renderEffortPips(record.reasoning_effort)}
      </span>
      <span class="controls mono call-meta">
        ${tokens ? `<span>${formatTokens(tokens.total_tokens)} tok</span>` : ""}
        <span>${formatDuration(record.duration_ms)}</span>
      </span>
    </span>
  </summary>
  <div class="hist-body">
    ${record.prompt_preview ? `<p><b>Prompt</b> ${escapeHtml(record.prompt_preview)}</p>` : ""}
    ${record.cwd ? `<div class="mono call-meta">${escapeHtml(record.cwd)}</div>` : ""}
    ${record.thread_id ? `<div class="mono call-meta">Thread ${escapeHtml(record.thread_id)}</div>` : ""}
    ${renderFileChips(record.changed_files)}
    ${record.diff_stat?.trim() ? renderColorizedDiff(record.diff_stat) : ""}
    ${record.error ? `<pre class="detail-pre error">${escapeHtml(record.error)}</pre>` : ""}
    ${record.summary_preview ? `<pre class="detail-pre">${escapeHtml(record.summary_preview)}</pre>` : ""}
    <div class="tokens">${renderTokenBreakdown(tokens)}</div>
    ${record.prompt_preview || record.thread_id ? `<div class="controls">
      ${record.prompt_preview ? '<button type="button" class="btn" data-copy="prompt">Copy Prompt</button>' : ""}
      ${record.thread_id ? '<button type="button" class="btn" data-copy="thread">Copy Thread ID</button>' : ""}
    </div>` : ""}
  </div>`;
}

function renderTimeline(): void {
  if (!snapshot) return;
  const query = searchQuery.trim().toLowerCase();
  const { history } = snapshot;
  timelineRecords = new Map(history.map((record) => [record.call_id, record]));
  const models = new Set(history.map((record) => record.model).filter(Boolean));
  if (modelFilter) models.add(modelFilter);
  const options = [...models].sort((a, b) => a.localeCompare(b))
    .map((model) => `<option value="${escapeHtml(model)}">${escapeHtml(model)}</option>`).join("");
  updateMarkup("history-model", `<option value="">All models</option>${options}`);
  if (modelSelect.value !== modelFilter) modelSelect.value = modelFilter;

  const visible = history.filter((record) => {
    if (modelFilter && record.model !== modelFilter) return false;
    if (typeFilter === "failed" && !["failed", "cancelled"].includes(record.status)) return false;
    if (typeFilter === "ask" && record.tool !== "codex_ask") return false;
    if (typeFilter === "task" && !["codex_run_task", "codex_start_task"].includes(record.tool)) return false;
    const terms = [record.prompt_preview, record.model, record.thread_id, ...(record.changed_files || []).map(({ path }) => path)];
    return !query || terms.some((term) => term?.toLowerCase().includes(query));
  });

  // Read the open property before moving nodes, since native toggle events can be queued.
  for (const { node } of historyRows.values()) {
    if (node.isConnected) rememberExpanded(node);
    if (!timelineRecords.has(node.dataset.call!)) {
      node.remove();
      historyRows.delete(node.dataset.call!);
      // Keep expansion if a poll temporarily omits the row. Clearing history resets it.
    }
  }
  const visibleIds = new Set(visible.map(({ call_id }) => call_id));
  for (const node of [...timelineList.children] as HTMLDetailsElement[]) {
    if (!visibleIds.has(node.dataset.call!)) node.remove();
  }
  let cursor = timelineList.firstElementChild;
  for (const record of visible) {
    const key = JSON.stringify(record);
    let entry = historyRows.get(record.call_id);
    if (!entry) {
      const node = document.createElement("details");
      node.className = "hist-row";
      node.dataset.call = record.call_id;
      node.open = expandedCallIds.has(record.call_id);
      entry = { key: "", node };
      historyRows.set(record.call_id, entry);
    }
    if (entry.key !== key) {
      entry.node.innerHTML = renderHistoryRow(record);
      entry.key = key;
    }
    if (entry.node !== cursor) timelineList.insertBefore(entry.node, cursor);
    cursor = entry.node.nextElementSibling;
  }
  updateText(byId("history-count"), `${visible.length} / ${history.length}`);
  const empty = byId("history-empty");
  if (empty.hidden !== Boolean(visible.length)) empty.hidden = Boolean(visible.length);
}

function rememberExpanded(row: HTMLDetailsElement): void {
  const id = row.dataset.call!;
  if (row.open) expandedCallIds.add(id);
  else expandedCallIds.delete(id);
}

timelineList.addEventListener("toggle", (event) => {
  const row = event.target;
  if (row instanceof HTMLDetailsElement && row.parentElement === timelineList) rememberExpanded(row);
}, true);

function acceptSnapshot(next: TelemetrySnapshot): void {
  if (!Array.isArray(next.active_calls) || !next.stats || !Array.isArray(next.history)) {
    throw new Error("Invalid telemetry snapshot");
  }
  const now = performance.now();
  const running = new Set(next.active_calls.map(({ call_id }) => call_id));
  for (const id of activeClocks.keys()) {
    if (!running.has(id)) activeClocks.delete(id);
  }
  for (const call of next.active_calls) {
    const start = now - Math.max(0, call.elapsed_ms ?? 0);
    activeClocks.set(call.call_id, Math.min(start, activeClocks.get(call.call_id) ?? start));
  }
  // The local clock paints elapsed time. Clock-only changes do not invalidate the markup.
  const key = JSON.stringify({
    ...next,
    active_calls: next.active_calls.map(({ elapsed_ms, ...call }) => call),
  });
  snapshot = next;
  if (lastSnapshotKey === key) return;
  lastSnapshotKey = key;
  const count = next.active_calls.length;
  updateMarkup("top-status", count
    ? `<span class="pill pill-run"><span class="dot dot-pulse"></span>${count} running</span>`
    : '<span class="pill pill-ok"><span class="dot"></span>Ready</span>');
  byId("top-light").classList.toggle("is-running", count > 0);
  renderOverview(next);
  renderTimeline();
}

type ToolArgs = Record<string, string | number>;

async function callTool<T>(name: string, args: ToolArgs): Promise<T> {
  const result = await app.callServerTool({ name, arguments: args });
  if (result.isError) {
    const message = result.content?.find((block) => block.type === "text")?.text;
    throw new Error(message || `${name} failed`);
  }
  const payload = extractStructuredPayload<T>(result);
  if (!payload) throw new Error(`Missing result from ${name}`);
  return payload;
}

let pollTimer: number | undefined;
let telemetryRequest: Promise<void> | undefined;

function schedulePoll(): void {
  window.clearTimeout(pollTimer);
  if (!autoRefresh || telemetryRequest) return;
  pollTimer = window.setTimeout(() => { void refreshTelemetry(); }, snapshot?.active_calls.length ? 2500 : 8000);
}

function refreshTelemetry(): Promise<void> {
  if (telemetryRequest) return telemetryRequest;
  window.clearTimeout(pollTimer);
  telemetryRequest = callTool<TelemetrySnapshot>("codex_get_telemetry", { limit: 60 })
    .then((next) => {
      acceptSnapshot(next);
      updateText(byId("telemetry-error"), "");
    })
    .catch((error: Error) => { updateText(byId("telemetry-error"), `Telemetry refresh failed. ${error.message}`); })
    .finally(() => {
      telemetryRequest = undefined;
      schedulePoll();
    });
  return telemetryRequest;
}

async function refreshAfterAction(): Promise<void> {
  await telemetryRequest;
  await refreshTelemetry();
}

let modelsRequest: Promise<void> | undefined;
let threadsRequest: Promise<void> | undefined;
let managingThreads = false;

function renderModels({ models }: ModelListPayload): string {
  if (!models.length) return '<p class="notice">No local models found.</p>';
  return `<div class="model-grid">${models.map((model) => `<article class="local-model ${modelTierClass(model.id)}">
    <div class="controls"><h3>${escapeHtml(model.display_name || model.id)}</h3>
      ${model.is_configured_default ? '<span class="pill pill-ok">Configured default</span>'
        : model.is_cli_default ? '<span class="pill pill-ok">CLI default</span>' : ""}
    </div>
    <div>${renderModelBadge(model.id)}</div>
    ${model.description ? `<p class="muted">${escapeHtml(model.description)}</p>` : ""}
    <div class="controls" aria-label="Supported reasoning efforts">${(model.supported_reasoning_efforts || [])
      .map((effort) => renderEffortPips(effort)).join("")}</div>
  </article>`).join("")}</div>`;
}

function renderThreads({ threads }: ThreadListPayload): string {
  if (!threads.length) return '<p class="notice">No active app-server threads.</p>';
  return threads.map((thread) => `<article class="thread">
    <div class="call-head">
      <span class="mono">${escapeHtml(thread.thread_id)}</span>
      <button type="button" class="btn btn-danger" data-close="${escapeHtml(thread.thread_id)}">Close</button>
    </div>
    <div class="controls">${renderModelBadge(thread.model)}${renderEffortPips(thread.reasoning_effort)}
      <span class="mono call-meta">${thread.turn_count} ${thread.turn_count === 1 ? "turn" : "turns"}</span>
    </div>
    ${thread.cwd ? `<div class="muted mono">${escapeHtml(thread.cwd)}</div>` : ""}
  </article>`).join("");
}

function refreshModels(): Promise<void> {
  if (modelsRequest) return modelsRequest;
  if (!domMarkup.has("local-models")) updateMarkup("local-models", '<p class="notice">Loading local models…</p>');
  modelsRequest = callTool<ModelListPayload>("codex_app_models", {})
    .then((models) => updateMarkup("local-models", renderModels(models)))
    .catch((error: Error) => updateMarkup("local-models", `<p class="error">${escapeHtml(error.message)}</p>`))
    .finally(() => { modelsRequest = undefined; });
  return modelsRequest;
}

function refreshThreads(): Promise<void> {
  if (threadsRequest) return threadsRequest;
  if (!domMarkup.has("thread-list")) updateMarkup("thread-list", '<p class="notice">Loading threads…</p>');
  threadsRequest = callTool<ThreadListPayload>("codex_app_threads", { action: "list" })
    .then((threads) => updateMarkup("thread-list", renderThreads(threads)))
    .catch((error: Error) => updateMarkup("thread-list", `<p class="error">${escapeHtml(error.message)}</p>`))
    .finally(() => { threadsRequest = undefined; });
  return threadsRequest;
}

function refreshManagement(): void {
  if (!managingThreads) void Promise.all([refreshModels(), refreshThreads()]);
}

const pendingActions = new Set<string>();

async function withAction(button: HTMLButtonElement, key: string, action: () => Promise<void>): Promise<void> {
  if (pendingActions.has(key)) return;
  pendingActions.add(key);
  button.disabled = true;
  try {
    await action();
  } catch (error) {
    showToast(error instanceof Error ? error.message : String(error));
  } finally {
    pendingActions.delete(key);
    button.disabled = false;
  }
}

async function changeThreads(action: "reset" | "close", id?: string): Promise<void> {
  if (managingThreads) return;
  managingThreads = true;
  try {
    await Promise.all([modelsRequest, threadsRequest]);
    const args: ToolArgs = id ? { action, thread_id: id } : { action };
    const result = await callTool<{ closed?: boolean }>("codex_app_threads", args);
    showToast(action === "reset" ? "App-server reset" : result.closed ? "Thread closed" : "Thread already closed");
    // Listing models starts the app-server. Leave it stopped after a reset.
    await Promise.all([refreshThreads(), refreshAfterAction()]);
  } finally {
    managingThreads = false;
  }
}

function selectTab(tab: Tab): void {
  if (activeTab === tab) return;
  activeTab = tab;
  for (const [id] of tabs) {
    const selected = id === tab;
    byId("tab-" + id).setAttribute("aria-selected", String(selected));
    byId("tab-" + id).tabIndex = selected ? 0 : -1;
    byId(id).hidden = !selected;
  }
  if (tab === "manage") refreshManagement();
}

searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value;
  renderTimeline();
});
modelSelect.addEventListener("change", () => {
  modelFilter = modelSelect.value;
  renderTimeline();
});
byId("dash-tabs").addEventListener("keydown", (event) => {
  const index = tabs.findIndex(([id]) => id === activeTab);
  const size = tabs.length;
  const next = event.key === "Home" ? 0 : event.key === "End" ? size - 1
    : event.key === "ArrowRight" ? (index + 1) % size
    : event.key === "ArrowLeft" ? (index + size - 1) % size : -1;
  if (next < 0) return;
  event.preventDefault();
  selectTab(tabs[next][0]);
  byId("tab-" + tabs[next][0]).focus();
});

root.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest("button");
  if (!button) return;
  const { tab, filter, cancel, close, file, copy } = button.dataset;
  if (tab) selectTab(tab as Tab);
  if (filter) {
    typeFilter = filter as TypeFilter;
    root.querySelectorAll<HTMLElement>("[data-filter]").forEach((chip) => {
      chip.setAttribute("aria-pressed", String(chip === button));
    });
    renderTimeline();
  }
  const row = button.closest<HTMLDetailsElement>(".hist-row");
  const record = row && timelineRecords.get(row.dataset.call!);
  if (record && file) void openFileInAuxPane(app, record.cwd, file);
  if (record && copy === "prompt") void copyWithFeedback(record.prompt_preview, "Prompt");
  if (record && copy === "thread" && record.thread_id) void copyWithFeedback(record.thread_id, "Thread ID");
  if (cancel) void withAction(button, `cancel:${cancel}`, async () => {
    await callTool("codex_cancel_task", { job_id: cancel });
    await refreshAfterAction();
  });
  if (close) void withAction(button, "threads", () => changeThreads("close", close));

  switch (button.id) {
    case "reset":
      void withAction(button, "threads", () => changeThreads("reset"));
      break;
    case "auto":
      autoRefresh = !autoRefresh;
      button.setAttribute("aria-pressed", String(autoRefresh));
      updateText(button, autoRefresh ? "Auto" : "Paused");
      if (autoRefresh) void refreshTelemetry();
      else window.clearTimeout(pollTimer);
      break;
    case "refresh":
      if (activeTab === "manage") refreshManagement();
      void refreshTelemetry();
      break;
    case "clear":
      void withAction(button, "clear", async () => {
        await callTool("codex_clear_telemetry", {});
        await telemetryRequest;
        for (const { node } of historyRows.values()) node.open = false;
        expandedCallIds.clear();
        showToast("Call history cleared");
        await refreshTelemetry();
      });
      break;
  }
});

app.ontoolresult = (result) => {
  const next = extractStructuredPayload<TelemetrySnapshot>(result);
  if (!snapshot && next?.stats) acceptSnapshot(next);
};
bindThemeLifecycle(app);

await app.connect();
applyThemeFromContext(app.getHostContext());
window.setInterval(updateClocks, 250);
void refreshTelemetry();
