import {
  applyDocumentTheme,
  applyHostStyleVariables,
  type App,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import { unknown as unknownResult } from "zod/v4-mini";

export const PRISM_SVG = `<svg class="prism-logo" viewBox="0 0 32 32" aria-hidden="true">
  <path d="M16 2 30 27 16 30 2 27Z" fill="#15142a" stroke="#8b7fb9" stroke-linejoin="round"/>
  <path d="M16 2 16 20 2 27Z" fill="#38305d"/>
  <path d="M16 2 30 27 16 20Z" fill="#201c39"/>
  <path d="M2 27 16 20 16 30Z" fill="#4b679c"/>
  <path d="M16 20 30 27 16 30Z" fill="#684a8c"/>
  <path d="M16 2v18L2 27m14-7 14 7" fill="none" stroke="#b3a1ef" stroke-opacity=".7"/>
  <path d="m16 20 0 10" stroke="#80dce9" stroke-opacity=".8"/>
</svg>`;

export interface TokenUsage {
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  reasoning_output_tokens: number;
  total_tokens: number;
}

export interface ChangedFile {
  path: string;
  status: string;
}

export interface CallStep {
  ts: string;
  kind: string;
  label: string;
}

export interface TelemetryDay {
  date: string;
  label: string;
  calls: number;
  tokens: number;
  failed: number;
}

export interface CodexCallPayload {
  tool?: string;
  status?: string;
  job_id?: string;
  thread_id?: string;
  turn_id?: string;
  model?: string;
  reasoning_effort?: string;
  sandbox?: string;
  cwd?: string;
  duration_ms?: number;
  elapsed_ms?: number;
  token_usage?: TokenUsage | null;
  text?: string;
  summary_preview?: string;
  prompt_preview?: string;
  progress_note?: string;
  steps?: CallStep[];
  changed_files?: ChangedFile[];
  diff_stat?: string;
  error?: string;
  result?: CodexCallPayload | null;
}

export interface TelemetryModelBucket {
  model: string;
  calls: number;
  completed: number;
  failed: number;
  total_tokens: number;
  total_duration_ms: number;
  avg_duration_ms: number;
  efforts: Record<string, number>;
}

export interface TelemetryRecord {
  call_id: string;
  job_id?: string | null;
  timestamp: string;
  date: string;
  tool: string;
  status: string;
  model: string;
  reasoning_effort: string;
  sandbox: string;
  cwd: string;
  thread_id?: string | null;
  duration_ms: number;
  elapsed_ms?: number;
  token_usage?: TokenUsage | null;
  prompt_preview: string;
  summary_preview: string;
  progress_note?: string;
  steps?: CallStep[];
  changed_files?: ChangedFile[];
  diff_stat?: string;
  error?: string | null;
}

export interface TelemetrySnapshot {
  active_calls: TelemetryRecord[];
  stats: {
    today_calls: number;
    total_calls: number;
    success_count: number;
    failed_count: number;
    avg_duration_ms: number;
    p95_duration_ms?: number;
    daily_7d?: TelemetryDay[];
    total_tokens: number;
    input_tokens: number;
    cached_input_tokens: number;
    output_tokens: number;
    reasoning_output_tokens: number;
    cache_hit_rate: number;
    by_model: TelemetryModelBucket[];
  };
  history: TelemetryRecord[];
  defaults: {
    default_model?: string | null;
    default_reasoning_effort?: string | null;
    codex_exe?: string | null;
  };
}

export interface ModelListPayload {
  configured_default_model?: string | null;
  models: {
    id: string;
    display_name: string;
    description: string;
    default_reasoning_effort?: string | null;
    supported_reasoning_efforts: string[];
    is_cli_default: boolean;
    is_configured_default: boolean;
  }[];
}

export interface ThreadListPayload {
  action: "list";
  count: number;
  threads: {
    thread_id: string;
    model?: string | null;
    reasoning_effort?: string | null;
    cwd: string;
    turn_count: number;
  }[];
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatDuration(ms?: number | null): string {
  if (ms === undefined || ms === null || Number.isNaN(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}m ${s}s`;
}

export function formatTokens(n?: number | null): string {
  if (n === undefined || n === null || Number.isNaN(n)) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}K`;
  return n.toLocaleString();
}

export function shortCwd(cwd?: string | null): string {
  if (!cwd) return "";
  const parts = cwd.replaceAll("\\", "/").split("/").filter(Boolean);
  if (parts.length <= 2) return cwd;
  return `…/${parts.slice(-2).join("/")}`;
}

export function applyThemeFromContext(ctx: McpUiHostContext | undefined): void {
  if (!ctx) return;
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme);
    document.documentElement.dataset.theme = ctx.theme;
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
}

export function extractStructuredPayload<T = Record<string, any>>(toolResult: any): T | null {
  if (!toolResult) return null;
  if (toolResult.structuredContent && typeof toolResult.structuredContent === "object") {
    return toolResult.structuredContent as T;
  }
  const textBlock = Array.isArray(toolResult.content)
    ? toolResult.content.find((item: any) => item?.type === "text" && typeof item.text === "string")
    : null;
  if (!textBlock) return null;
  const raw: string = textBlock.text;
  const braceIdx = raw.indexOf("{");
  if (braceIdx === -1) return null;
  try {
    return JSON.parse(raw.slice(braceIdx)) as T;
  } catch {
    return null;
  }
}

export function bindThemeLifecycle(app: App): void {
  app.onhostcontextchanged = (ctx) => applyThemeFromContext(ctx);
}

export function modelTierClass(model?: string | null): string {
  const family = model?.toLowerCase().match(/\b(astra|sol|terra|luna)\b/)?.[1];
  return `tier-${family || "neutral"}`;
}

export function renderModelBadge(model?: string | null): string {
  return `<span class="pill pill-mono pill-model ${modelTierClass(model)}">${escapeHtml(model || "default")}</span>`;
}

const effortLevels = ["low", "medium", "high", "xhigh", "max", "ultra"];

export function renderEffortPips(effort?: string | null, count?: number): string {
  const level = effortLevels.indexOf(effort?.toLowerCase() ?? "") + 1;
  return `<span class="pill effort">${level ? `<span class="effort-pips" aria-hidden="true">${'<i></i>'.repeat(level)}</span>` : ""}${escapeHtml(effort || "default")}${count === undefined ? "" : ` · ${formatTokens(count)}`}</span>`;
}

export function renderColorizedDiff(diffStat: string): string {
  const lines = diffStat.split("\n").map((line) => {
    const stat = line.match(/^(.*?)(\s+\|\s+)(.*)$/);
    const kind = line.startsWith("+") ? "diff-plus" : line.startsWith("-") ? "diff-minus" : "";
    if (kind) return `<span class="${kind}">${escapeHtml(line)}</span>`;
    const color = (value: string) => escapeHtml(value).replace(
      /\++|\u2212+|-+|\d+\s+(?:insertions?|deletions?)\([+-]\)/g,
      (match) => `<span class="${/[+]/.test(match) ? "diff-plus" : "diff-minus"}">${match}</span>`,
    );
    return stat
      ? `<span class="diff-path">${escapeHtml(stat[1])}</span>${escapeHtml(stat[2])}${color(stat[3])}`
      : color(line);
  });
  return `<pre class="detail-pre">${lines.join("\n")}</pre>`;
}

type VialUsage = Pick<TokenUsage, "input_tokens" | "cached_input_tokens" | "output_tokens">;

export function cacheHitRate(usage: VialUsage): number {
  return usage.input_tokens > 0 ? 100 * usage.cached_input_tokens / usage.input_tokens : 0;
}

export function renderTokenVial(usage: VialUsage): string {
  const cached = Math.max(0, usage.cached_input_tokens || 0);
  const input = Math.max(0, (usage.input_tokens || 0) - cached);
  const output = Math.max(0, usage.output_tokens || 0);
  const total = Math.max(1, cached + input + output);
  const label = `Cached ${formatTokens(cached)} · Uncached input ${formatTokens(input)} · Output ${formatTokens(output)}`;
  return `<div class="vial-track" role="img" aria-label="${label}" title="${label}">
    <span class="vial-seg-cached" style="width:${100 * cached / total}%"></span>
    <span class="vial-seg-input" style="width:${100 * input / total}%"></span>
    <span class="vial-seg-output" style="width:${100 * output / total}%"></span>
  </div>`;
}

export function renderTokenBreakdown(usage?: TokenUsage | null): string {
  if (!usage) return "Token usage unavailable";
  return [
    ["Total", usage.total_tokens], ["Input", usage.input_tokens],
    ["Cached input", usage.cached_input_tokens], ["Output", usage.output_tokens],
    ["Reasoning output", usage.reasoning_output_tokens],
  ].map(([label, tokens]) => `<span>${label} <b>${Number(tokens ?? 0).toLocaleString()}</b></span>`).join("");
}

export function renderFileChips(files?: ChangedFile[]): string {
  if (!files?.length) return "";
  return `<div class="chips">${files.map(({ path, status }) => `
    <button type="button" class="file-chip" data-file="${escapeHtml(path)}" title="Open ${escapeHtml(path)}">
      <span class="file-status">${escapeHtml(status)}</span>${escapeHtml(path)}
    </button>`).join("")}</div>`;
}

let toastTimer: number | undefined;

export function showToast(message: string, persist = false): void {
  let toast = document.getElementById("prism-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "prism-toast";
    toast.setAttribute("role", "status");
    document.body.append(toast);
  }
  window.clearTimeout(toastTimer);
  toast.hidden = false;
  toast.textContent = message;
  if (!persist) toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3200);
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // Embedded hosts can deny clipboard API access.
  }
  const focused = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;opacity:0";
  document.body.append(field);
  field.select();
  try {
    if (!document.execCommand("copy")) throw new Error("Clipboard unavailable");
  } finally {
    field.remove();
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  }
}

