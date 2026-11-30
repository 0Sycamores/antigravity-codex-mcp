import { App } from "@modelcontextprotocol/ext-apps";
import { onLangChange, t, toggleLang } from "./i18n.js";
import { ParticleOrb, type OrbState } from "./particle-orb.js";
import {
  applyThemeFromContext,
  escapeHtml,
  extractStructuredPayload,
  formatClockTime,
  formatDuration,
  formatTokens,
  FROSTED_BASE_CSS,
  openFileInAuxPane,
  renderFileChips,
  renderLangButton,
  shortCwd,
  showToast,
  type TelemetryRecord,
  type TelemetrySnapshot,
} from "./shared.js";

const SIDEBAR_CSS = `
${FROSTED_BASE_CSS}
body { padding: 10px; }
.sb-card { display: grid; gap: 11px; padding: 13px 14px; }
.sb-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sb-head-left { display: flex; align-items: center; gap: 7px; }
.sb-head-title { font-size: 12px; font-weight: 600; color: var(--fg-muted); }
.sb-badge {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 20px; height: 18px; padding: 0 6px; border-radius: 999px;
  font-size: 11px; font-weight: 600; background: var(--fg-surface-2); color: var(--fg-muted);
}
.sb-hero { display: flex; align-items: center; gap: 12px; }
.sb-orb { width: 50px; height: 50px; flex: none; display: grid; place-items: center; }
.sb-info { flex: 1; min-width: 0; display: grid; gap: 3px; }
.sb-title-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.sb-title { font-size: 14.5px; font-weight: 650; color: var(--fg-text); letter-spacing: -0.01em; }
.sb-meta { font-size: 11.5px; color: var(--fg-muted); flex: none; }
.sb-prompt { font-size: 12px; color: var(--fg-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.dot-progress { display: flex; align-items: center; gap: 6px; padding: 2px 0; }
.dot-pill {
  height: 7px; border-radius: 999px; background: var(--fg-text); opacity: 0.78;
  transition: width 260ms ease;
}
.dot-pill.is-running {
  background: var(--fg-accent); opacity: 0.92;
  animation: sb-breathe 1.8s ease-in-out infinite;
}
.dot-pill.is-done { background: var(--fg-ok); opacity: 0.85; }
.dot-pill.is-failed { background: var(--fg-err); opacity: 0.85; }
@keyframes sb-breathe { 0%, 100% { opacity: 0.95; } 50% { opacity: 0.55; } }
.dot-ticks { display: flex; flex: 1; justify-content: space-between; align-items: center; gap: 4px; }
.dot-tick { width: 4px; height: 4px; border-radius: 50%; background: var(--fg-border-strong); }
.dot-tick.is-done { background: var(--fg-accent); opacity: 0.7; }

.step-list { display: grid; gap: 3px; }
.step-item {
  display: flex; align-items: center; gap: 8px;
  padding: 5px 8px; border-radius: 8px;
  font-size: 12px; color: var(--fg-muted);
}
.step-item.is-active { background: var(--fg-surface-2); color: var(--fg-text); font-weight: 550; }
.step-icon { width: 14px; height: 14px; flex: none; display: grid; place-items: center; font-size: 11px; }
.step-spinner {
  width: 12px; height: 12px; border-radius: 50%;
  border: 1.6px solid var(--fg-border-strong); border-top-color: var(--fg-text);
  animation: sb-spin 0.9s linear infinite;
}
@keyframes sb-spin { to { transform: rotate(360deg); } }
.step-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.sb-files { display: grid; gap: 6px; padding-top: 2px; }
.sb-files-title { font-size: 11px; font-weight: 600; color: var(--fg-subtle); }
.sb-err {
  padding: 8px 10px; border-radius: var(--fg-radius-sm);
  background: color-mix(in srgb, var(--fg-err) 10%, transparent);
  color: var(--fg-err); font-size: 11.5px; overflow-wrap: anywhere;
}
.sb-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding-top: 9px; border-top: 1px solid var(--fg-border);
  font-size: 11.5px; color: var(--fg-subtle);
}
`;

const style = document.createElement("style");
style.textContent = SIDEBAR_CSS;
document.head.append(style);

const root = document.getElementById("app") as HTMLDivElement;
const app = new App({ name: "Codex Status", version: "2.1.0" }, {});

