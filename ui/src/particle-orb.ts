/**
 * High-DPI 4-state morphing particle orb:
 * - running:   3D rotating Fibonacci constellation sphere with depth-faded edges
 * - completed: Smoothly morphs into a crisp dotted circle ring + animated center checkmark
 * - idle:      Subtle dotted ring with a quiet center dot
 * - failed:    Coral dotted ring with a crisp center cross
 */

export type OrbState = "idle" | "running" | "completed" | "failed";

interface Point3D {
  x: number;
  y: number;
  z: number;
  phase: number;
  radius: number;
  ringAngle: number;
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
      radius: i % 5 === 0 ? 1.8 : i % 3 === 0 ? 1.3 : 0.95,
      ringAngle: (i / count) * Math.PI * 2 - Math.PI / 2,
    });
  }
  return points;
}

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - (1 - t) ** 3;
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
  private morph = 1; // 0 = 3D sphere (running), 1 = 2D dotted ring (completed / idle / failed)
  private iconProgress = 1; // 0 -> 1 stroke reveal for checkmark / cross
  private hasInitialState = false;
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
    this.schedule();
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
    if (!this.hasInitialState) {
      this.hasInitialState = true;
      this.state = next;
      this.morph = next === "running" ? 0 : 1;
      this.iconProgress = next === "completed" || next === "failed" ? 1 : 0;
      this.schedule();
      return;
    }
    if (this.state === next) {
      if (!this.rafId) this.drawFrame(performance.now() / 1000, 0.016);
      return;
    }
    const prev = this.state;
    this.state = next;
    if (next === "completed" || next === "failed") {
      this.iconProgress = prev === "running" ? 0 : 0.35;
    }
    this.schedule();
  }

  public redraw(): void {
    this.drawFrame(performance.now() / 1000, 0);
  }

  private schedule(): void {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      this.rafId = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      const keepGoing = this.drawFrame(now / 1000, dt);
      if (keepGoing && !this.reducedMotion) {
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

  private resolvePalette(): { dot: string; accent: string; line: string; ring: string; icon: string } {
    const isDark = document.documentElement.dataset.theme === "dark";
    if (this.state === "failed") {
      return isDark
        ? { dot: "248, 113, 113", accent: "252, 165, 165", line: "248, 113, 113", ring: "248, 113, 113", icon: "248, 113, 113" }
        : { dot: "220, 38, 38", accent: "239, 68, 68", line: "220, 38, 38", ring: "220, 38, 38", icon: "220, 38, 38" };
    }
    if (isDark) {
      return {
        dot: "226, 232, 240",
        accent: "96, 165, 250",
        line: "148, 163, 184",
        ring: this.state === "completed" ? "148, 163, 184" : "100, 116, 139",
        icon: "241, 245, 249",
      };
    }
    return {
      dot: "30, 41, 59",
      accent: "37, 99, 235",
      line: "100, 116, 139",
      ring: this.state === "completed" ? "148, 163, 184" : "148, 163, 184",
      icon: "30, 41, 59",
    };
  }

  private drawFrame(t: number, dt: number): boolean {
    const ctx = this.ctx;
    const size = this.size;
    const cx = size / 2;
    const cy = size / 2;
    const targetMorph = this.state === "running" ? 0 : 1;

    if (this.reducedMotion) {
      this.morph = targetMorph;
      this.iconProgress = 1;
    } else {
      const morphStep = dt * 2.4;
      if (this.morph < targetMorph) this.morph = Math.min(targetMorph, this.morph + morphStep);
      else if (this.morph > targetMorph) this.morph = Math.max(targetMorph, this.morph - morphStep);

      if (this.state === "completed" || this.state === "failed") {
        this.iconProgress = Math.min(1, this.iconProgress + dt * 2.6);
      } else {
        this.iconProgress = Math.max(0, this.iconProgress - dt * 4);
      }

      if (this.morph < 0.99) {
        this.angleY += dt * 1.15;
        this.angleX = 0.26 + Math.sin(t * 0.9) * 0.24;
      }
    }

    const m = easeOutCubic(this.morph);
    const sphereWeight = 1 - m;
    ctx.clearRect(0, 0, size, size);

    const breathe = this.state === "running" ? 1 + Math.sin(t * 2.6) * 0.04 : 1;
    const sphereR = size * 0.385 * breathe;
    const ringR = size * 0.375;
    const cosY = Math.cos(this.angleY);
    const sinY = Math.sin(this.angleY);
    const cosX = Math.cos(this.angleX);
    const sinX = Math.sin(this.angleX);

    const projected = this.points.map((p, idx) => {
      const wobble = this.state === "running" ? 1 + Math.sin(t * 3.2 + p.phase) * 0.04 : 1;
      const px = p.x * wobble;
      const py = p.y * wobble;
      const pz = p.z * wobble;

      const x1 = px * cosY - pz * sinY;
      const z1 = px * sinY + pz * cosY;
      const y2 = py * cosX - z1 * sinX;
      const z2 = py * sinX + z1 * cosX;

      const perspective = 2.6 / (2.6 - z2);
      const sx3d = cx + x1 * sphereR * perspective;
      const sy3d = cy + y2 * sphereR * perspective;

      const sxRing = cx + Math.cos(p.ringAngle) * ringR;
      const syRing = cy + Math.sin(p.ringAngle) * ringR;

      const sx = sx3d * sphereWeight + sxRing * m;
      const sy = sy3d * sphereWeight + syRing * m;
      const depth = (z2 + 1) / 2;
      return { sx, sy, x: x1, y: y2, z: z2, depth, radius: p.radius, idx };
    });

    const palette = this.resolvePalette();

    // 1. Constellation edges (fade out smoothly when morphing to dotted ring)
    if (sphereWeight > 0.02) {
      const maxDistSq = 0.78 * 0.78;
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
          const prox = 1 - Math.sqrt(distSq) / 0.78;
          const avgDepth = (a.depth + b.depth) * 0.5;
          const alpha = prox * (0.06 + avgDepth * 0.34) * sphereWeight;
          ctx.strokeStyle = `rgba(${palette.line}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.stroke();
        }
      }
    }

    // 2. Nodes (3D depth-sized dots -> uniform crisp dotted ring)
    projected.sort((a, b) => a.z - b.z);
    for (const p of projected) {
      const isAccent = this.state === "running" && p.idx % 6 === 0 && sphereWeight > 0.2;
      const r3d = p.radius * (0.58 + p.depth * 0.58) * (size / 48);
      const rRing = 1.05 * (size / 48);
      const r = r3d * sphereWeight + rRing * m;

      const alpha3d = 0.14 + p.depth * 0.82;
      const alphaRing = this.state === "idle" ? 0.42 : 0.78;
      const alpha = alpha3d * sphereWeight + alphaRing * m;

      if (isAccent && p.depth > 0.55) {
        const glow = (0.12 + 0.1 * Math.sin(t * 4 + p.idx)) * sphereWeight;
        ctx.fillStyle = `rgba(${palette.accent}, ${glow.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      const rgb = m > 0.5 ? palette.ring : isAccent ? palette.accent : palette.dot;
      ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Center symbol in non-running states
    if (m > 0.45) {
      const symbolAlpha = Math.min(1, (m - 0.45) / 0.55);
      if (this.state === "completed" && this.iconProgress > 0.01) {
        const prog = easeOutCubic(this.iconProgress);
        const s = size * 0.17;
        const p1x = cx - s * 0.85, p1y = cy + s * 0.05;
        const p2x = cx - s * 0.18, p2y = cy + s * 0.72;
        const p3x = cx + s * 0.95, p3y = cy - s * 0.65;

        ctx.strokeStyle = `rgba(${palette.icon}, ${(symbolAlpha * 0.92).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, size * 0.044);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(p1x, p1y);
        if (prog <= 0.42) {
          const k = prog / 0.42;
          ctx.lineTo(p1x + (p2x - p1x) * k, p1y + (p2y - p1y) * k);
        } else {
          ctx.lineTo(p2x, p2y);
          const k = (prog - 0.42) / 0.58;
          ctx.lineTo(p2x + (p3x - p2x) * k, p2y + (p3y - p2y) * k);
        }
        ctx.stroke();
      } else if (this.state === "failed" && this.iconProgress > 0.01) {
        const s = size * 0.14 * easeOutCubic(this.iconProgress);
        ctx.strokeStyle = `rgba(${palette.icon}, ${(symbolAlpha * 0.92).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, size * 0.044);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx - s, cy - s);
        ctx.lineTo(cx + s, cy + s);
        ctx.moveTo(cx + s, cy - s);
        ctx.lineTo(cx - s, cy + s);
        ctx.stroke();
      } else if (this.state === "idle") {
        ctx.fillStyle = `rgba(${palette.ring}, ${(symbolAlpha * 0.55).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2, size * 0.05), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const stillTransitioning =
      Math.abs(this.morph - targetMorph) > 0.005 ||
      ((this.state === "completed" || this.state === "failed") && this.iconProgress < 0.995);
    return this.state === "running" || stillTransitioning;
  }
}
