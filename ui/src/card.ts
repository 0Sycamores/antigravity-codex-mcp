import { App } from "@modelcontextprotocol/ext-apps";
import {
  applyThemeFromContext, bindThemeLifecycle, cacheHitRate, copyWithFeedback, escapeHtml,
  extractStructuredPayload, formatDuration, formatTokens, openFileInAuxPane, PRISM_BASE_CSS,
  PRISM_SVG, renderColorizedDiff, renderEffortPips, renderFileChips, renderModelBadge,
  renderTokenBreakdown, renderTokenVial, shortCwd, type CodexCallPayload,
} from "./shared.js";

const CARD_CSS = `
${PRISM_BASE_CSS}
.card-body { display: grid; gap: 8px; padding: 9px 12px; }
.card-top { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px 12px; }
.prism-mark { display: inline-flex; align-items: center; gap: 5px; font-weight: 750; letter-spacing: .08em; }
.prism-mark .prism-logo { width: 21px; height: 21px; }
.card-right { font-size: 11px; color: var(--prism-text-muted); }
.prompt-line { color: var(--prism-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vial-row { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 9px; }
.vial-row .vial-track { flex: 1 1 90px; }
.vial-total { font-size: 11px; color: var(--prism-text-muted); }
.cache-pill { color: var(--prism-accent-info); }
.card-details { border-top: 1px solid var(--prism-border); padding-top: 6px; }
.card-details > summary { cursor: pointer; font-weight: 650; color: var(--prism-text-muted); }
.card-details .tablist { margin: 7px 0 6px; }
.card-meta { margin: 0 0 6px; display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 10px; }
.card-meta dt { color: var(--prism-text-muted); }
.card-meta dd { margin: 0; }
.err-box {
  padding: 7px 8px;
  border-radius: 7px;
  color: var(--prism-accent-err);
  background: color-mix(in srgb, var(--prism-accent-err) 10%, transparent);
  overflow-wrap: anywhere;
}
`;

const root = document.getElementById("app") as HTMLDivElement;
const style = document.createElement("style");
style.textContent = CARD_CSS;
document.head.append(style);

interface CallInput {
  model?: string;
  reasoning_effort?: string;
  sandbox?: string;
  cwd?: string;
  prompt?: string;
}

let lastInputArgs: CallInput = {};
let resultCwd = "";
let resultThreadId = "";
let activeTimer: number | undefined;

function renderCard(
  data: CodexCallPayload, status: "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED",
  body: string, elapsedHtml: string,
): void {
  const isRunning = status === "RUNNING";
  const statusClass = isRunning ? "pill-run" : status === "COMPLETED" ? "pill-ok" : "pill-err";
  const cwd = data.cwd || lastInputArgs.cwd || "";
  root.innerHTML = `
    <div class="prism-shell">
      <div class="prism-hairline ${isRunning ? "is-running" : ""}"></div>
      <div class="card-body">
        <div class="card-top">
          <div class="controls">
            <span class="prism-mark">${PRISM_SVG} CODEX</span>
            <span class="pill ${statusClass}"><span class="dot ${isRunning ? "dot-pulse" : ""}"></span>${status}</span>
            ${renderModelBadge(data.model || lastInputArgs.model)}
            ${renderEffortPips(data.reasoning_effort || lastInputArgs.reasoning_effort)}
            ${data.sandbox ? `<span class="pill">${escapeHtml(data.sandbox)}</span>` : ""}
          </div>
          <div class="controls card-right mono">
            ${cwd ? `<span title="${escapeHtml(cwd)}">${escapeHtml(shortCwd(cwd))}</span>` : ""}
            ${elapsedHtml}
          </div>
        </div>
        ${body}
      </div>
    </div>`;
}

function startTimer(elapsed = 0): void {
  const clock = document.getElementById("live-elapsed");
  if (!clock) return;
  const started = performance.now() - elapsed;
  activeTimer = window.setInterval(() => { clock.textContent = formatDuration(performance.now() - started); }, 200);
}

function renderLoading(args: CallInput): void {
  window.clearInterval(activeTimer);
  lastInputArgs = args;
  const prompt = escapeHtml(args.prompt);
  renderCard(args, "RUNNING", prompt ? `<div class="prompt-line" title="${prompt}">${prompt}</div>` : "",
    '<span id="live-elapsed">0ms</span>');
  startTimer();
}

const detailsTabs = ["Summary", "Diff", "Meta"];