let snapshot: TelemetrySnapshot | null = null;
let orb: ParticleOrb | null = null;
let liveStartMono: number | null = null;
let liveCallId: string | null = null;
let liveHasSteps = false;
let currentCwd = "";

function mountShell(): void {
  orb?.destroy();
  orb = null;
  root.innerHTML = `
    <section class="fg-shell sb-card">
      <div class="sb-head">
        <div class="sb-head-left">
          <span class="sb-head-title" id="sb-head-title">${escapeHtml(t("sidebarHeader"))}</span>
          <span class="sb-badge mono tabular" id="sb-count">0</span>
        </div>
        <div class="controls">
          ${renderLangButton()}
        </div>
      </div>
      <div class="sb-hero">
        <div class="sb-orb"><canvas id="sb-orb-canvas" aria-hidden="true"></canvas></div>
        <div class="sb-info">
          <div class="sb-title-row">
            <span class="sb-title" id="sb-title">${escapeHtml(t("orbIdle"))}</span>
            <span class="sb-meta mono tabular" id="sb-meta"></span>
          </div>
          <div class="sb-prompt" id="sb-prompt">${escapeHtml(t("orbIdleSub"))}</div>
        </div>
      </div>
      <div id="sb-progress"></div>
      <div id="sb-steps"></div>
      <div id="sb-files"></div>
      <div id="sb-err"></div>
      <div class="sb-foot mono tabular" id="sb-foot"></div>
    </section>`;

  const canvas = document.getElementById("sb-orb-canvas") as HTMLCanvasElement | null;
  if (canvas) {
    try {
      orb = new ParticleOrb(canvas, 50, 30);
    } catch {
      orb = null;
    }
  }
  renderState();
}

function renderRecord(rec: TelemetryRecord | null, isRunning: boolean): void {
  const countEl = document.getElementById("sb-count");
  const titleEl = document.getElementById("sb-title");
  const metaEl = document.getElementById("sb-meta");
  const promptEl = document.getElementById("sb-prompt");
  const progEl = document.getElementById("sb-progress");
  const stepsEl = document.getElementById("sb-steps");
  const filesEl = document.getElementById("sb-files");
  const errEl = document.getElementById("sb-err");
  const footEl = document.getElementById("sb-foot");

  if (!rec) {
    orb?.setState("idle");
    liveStartMono = null;
    liveCallId = null;
    currentCwd = "";
    if (countEl) countEl.textContent = "0";
    if (titleEl) titleEl.textContent = t("orbIdle");
    if (metaEl) metaEl.textContent = "";
    if (promptEl) promptEl.textContent = t("orbIdleSub");
    if (progEl) progEl.innerHTML = "";
    if (stepsEl) stepsEl.innerHTML = "";
    if (filesEl) filesEl.innerHTML = "";
    if (errEl) errEl.innerHTML = "";
    if (footEl) footEl.innerHTML = "";
    return;
  }

  currentCwd = rec.cwd || "";
  const steps = rec.steps || [];
  const state: OrbState = isRunning ? "running" : rec.status === "completed" ? "completed" : "failed";
  orb?.setState(state);

  if (countEl) countEl.textContent = String(steps.length || (isRunning ? 1 : 0));

  if (isRunning) {
    liveCallId = rec.call_id;
    liveStartMono = performance.now() - (rec.elapsed_ms || 0);
    liveHasSteps = steps.length > 0;
    const elapsed = formatDuration(rec.elapsed_ms || 0);
    const pct = Math.min(92, 16 + steps.length * 14);
    if (titleEl) {
      titleEl.textContent = liveHasSteps ? t("orbRunning", { time: elapsed }) : t("orbWaiting", { time: elapsed });
    }
    if (metaEl) metaEl.textContent = `${rec.model || "codex"} · ${pct}%`;
    if (progEl) {
      const ticks = 12;
      const done = Math.max(1, Math.round((pct / 100) * ticks));
      progEl.innerHTML = `<div class="dot-progress">
        <div class="dot-pill is-running" style="width:${Math.max(18, Math.round(pct * 0.48))}%"></div>
        <div class="dot-ticks">${Array.from({ length: ticks }, (_, i) => `<span class="dot-tick ${i < done ? "is-done" : ""}"></span>`).join("")}</div>
      </div>`;
    }
  } else {
    liveStartMono = null;
    liveCallId = null;
    if (titleEl) titleEl.textContent = state === "completed" ? t("orbCompleted") : t("orbFailed");
    if (metaEl) metaEl.textContent = `${rec.model || "codex"} · ${formatDuration(rec.duration_ms)}`;
    if (progEl) {
      progEl.innerHTML = `<div class="dot-progress">
        <div class="dot-pill ${state === "completed" ? "is-done" : "is-failed"}" style="width:100%"></div>
      </div>`;
    }
  }

  if (promptEl) {
    promptEl.textContent = rec.prompt_preview || rec.progress_note || shortCwd(rec.cwd);
    promptEl.title = rec.prompt_preview || rec.cwd || "";
  }

  if (stepsEl) {
    const shown = steps.slice(-6);
    stepsEl.innerHTML = shown.length
      ? `<div class="step-list">${shown
          .map((step, i) => {
            const active = isRunning && i === shown.length - 1;
            return `<div class="step-item ${active ? "is-active" : ""}">
              <span class="step-icon">${active ? '<span class="step-spinner"></span>' : "✓"}</span>
              <span class="step-label" title="${escapeHtml(step.label)}">${escapeHtml(step.label)}</span>
              <span class="mono subtle" style="font-size:10.5px;">${escapeHtml(formatClockTime(step.ts))}</span>
            </div>`;
          })
          .join("")}</div>`
      : "";
  }

  if (filesEl) {
    filesEl.innerHTML =
      !isRunning && rec.changed_files?.length
        ? `<div class="sb-files"><span class="sb-files-title">${escapeHtml(t("sidebarFilesLabel"))}</span>${renderFileChips(rec.changed_files)}</div>`
        : "";
  }

  if (errEl) {
    errEl.innerHTML = rec.error ? `<div class="sb-err">${escapeHtml(rec.error)}</div>` : "";
  }

  if (footEl) {
    const left = [rec.sandbox, rec.token_usage ? `${formatTokens(rec.token_usage.total_tokens)} tok` : ""]
      .filter(Boolean)
      .join(" · ");
    const right =
      isRunning && rec.job_id
        ? `<button type="button" class="btn btn-danger" data-cancel="${escapeHtml(rec.job_id)}">${escapeHtml(t("cancel"))}</button>`
        : `<span>${escapeHtml(shortCwd(rec.cwd))}</span>`;
    footEl.innerHTML = `<span>${escapeHtml(left || rec.tool)}</span>${right}`;
  }
}