export async function copyWithFeedback(text: string, label: string): Promise<void> {
  try {
    await copyText(text);
    showToast(`${label} copied`);
  } catch {
    showToast(`Clipboard unavailable. ${label}: ${text}`, true);
  }
}

function resolveFile(cwd: string, relPath: string): { uri: string; path: string } | null {
  const slash = (value: string) => value.replaceAll("\\", "/");
  const absolute = /^(?:[a-z]:\/|\/)/i;
  const file = slash(relPath);
  const full = absolute.test(file) ? file : `${slash(cwd).replace(/\/$/, "")}/${file}`;
  if (!absolute.test(file) && !absolute.test(slash(cwd))) return null;
  const drive = /^[a-z]:\//i.test(full);
  const unc = full.startsWith("//");
  const encoded = full.split("/").map((part, i) =>
    drive && i === 0 ? part : encodeURIComponent(part),
  ).join("/");
  const url = new URL(`file:${drive ? "///" : unc ? "" : "//"}${encoded}`);
  const path = decodeURIComponent(url.pathname);
  return {
    uri: url.href,
    path: drive ? path.slice(1).replaceAll("/", "\\") : unc
      ? `\\\\${url.host}${path.replaceAll("/", "\\")}`
      : path,
  };
}

const auxPaneResult = unknownResult();

