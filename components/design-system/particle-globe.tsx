// ParticleGlobe — design-system primitive.
//
// A 2D canvas particle sphere. Same approach as the centerpiece on mazehq.com:
// distribute N particles on the surface of a sphere (Fibonacci lattice for even
// spacing), rotate the whole field slowly around the Y-axis on each frame,
// project each particle through a simple pinhole camera, draw with size + alpha
// scaled by depth so far-side particles read as "behind" without occlusion.
//
// No three.js. No external dependency. Pure canvas-2D, retina-aware, paused on
// `prefers-reduced-motion`.
//
// Design tokens:
//   - cyan  ≈ #7DD3E0 (cool particles)
//   - magenta ≈ #C66EE0 (warm particles)
//   - 50/50 split with ~8% "hot" highlight particles drawn slightly brighter
//   - rotation: ~0.0025 rad/frame at 60fps → one revolution every ~42s
//   - per-particle jitter ~0.5% of radius, recomputed each frame for organic feel

"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface ParticleGlobeProps {
  /** Number of particles. Default 2400 — at 2x DPR this hits ~60fps on
   * most laptop hardware. Lower for embedded use. */
  count?: number;
  /** Rotation speed in radians per frame at 60fps. Default 0.0025 ≈ 42s/rev. */
  speed?: number;
  /** Sphere radius as a fraction of the smaller canvas dimension. Default 0.4. */
  radiusFraction?: number;
  /** Override the base palette. Particles get one of these at init. */
  colors?: { cool: string; warm: string };
  /** Override the highlight color for the ~8% "hot" particles. */
  highlight?: string;
  className?: string;
  /** ARIA label for the canvas. */
  label?: string;
}

interface Particle {
  // Unit-sphere position (normalized).
  x: number;
  y: number;
  z: number;
  // Phase offset for the per-frame jitter — keeps each particle's wobble unique.
  phase: number;
  // Color tier: 0 = cool, 1 = warm, 2 = highlight.
  tier: 0 | 1 | 2;
}

const DEFAULT_COLORS = { cool: "#7DD3E0", warm: "#C66EE0" };
const DEFAULT_HIGHLIGHT = "#FFFFFF";

export function ParticleGlobe({
  count = 2400,
  speed = 0.0025,
  radiusFraction = 0.4,
  colors = DEFAULT_COLORS,
  highlight = DEFAULT_HIGHLIGHT,
  className,
  label = "Animated particle sphere",
}: ParticleGlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Fibonacci-lattice distribution of unit-sphere points. Even spacing —
    // avoids the cluster-at-the-poles artifact that random spherical does.
    const particles: Particle[] = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const theta = golden * i;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const roll = Math.random();
      const tier: Particle["tier"] = roll < 0.08 ? 2 : roll < 0.54 ? 0 : 1;
      particles.push({ x, y, z, phase: Math.random() * Math.PI * 2, tier });
    }

    // DPR-aware sizing. Re-runs on resize via ResizeObserver.
    let width = 0;
    let height = 0;
    let radius = 0;
    let cx = 0;
    let cy = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = width / 2;
      cy = height / 2;
      radius = Math.min(width, height) * radiusFraction;
    }
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Camera distance — controls how dramatic the depth effect is.
    // Larger = more orthographic (less perspective). 2.2x sphere radius is
    // a comfortable middle ground.
    const cameraZ = 2.2;

    let angle = 0;
    let lastTime = performance.now();

    function draw(now: number) {
      const dt = Math.min(64, now - lastTime) / (1000 / 60); // normalize to 60fps frames
      lastTime = now;
      angle += speed * dt;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const time = now * 0.001;

      ctx!.clearRect(0, 0, width, height);

      // Project each particle. We don't need to sort — we use alpha based on
      // depth so far-side particles fade behind closer ones naturally.
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Rotate around Y axis: (x, z) → (x*cos + z*sin, -x*sin + z*cos)
        let rx = p.x * cos + p.z * sin;
        const ry = p.y;
        const rz = -p.x * sin + p.z * cos;

        // Per-particle jitter — small wobble perpendicular to the surface.
        // Skip if reduced-motion is on.
        if (!reducedMotion) {
          const j = Math.sin(time * 0.7 + p.phase) * 0.006;
          rx += rx * j;
        }

        // Pinhole projection.
        const denom = cameraZ + rz;
        const projX = cx + (rx * radius) / denom * (cameraZ / 1);
        const projY = cy + (ry * radius) / denom * (cameraZ / 1);

        // Depth in [0, 1] — 0 = far, 1 = near.
        const depth = (rz + 1) / 2;

        // Size scales with depth; near particles ~1.6px, far ~0.6px at retina.
        const size = 0.6 + depth * 1.0;

        // Alpha scales with depth too — far ~0.22, near ~0.85.
        const alpha = 0.22 + depth * 0.63;

        let color: string;
        if (p.tier === 2) {
          color = highlight;
        } else if (p.tier === 0) {
          color = colors.cool;
        } else {
          color = colors.warm;
        }

        ctx!.globalAlpha = alpha;
        ctx!.fillStyle = color;
        ctx!.beginPath();
        ctx!.arc(projX, projY, size, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;

      if (!reducedMotion) {
        animationRef.current = requestAnimationFrame(draw);
      }
    }

    // Always paint at least one frame so the sphere appears even when reduced motion is on.
    animationRef.current = requestAnimationFrame(draw);

    return () => {
      if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
      ro.disconnect();
    };
  }, [count, speed, radiusFraction, colors.cool, colors.warm, highlight]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className={cn("block w-full h-full", className)}
    />
  );
}
