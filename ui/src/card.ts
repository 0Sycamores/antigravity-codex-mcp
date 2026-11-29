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
  type CodexCallPayload,
} from "./shared.js";

const CARD_CSS = `
${PRISM_BASE_CSS}

.card-body {
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.card-left {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.card-right {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--prism-text-subtle);
  font-size: 11px;
  font-family: var(--prism-mono);
}

.prism-mark {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  font-size: 11.5px;
}

.prompt-line {
  font-size: 12px;
  color: var(--prism-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.vial-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.vial-wrap {
  flex: 1;
  min-width: 90px;
}

.vial-meta {
  font-size: 11px;
  color: var(--prism-text-subtle);
  font-family: var(--prism-mono);
  white-space: nowrap;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.file-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-family: var(--prism-mono);
  background: var(--prism-surface-muted);
  border: 1px solid var(--prism-border);
  color: var(--prism-text-muted);
}

.file-status {
  color: var(--prism-accent-ok);
  font-weight: 700;
}

details.card-details {
  border-top: 1px solid var(--prism-border);
  padding-top: 6px;
}

details.card-details summary {
  cursor: pointer;
  user-select: none;
  font-size: 11.5px;
  color: var(--prism-text-subtle);
  font-weight: 600;
}

.detail-pre {
  margin: 6px 0 0;
  padding: 8px;
  border-radius: 8px;
  background: var(--prism-surface-muted);
  border: 1px solid var(--prism-border);
  font-family: var(--prism-mono);
  font-size: 11px;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 220px;
  overflow: auto;
  color: var(--prism-text);
}

.err-box {
  padding: 8px;
  border-radius: 8px;
  font-size: 11.5px;
  color: var(--prism-accent-err);
  background: color-mix(in srgb, var(--prism-accent-err) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--prism-accent-err) 30%, transparent);
}
`;

const root = document.getElementById("app") as HTMLDivElement;
const styleEl = document.createElement("style");
styleEl.textContent = CARD_CSS;
document.head.appendChild(styleEl);

let lastInputArgs: Record<string, any> = {};
let activeTimer: number | null = null;
let startedMono = 0;

function stopTimer(): void {
  if (activeTimer !== null) {
    window.clearInterval(activeTimer);
    activeTimer = null;
  }
}

function renderLoading(args: Record<string, any>): void {
  lastInputArgs = args || {};
  stopTimer();
  startedMono = performance.now();

  const isTask = Boolean(args?.cwd) && args?.sandbox !== "read-only";
  const modelLabel = args?.model || "auto (default)";
  const effortLabel = args?.reasoning_effort || "default";
  const promptPreview = args?.prompt || "";
  const cwdLabel = shortCwd(args?.cwd);

  root.innerHTML = `
    <div class="prism-shell">
      <div class="prism-hairline is-running"></div>
      <div class="card-body">
        <div class="card-top">
          <div class="card-left">
            <span class="prism-mark">◈ CODEX</span>
            <span class="pill pill-run"><span class="dot dot-pulse"></span>RUNNING</span>
            <span class="pill pill-mono pill-model">${escapeHtml(modelLabel)}</span>
            <span class="pill pill-mono">${escapeHtml(effortLabel)}</span>
            <span class="pill">${isTask ? "TASK" : "ASK"}</span>
          </div>
          <div class="card-right">
            ${cwdLabel ? `<span>${escapeHtml(cwdLabel)}</span>` : ""}
            <span id="live-elapsed">0.0s</span>
          </div>
        </div>
        ${promptPreview ? `<div class="prompt-line" title="${escapeHtml(promptPreview)}">${escapeHtml(promptPreview)}</div>` : ""}
      </div>
    </div>
  `;

  activeTimer = window.setInterval(() => {
    const el = document.getElementById("live-elapsed");
    if (el) {
      el.textContent = formatDuration(performance.now() - startedMono);
    }
  }, 200);
}