function renderState(): void {
  if (!snapshot) return;
  const active = snapshot.active_calls[0];
  if (active) {
    renderRecord(active, true);
    return;
  }
  const latest = snapshot.history[0] || null;
  renderRecord(latest, false);
}

async function fetchTelemetry(): Promise<void> {
  try {
    const res = await app.callServerTool({ name: "codex_get_telemetry", arguments: { limit: 5 } });
    const data = extractStructuredPayload<TelemetrySnapshot>(res);
    if (data) {
      snapshot = data;
      renderState();
    }
  } catch {
    // Ignore transient polling failures.
  }
}

root.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest("button");
  if (!button) return;
  if (button.hasAttribute("data-toggle-lang")) {
    toggleLang();
    return;
  }
  if (button.dataset.file) {
    await openFileInAuxPane(app, currentCwd, button.dataset.file);
    return;
  }
  if (button.dataset.cancel) {
    button.disabled = true;
    button.textContent = t("cancelling");
    await app.callServerTool({ name: "codex_cancel_task", arguments: { job_id: button.dataset.cancel } });
    showToast(t("cancelledToast"));
    await fetchTelemetry();
  }
});

onLangChange(() => mountShell());

window.setInterval(() => {
  if (liveStartMono === null || !liveCallId) return;
  const titleEl = document.getElementById("sb-title");
  if (!titleEl) return;
  const elapsed = formatDuration(performance.now() - liveStartMono);
  titleEl.textContent = liveHasSteps ? t("orbRunning", { time: elapsed }) : t("orbWaiting", { time: elapsed });
}, 250);

window.setInterval(() => void fetchTelemetry(), 2500);

app.ontoolresult = (result) => {
  const data = extractStructuredPayload<TelemetrySnapshot>(result);
  if (data) {
    snapshot = data;
    renderState();
  }
};

app.onhostcontextchanged = (ctx) => {
  applyThemeFromContext(ctx);
  orb?.redraw();
};

mountShell();
await app.connect();
applyThemeFromContext(app.getHostContext());
orb?.redraw();
void fetchTelemetry();