export async function openFileInAuxPane(app: App, cwd: string, relPath: string): Promise<void> {
  let file: ReturnType<typeof resolveFile> = null;
  try {
    file = resolveFile(cwd, relPath);
    if (file) {
      const request = {
        method: "com.google.antigravity/toggle-aux-pane",
        params: { tabType: "fileView", uri: file.uri },
      };
      // The vendor method is outside the SDK's standard AppRequest union.
      const result = await app.request(request as unknown as Parameters<App["request"]>[0], auxPaneResult, { timeout: 2500 });
      if (result && typeof result === "object" && "success" in result && result.success === false) {
        throw new Error("File view unavailable");
      }
      showToast("Opened in file view");
      return;
    }
  } catch {
    // Hosts without the vendor method can still use the file path.
  }
  await copyWithFeedback(file?.path || relPath, "File path");
}

export const PRISM_BASE_CSS = `
:root {
  --prism-bg: var(--color-background-primary, #f7f8fb);
  --prism-surface: var(--color-background-secondary, rgba(255, 255, 255, 0.88));
  --prism-surface-muted: var(--color-background-tertiary, rgba(241, 245, 249, 0.9));
  --prism-text: var(--color-text-primary, #111827);
  --prism-text-muted: var(--color-text-secondary, #4b5563);
  --prism-text-subtle: var(--color-text-tertiary, #6b7280);
  --prism-border: var(--color-border-primary, rgba(15, 23, 42, 0.1));
  --prism-accent-info: var(--color-text-info, #2563eb);
  --prism-accent-ok: var(--color-text-success, #059669);
  --prism-accent-warn: var(--color-text-warning, #d97706);
  --prism-accent-err: var(--color-text-danger, #dc2626);
  --prism-font: var(--font-sans, "Inter", "Segoe UI", system-ui, -apple-system, sans-serif);
  --prism-mono: ui-monospace, "Cascadia Code", "JetBrains Mono", Consolas, monospace;
}

html[data-theme="dark"] {
  --prism-bg: var(--color-background-primary, #0b0c10);
  --prism-surface: var(--color-background-secondary, rgba(18, 20, 28, 0.92));
  --prism-surface-muted: var(--color-background-tertiary, rgba(27, 30, 42, 0.86));
  --prism-text: var(--color-text-primary, #f3f4f6);
  --prism-text-muted: var(--color-text-secondary, #cbd5e1);
  --prism-text-subtle: var(--color-text-tertiary, #94a3b8);
  --prism-border: var(--color-border-primary, rgba(148, 163, 184, 0.16));
  --prism-accent-info: var(--color-text-info, #60a5fa);
  --prism-accent-ok: var(--color-text-success, #34d399);
  --prism-accent-warn: var(--color-text-warning, #fbbf24);
  --prism-accent-err: var(--color-text-danger, #f87171);
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  padding: 0;
  background: transparent;
  color: var(--prism-text);
  font-family: var(--prism-font);
  font-size: 12.5px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}

.prism-shell {
  position: relative;
  border: 1px solid var(--prism-border);
  border-radius: 12px;
  background: var(--prism-surface);
  overflow: hidden;
  backdrop-filter: blur(12px);
}

.prism-hairline {
  height: 2px;
  width: 100%;
  background: linear-gradient(90deg, #38bdf8, #818cf8, #c084fc, #34d399);
}

.prism-hairline.is-running {
  background-size: 200% 100%;
  animation: prism-flow 1.8s linear infinite;
}

@keyframes prism-flow {
  0% { background-position: 0% 50%; }
  100% { background-position: 200% 50%; }
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  border: 1px solid var(--prism-border);
  background: var(--prism-surface-muted);
  color: var(--prism-text-muted);
  white-space: nowrap;
}

.pill-mono {
  font-family: var(--prism-mono);
  font-weight: 600;
}

.tier-astra { --tier-ink: light-dark(#6e38af, #ceb0ff); --tier-glow: #ac72ed; }
.tier-sol { --tier-ink: light-dark(#185998, #8ad9f6); --tier-glow: #46b8eb; }
.tier-terra { --tier-ink: light-dark(#146749, #7de9b6); --tier-glow: #43c894; }
.tier-luna { --tier-ink: light-dark(#8e510c, #ffd287); --tier-glow: #edb35c; }
.tier-neutral { --tier-ink: var(--prism-text-muted); --tier-glow: #939ab5; }

.pill-model {
  color: var(--tier-ink);
  border-color: color-mix(in srgb, var(--tier-glow) 36%, var(--prism-border));
  background: color-mix(in srgb, var(--tier-glow) 12%, transparent);
}

.pill-ok {
  color: var(--prism-accent-ok);
  border-color: color-mix(in srgb, var(--prism-accent-ok) 35%, transparent);
  background: color-mix(in srgb, var(--prism-accent-ok) 11%, transparent);
}

.pill-run {
  color: var(--prism-accent-warn);
  border-color: color-mix(in srgb, var(--prism-accent-warn) 40%, transparent);
  background: color-mix(in srgb, var(--prism-accent-warn) 12%, transparent);
}

.pill-err {
  color: var(--prism-accent-err);
  border-color: color-mix(in srgb, var(--prism-accent-err) 40%, transparent);
  background: color-mix(in srgb, var(--prism-accent-err) 12%, transparent);
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  display: inline-block;
  background: currentColor;
}

.dot-pulse {
  animation: pulse-dot 1.2s ease-in-out infinite;
}

@keyframes pulse-dot {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.8); }
}

.vial-track {
  display: flex;
  width: 100%;
  height: 6px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--prism-surface-muted);
  border: 1px solid var(--prism-border);
}

.vial-seg-cached { background: linear-gradient(90deg, #2178b9, #54d6f2); }
.vial-seg-input { background: linear-gradient(90deg, #6955c8, #b39aff); }
.vial-seg-output { background: linear-gradient(90deg, #2b966d, #62e3ad); }

:root { color-scheme: light; }
html[data-theme="dark"] { color-scheme: dark; }
[hidden] { display: none !important; }

.prism-logo {
  width: 26px;
  height: 26px;
  flex: none;
  filter: drop-shadow(0 0 5px #9179de55);
}

.effort { color: var(--tier-ink, var(--prism-text-muted)); }
.effort-pips { display: inline-flex; align-items: center; gap: 4px; margin: 0 2px; }
.effort-pips i {
  width: 4px;
  height: 6px;
  background: var(--tier-glow, #a181e2);
  box-shadow: 0 0 5px var(--tier-glow, #a181e2);
  transform: skew(-22deg);
}

.chips, .tokens, .controls, .tablist {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.tokens { column-gap: 12px; color: var(--prism-text-muted); }
.tokens b { color: var(--prism-text); font-family: var(--prism-mono); }

.btn, .file-chip, .tab-button {
  background: var(--prism-surface-muted);
  color: var(--prism-text);
  border: 1px solid var(--prism-border);
  border-radius: 7px;
  padding: 4px 9px;
  font: 600 11.5px var(--prism-font);
  cursor: pointer;
}
.btn:hover, .file-chip:hover, .tab-button:hover { border-color: var(--prism-accent-info); }
.btn:disabled { opacity: .6; cursor: wait; }
.btn-danger:hover { border-color: var(--prism-accent-err); color: var(--prism-accent-err); }
.tab-button[aria-selected="true"], .btn[aria-pressed="true"] {
  background: color-mix(in srgb, var(--prism-accent-info) 11%, var(--prism-surface));
  color: var(--prism-accent-info);
  border-color: color-mix(in srgb, var(--prism-accent-info) 45%, var(--prism-border));
}
.file-chip {
  padding: 3px 7px;
  font: 11px var(--prism-mono);
  text-align: left;
  max-width: 100%;
  overflow-wrap: anywhere;
}
.file-status { color: var(--prism-accent-ok); font-weight: 700; }
.muted { color: var(--prism-text-muted); }
.mono { font-family: var(--prism-mono); overflow-wrap: anywhere; }

.detail-pre {
  margin: 0;
  padding: 8px;
  border-radius: 8px;
  background: var(--prism-bg);
  border: 1px solid var(--prism-border);
  font: 11px/1.5 var(--prism-mono);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 220px;
  overflow: auto;
}
.diff-plus { color: var(--prism-accent-ok); }
.diff-minus { color: light-dark(#b41c51, #ff8dab); }
.diff-path { color: var(--prism-accent-info); }
#prism-toast {
  margin: 5px 0 0;
  padding: 5px 9px;
  border: 1px solid var(--prism-border);
  border-radius: 7px;
  background: var(--prism-surface);
  color: var(--prism-text);
  font-size: 11px;
  user-select: text;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  .prism-hairline.is-running, .dot-pulse { animation: none; }
}
`;