function renderDetails(data: CodexCallPayload, output: string): string {
  const count = data.changed_files?.length ?? 0;
  return `
    <details class="card-details">
      <summary>Details${count ? ` · ${count} ${count === 1 ? "file" : "files"}` : ""}</summary>
      <div class="tablist" role="tablist" aria-label="Call details">
        ${detailsTabs.map((label, i) => `<button type="button" class="tab-button" role="tab"
          id="tab-${i}" aria-controls="detail-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${label}</button>`).join("")}
      </div>
      <div id="detail-0" role="tabpanel" aria-labelledby="tab-0" tabindex="0">
        ${output ? `<pre class="detail-pre">${escapeHtml(output)}</pre>` : '<span class="muted">No output yet</span>'}
      </div>
      <div id="detail-1" role="tabpanel" aria-labelledby="tab-1" tabindex="0" hidden>
        ${data.diff_stat?.trim() ? renderColorizedDiff(data.diff_stat)
          : `<span class="muted">${count ? "No diff stat available" : "No file changes"}</span>`}
      </div>
      <div id="detail-2" role="tabpanel" aria-labelledby="tab-2" tabindex="0" hidden>
        <dl class="card-meta">
          <dt>Thread ID</dt><dd class="controls"><span class="mono">${escapeHtml(resultThreadId || "—")}</span>
            ${resultThreadId ? '<button type="button" class="btn" id="copy-thread">Copy Thread ID</button>' : ""}</dd>
          <dt>Working directory</dt><dd class="mono">${escapeHtml(resultCwd || "—")}</dd>
          <dt>Turn ID</dt><dd class="mono">${escapeHtml(data.turn_id || "—")}</dd>
        </dl>
        <div class="tokens">${renderTokenBreakdown(data.token_usage)}</div>
      </div>
    </details>`;
}

function renderResult(result: Parameters<NonNullable<App["ontoolresult"]>>[0]): void {
  window.clearInterval(activeTimer);
  const payload = extractStructuredPayload<CodexCallPayload>(result);
  const data = { ...payload, ...payload?.result };
  const status = data.status === "cancelled" ? "CANCELLED"
    : result.isError || data.status === "failed" ? "FAILED"
    : data.status === "running" ? "RUNNING" : "COMPLETED";
  const firstText = result.content?.find((block) => block.type === "text");
  const output = data.text || data.summary_preview || data.error || firstText?.text || "";
  resultCwd = data.cwd || lastInputArgs.cwd || "";
  resultThreadId = data.thread_id || "";
  const elapsed = formatDuration(data.duration_ms ?? data.elapsed_ms);
  const usage = data.token_usage;
  const body = `
    ${usage ? `<div class="vial-row">
      ${renderTokenVial(usage)}
      <span class="mono vial-total">${formatTokens(usage.total_tokens)} tokens</span>
      <span class="pill cache-pill">${cacheHitRate(usage).toFixed(1)}% cache hit</span>
    </div>` : ""}
    ${renderFileChips(data.changed_files)}
    ${data.error ? `<div class="err-box">${escapeHtml(data.error)}</div>` : ""}
    ${renderDetails(data, output)}`;
  renderCard(data, status, body, status === "RUNNING" ? `<span id="live-elapsed">${elapsed}</span>` : elapsed);
  if (status === "RUNNING") startTimer(data.elapsed_ms);
}

const app = new App({ name: "Codex Call Card", version: "1.2.0" }, {});

root.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest("button");
  if (!button) return;
  if (button.dataset.file) void openFileInAuxPane(app, resultCwd, button.dataset.file);
  if (button.id === "copy-thread") void copyWithFeedback(resultThreadId, "Thread ID");
  if (button.getAttribute("role") === "tab") {
    root.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab === button));
      tab.tabIndex = tab === button ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")!)!.hidden = tab !== button;
    });
  }
});
root.addEventListener("keydown", (event) => {
  const target = event.target as HTMLElement;
  if (target.getAttribute("role") !== "tab") return;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const index = tabs.indexOf(target as HTMLButtonElement);
  const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
    : event.key === "ArrowRight" ? (index + 1) % tabs.length
    : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : -1;
  if (next < 0) return;
  event.preventDefault();
  tabs[next].click();
  tabs[next].focus();
});

app.ontoolinput = ({ arguments: args }) => renderLoading(args || {});
app.ontoolresult = renderResult;
app.ontoolcancelled = ({ reason }) => {
  window.clearInterval(activeTimer);
  renderCard({}, "CANCELLED", reason ? `<div class="err-box">${escapeHtml(reason)}</div>` : "", "");
};
bindThemeLifecycle(app);

await app.connect();
applyThemeFromContext(app.getHostContext());
