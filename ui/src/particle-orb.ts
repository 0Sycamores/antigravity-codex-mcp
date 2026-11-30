/**
 * High-DPI 3D rotating constellation particle orb (inspired by Antigravity thinking sphere).
 * Adapts automatically to light/dark themes and switches physics between idle, running, and error states.
 */

export type OrbState = "idle" | "running" | "error";

interface Point3D {
  x: number;
  y: number;
  z: number;
  phase: number;
  radius: number;
}

function generateFibonacciSphere(count: number): Point3D[] {
  const points: Point3D[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const ringRadius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    points.push({
      x: Math.cos(theta) * ringRadius,
      y,
      z: Math.sin(theta) * ringRadius,
      phase: (i * 0.73) % (Math.PI * 2),
      radius: i % 5 === 0 ? 1.85 : i % 3 === 0 ? 1.35 : 0.95,
    });
  }
  return points;
}

export class ParticleOrb {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private points: Point3D[];
  private state: OrbState = "idle";
  private size: number;
  private rafId = 0;
  private angleY = 0;
  private angleX = 0.28;
  private lastTime = 0;
  private speed = 0.35;
  private reducedMotion: boolean;

  constructor(canvas: HTMLCanvasElement, size = 48, pointCount = 30) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context unavailable");
    this.ctx = ctx;
    this.size = size;
    this.points = generateFibonacciSphere(pointCount);
    this.reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.setupCanvas();
    this.start();
  }

  private setupCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(this.size * dpr);
    this.canvas.height = Math.round(this.size * dpr);
    this.canvas.style.width = `${this.size}px`;
    this.canvas.style.height = `${this.size}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public setState(next: OrbState): void {
    this.state = next;
  }

  public start(): void {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.draw(now / 1000, dt);
      if (!this.reducedMotion) {
        this.rafId = window.requestAnimationFrame(tick);
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private resolvePalette(): { dot: string; accent: string; line: string } {
    const isDark = document.documentElement.dataset.theme === "dark";
    if (this.state === "error") {
      return isDark
        ? { dot: "248, 113, 113", accent: "252, 165, 165", line: "248, 113, 113" }
        : { dot: "220, 38, 38", accent: "239, 68, 68", line: "220, 38, 38" };
    }
    if (isDark) {
      return this.state === "running"
        ? { dot: "226, 232, 240", accent: "96, 165, 250", line: "148, 163, 184" }
        : { dot: "203, 213, 225", accent: "148, 163, 184", line: "148, 163, 184" };
    }
    // Light theme: refined graphite dots & silver-hairline edges (matching native Antigravity aesthetic)
    return this.state === "running"
      ? { dot: "30, 41, 59", accent: "37, 99, 235", line: "100, 116, 139" }
      : { dot: "51, 65, 85", accent: "100, 116, 139", line: "148, 163, 184" };
  }

  private draw(t: number, dt: number): void {
    const ctx = this.ctx;
    const size = this.size;
    const cx = size / 2;
    const cy = size / 2;
    const targetSpeed = this.state === "running" ? 1.15 : this.state === "error" ? 0.5 : 0.24;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 4);

    if (!this.reducedMotion) {
      this.angleY += dt * this.speed;
      this.angleX = 0.26 + Math.sin(t * (this.state === "running" ? 0.9 : 0.35)) * 0.24;
    }

    ctx.clearRect(0, 0, size, size);

    const breathe = this.state === "running" ? 1 + Math.sin(t * 2.6) * 0.045 : 1 + Math.sin(t * 1.1) * 0.015;
    const sphereR = size * 0.385 * breathe;
    const cosY = Math.cos(this.angleY);
    const sinY = Math.sin(this.angleY);
    const cosX = Math.cos(this.angleX);
    const sinX = Math.sin(this.angleX);

    const projected = this.points.map((p, idx) => {
      // Subtle organic jitter when actively running
      const wobble = this.state === "running" ? 1 + Math.sin(t * 3.2 + p.phase) * 0.04 : 1;
      const px = p.x * wobble;
      const py = p.y * wobble;
      const pz = p.z * wobble;

      // Rotate around Y then X
      const x1 = px * cosY - pz * sinY;
      const z1 = px * sinY + pz * cosY;
      const y2 = py * cosX - z1 * sinX;
      const z2 = py * sinX + z1 * cosX;

      const perspective = 2.6 / (2.6 - z2);
      const sx = cx + x1 * sphereR * perspective;
      const sy = cy + y2 * sphereR * perspective;
      const depth = (z2 + 1) / 2; // 0 (back) -> 1 (front)
      return { sx, sy, x: x1, y: y2, z: z2, depth, radius: p.radius, idx };
    });

    const palette = this.resolvePalette();
    const maxDistSq = 0.78 * 0.78;

    // 1. Draw delicate constellation edges
    ctx.lineWidth = 0.65;
    for (let i = 0; i < projected.length; i++) {
      const a = projected[i];
      for (let j = i + 1; j < projected.length; j++) {
        const b = projected[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq > maxDistSq) continue;

        const proximity = 1 - Math.sqrt(distSq) / 0.78;
        const avgDepth = (a.depth + b.depth) * 0.5;
        const alpha = proximity * (0.06 + avgDepth * 0.34);
        ctx.strokeStyle = `rgba(${palette.line}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    }

    // 2. Sort back-to-front and draw crisp nodes
    projected.sort((a, b) => a.z - b.z);
    for (const p of projected) {
      const isAccent = this.state === "running" && p.idx % 6 === 0;
      const alpha = 0.14 + p.depth * 0.82;
      const r = p.radius * (0.58 + p.depth * 0.58) * (size / 48);

      if (isAccent && p.depth > 0.55) {
        const glow = 0.12 + 0.1 * Math.sin(t * 4 + p.idx);
        ctx.fillStyle = `rgba(${palette.accent}, ${glow.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = `rgba(${isAccent ? palette.accent : palette.dot}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
