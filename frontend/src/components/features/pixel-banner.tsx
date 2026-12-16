"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";

const LIGHT_RED_SHADES = [
  "#6b1117",
  "#831720",
  "#9e1f29",
  "#b82b35",
  "#cf424b",
  "#e2666e",
  "#f09399",
  "#fad0d3",
] as const;

const DARK_YELLOW_SHADES = [
  "#3d2a05",
  "#5e4107",
  "#855d0a",
  "#ab7a0f",
  "#d19a15",
  "#ebb926",
  "#ffd757",
  "#fff0ab",
] as const;

type Ripple = {
  x: number;
  y: number;
  bornAt: number;
};

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function cellNoise(seed: number, col: number, row: number): number {
  let n = seed ^ Math.imul(col + 17, 374761393) ^ Math.imul(row + 31, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Interactive pixelated banner canvas that switches between PEC red shades in
 * light mode and gold/yellow shades in dark mode, with gentle ambient drift,
 * pointer hover highlights, and click ripples.
 */
export function PixelBanner({
  seedKey = "pec-connect",
  className,
}: Readonly<{
  seedKey?: string;
  className?: string;
}>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({ x: -999, y: -999, active: false });
  const ripplesRef = useRef<Ripple[]>([]);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const palette = isDark ? DARK_YELLOW_SHADES : LIGHT_RED_SHADES;
    const seed = hashSeed(seedKey);
    const cellSize = 14;
    const gap = 1;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    };

    resize();

    const drawFrame = (nowMs: number) => {
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.fillStyle = palette[0];
      context.fillRect(0, 0, width, height);

      const cols = Math.ceil(width / cellSize);
      const rows = Math.ceil(height / cellSize);
      const t = reducedMotion ? 0 : nowMs * 0.0014;
      const pointer = pointerRef.current;

      ripplesRef.current = ripplesRef.current.filter((r) => nowMs - r.bornAt < 1100);
      const ripples = ripplesRef.current;

      for (let row = 0; row < rows; row += 1) {
        const py = row * cellSize + cellSize * 0.5;
        for (let col = 0; col < cols; col += 1) {
          const px = col * cellSize + cellSize * 0.5;
          const base = cellNoise(seed, col, row);

          // Gentle diagonal shimmer + organic per-pixel wave
          const wave = Math.sin(col * 0.34 - t + row * 0.24) * 0.5 + 0.5;
          const twinkle = Math.sin(base * 18 + t * (1.2 + base)) * 0.5 + 0.5;
          let energy = base * 0.45 + wave * 0.3 + twinkle * 0.25;

          // Pointer glow trail
          if (pointer.active) {
            const dx = px - pointer.x;
            const dy = py - pointer.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 110) {
              energy += (1 - dist / 110) * 0.65;
            }
          }

          // Click ripple ring
          for (const ripple of ripples) {
            const age = (nowMs - ripple.bornAt) / 1000;
            const radius = age * 260;
            const dist = Math.hypot(px - ripple.x, py - ripple.y);
            const band = Math.abs(dist - radius);
            if (band < 36) {
              energy += (1 - band / 36) * (1 - age / 1.1) * 0.85;
            }
          }

          const clamped = Math.max(0, Math.min(0.999, energy));
          const shadeIndex = Math.floor(clamped * palette.length);
          context.fillStyle = palette[shadeIndex];
          context.fillRect(col * cellSize, row * cellSize, cellSize - gap, cellSize - gap);
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const observer = new ResizeObserver(() => {
      resize();
      if (reducedMotion) drawFrame(performance.now());
    });
    observer.observe(canvas);

    if (reducedMotion) {
      drawFrame(performance.now());
    } else {
      rafId = window.requestAnimationFrame(drawFrame);
    }

    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isDark, seedKey]);

  const updatePointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    pointerRef.current = {
      x: clientX - rect.left,
      y: clientY - rect.top,
      active: true,
    };
  };

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
      onPointerMove={(event) => updatePointer(event.clientX, event.clientY)}
      onPointerLeave={() => {
        pointerRef.current.active = false;
      }}
      onClick={(event) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        ripplesRef.current.push({
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
          bornAt: performance.now(),
        });
      }}
    />
  );
}