function renderResult(toolResult: any): void {
  stopTimer();
  const rawPayload = extractStructuredPayload<CodexCallPayload>(toolResult);
  const data: CodexCallPayload = rawPayload?.result && typeof rawPayload.result === "object"
    ? { ...rawPayload, ...rawPayload.result }
    : (rawPayload || {});

  const isError = Boolean(toolResult?.isError) || data.status === "failed" || data.status === "cancelled";
  const isRunning = data.status === "running";
  const statusClass = isError ? "pill-err" : isRunning ? "pill-run" : "pill-ok";
  const statusText = isError
    ? (data.status === "cancelled" ? "CANCELLED" : "FAILED")
    : isRunning
    ? "RUNNING"
    : "COMPLETED";

  const model = data.model || lastInputArgs.model || "unknown";
  const effort = data.reasoning_effort || lastInputArgs.reasoning_effort || "unknown";
  const sandbox = data.sandbox || (data.cwd ? "workspace-write" : "readOnly");
  const duration = formatDuration(data.duration_ms ?? data.elapsed_ms);
  const cwdLabel = shortCwd(data.cwd || lastInputArgs.cwd);

  const tu = data.token_usage;
  let vialHtml = "";
  if (tu && tu.total_tokens > 0) {
    const uncachedInput = Math.max(0, (tu.input_tokens || 0) - (tu.cached_input_tokens || 0));
    const denom = Math.max(1, (tu.cached_input_tokens || 0) + uncachedInput + (tu.output_tokens || 0));
    const pCached = Math.round(((tu.cached_input_tokens || 0) / denom) * 100);
    const pInput = Math.round((uncachedInput / denom) * 100);
    const pOut = Math.max(0, 100 - pCached - pInput);
    vialHtml = `
      <div class="vial-row">
        <div class="vial-wrap" title="Cached: ${tu.cached_input_tokens} | Input: ${tu.input_tokens} | Output: ${tu.output_tokens}">
          <div class="vial-track">
            <div class="vial-seg-cached" style="width:${pCached}%"></div>
            <div class="vial-seg-input" style="width:${pInput}%"></div>
            <div class="vial-seg-output" style="width:${pOut}%"></div>
          </div>
        </div>
        <div class="vial-meta">
          ${formatTokens(tu.total_tokens)} tok (in ${formatTokens(tu.input_tokens)} · cached ${formatTokens(tu.cached_input_tokens)} · out ${formatTokens(tu.output_tokens)})
        </div>
      </div>
    `;
  }

  const changedFiles = Array.isArray(data.changed_files) ? data.changed_files : [];
  const filesHtml = changedFiles.length
    ? `<div class="chips">${changedFiles
        .slice(0, 12)
        .map(
          (f) =>
            `<span class="file-chip"><span class="file-status">${escapeHtml(f.status)}</span>${escapeHtml(f.path)}</span>`,
        )
        .join("")}${
        changedFiles.length > 12 ? `<span class="file-chip">+${changedFiles.length - 12} more</span>` : ""
      }</div>`
    : "";

  const textFallback =
    data.text ||
    data.summary_preview ||
    (Array.isArray(toolResult?.content) && toolResult.content[0]?.text) ||
    "";
  const detailBlocks: string[] = [];
  if (data.thread_id) detailBlocks.push(`Thread: ${data.thread_id}`);
  if (data.diff_stat) detailBlocks.push(`Diff Stat:\n${data.diff_stat}`);
  if (textFallback) detailBlocks.push(`Output:\n${textFallback}`);

  const errorText = isError && !data.text ? (data.error || textFallback) : "";

  root.innerHTML = `
    <div class="prism-shell">
      <div class="prism-hairline ${isRunning ? "is-running" : ""}"></div>
      <div class="card-body">
        <div class="card-top">
          <div class="card-left">
            <span class="prism-mark">◈ CODEX</span>
            <span class="pill ${statusClass}">
              <span class="dot ${isRunning ? "dot-pulse" : ""}"></span>${statusText}
            </span>
            <span class="pill pill-mono pill-model">${escapeHtml(model)}</span>
            <span class="pill pill-mono">${escapeHtml(effort)}</span>
            <span class="pill">${escapeHtml(sandbox)}</span>
          </div>
          <div class="card-right">
            ${cwdLabel ? `<span>${escapeHtml(cwdLabel)}</span>` : ""}
            <span>${escapeHtml(duration)}</span>
          </div>
        </div>
        ${vialHtml}
        ${filesHtml}
        ${errorText ? `<div class="err-box">${escapeHtml(errorText)}</div>` : ""}
        ${
          detailBlocks.length
            ? `<details class="card-details">
                <summary>Details${changedFiles.length ? ` · ${changedFiles.length} file(s)` : ""}</summary>
                <pre class="detail-pre">${escapeHtml(detailBlocks.join("\n\n"))}</pre>
              </details>`
            : ""
        }
      </div>
    </div>
  `;
}

function renderCancelled(reason?: string): void {
  stopTimer();
  root.innerHTML = `
    <div class="prism-shell">
      <div class="prism-hairline"></div>
      <div class="card-body">
        <div class="card-top">
          <div class="card-left">
            <span class="prism-mark">◈ CODEX</span>
            <span class="pill pill-err">CANCELLED</span>
            ${lastInputArgs.model ? `<span class="pill pill-mono pill-model">${escapeHtml(lastInputArgs.model)}</span>` : ""}
          </div>
        </div>
        ${reason ? `<div class="err-box">${escapeHtml(reason)}</div>` : ""}
      </div>
    </div>
  `;
}

const app = new App({ name: "Codex Call Card", version: "1.0.0" }, {});
app.ontoolinput = ({ arguments: args }) => renderLoading(args || {});
app.ontoolresult = (result) => renderResult(result);
app.ontoolcancelled = ({ reason }) => renderCancelled(reason);
bindThemeLifecycle(app);

await app.connect();
applyThemeFromContext(app.getHostContext());
