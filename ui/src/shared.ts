import {
  applyDocumentTheme,
  applyHostStyleVariables,
  type App,
} from "@modelcontextprotocol/ext-apps";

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

export function applyThemeFromContext(ctx: any): void {
  if (!ctx) return;
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme);
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
  const isDark = ctx.theme === "dark";
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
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

.pill-model {
  color: var(--prism-accent-info);
  border-color: color-mix(in srgb, var(--prism-accent-info) 35%, transparent);
  background: color-mix(in srgb, var(--prism-accent-info) 11%, transparent);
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

.vial-seg-cached { background: #38bdf8; }
.vial-seg-input { background: #818cf8; }
.vial-seg-output { background: #34d399; }
`;
