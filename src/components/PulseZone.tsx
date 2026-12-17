"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ViewMode } from "@/lib/types";
import { clampIndicator, analysisFor } from "@/lib/heart-rate-utils";
import { COPY } from "@/lib/constants";

interface PulseZoneProps {
  lang: "en" | "es";
  beats: number[];
  isFrozen: boolean;
  displayBpm: number | null;
  viewMode: ViewMode;
  tapPulse: boolean;
  beatCount: number;
  accuracyHint?: string | null;
  isMobile: boolean;
  currentBpm: number | null;
  bpm5s: number | null;
  bpm10s: number | null;
  onBeat: () => void;
  onFreeze: () => void;
  onReset?: () => void;
  onSetViewMode: (mode: ViewMode) => void;
}

const TWO_PI = Math.PI * 2;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function dampFactor(k: number, dt: number): number {
  return 1 - Math.exp(-k * Math.min(dt, 0.05));
}

export default function PulseZone({
  lang,
  beats,
  isFrozen,
  displayBpm,
  viewMode,
  tapPulse,
  beatCount,
  currentBpm,
  bpm5s,
  bpm10s,
  onBeat,
  onFreeze,
  onReset,
  onSetViewMode
}: PulseZoneProps) {
  const t = COPY[lang] as typeof COPY[keyof typeof COPY];

  const statusLabel = isFrozen
    ? t.status.frozen
    : beats.length > 1
      ? t.status.measuring
      : t.status.waiting;

  const analysisText = isFrozen ? analysisFor(t, viewMode, displayBpm ?? null) : null;

  const avgMs = useMemo(() => {
    if (beats.length < 2) return null;
    let sum = 0;
    for (let i = 1; i < beats.length; i++) sum += beats[i] - beats[i - 1];
    const avg = sum / (beats.length - 1);
    return Number.isFinite(avg) && avg > 0 ? Math.round(avg) : null;
  }, [beats]);

  const [spacePressed, setSpacePressed] = useState(false);

  // Canvas refs & animation state
  const dialWellRef = useRef<HTMLDivElement>(null);
  const dialCanvasRef = useRef<HTMLCanvasElement>(null);
  const tapSurfaceRef = useRef<HTMLButtonElement>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);

  const targetBpmRef = useRef<number | null>(currentBpm);
  targetBpmRef.current = currentBpm;

  const beatImpulseRef = useRef(0);
  const waveSpikesRef = useRef<number[]>([]);
  const prevBeatCountRef = useRef(beatCount);

  useEffect(() => {
    if (beatCount > prevBeatCountRef.current) {
      beatImpulseRef.current = 1;
      waveSpikesRef.current.push(performance.now());
    } else if (beatCount === 0) {
      waveSpikesRef.current = [];
    }
    prevBeatCountRef.current = beatCount;
  }, [beatCount]);

  // 60fps 270° Damped Dial + Live Impulse Waveform Renderer
  useEffect(() => {
    const dialWell = dialWellRef.current;
    const dialCanvas = dialCanvasRef.current;
    const tapSurface = tapSurfaceRef.current;
    const waveCanvas = waveCanvasRef.current;
    if (!dialWell || !dialCanvas || !tapSurface || !waveCanvas) return;

    const dialCtx = dialCanvas.getContext("2d", { alpha: false });
    const waveCtx = waveCanvas.getContext("2d");
    if (!dialCtx || !waveCtx) return;

    const MAX_DPR = Math.min(window.devicePixelRatio || 1, 2);
    let dialW = 2;
    let dialH = 2;
    let waveW = 2;
    let waveH = 2;
    let dialCurVal = 0;

    const resizeDial = () => {
      const r = dialWell.getBoundingClientRect();
      dialW = Math.max(2, Math.round(r.width * MAX_DPR));
      dialH = Math.max(2, Math.round(r.height * MAX_DPR));
      dialCanvas.width = dialW;
      dialCanvas.height = dialH;
    };

    const resizeWave = () => {
      const r = tapSurface.getBoundingClientRect();
      waveW = Math.max(2, Math.round(r.width * MAX_DPR));
      waveH = Math.max(2, Math.round(r.height * MAX_DPR));
      waveCanvas.width = waveW;
      waveCanvas.height = waveH;
    };

    const obsDial = new ResizeObserver(resizeDial);
    const obsWave = new ResizeObserver(resizeWave);
    obsDial.observe(dialWell);
    obsWave.observe(tapSurface);
    resizeDial();
    resizeWave();

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      // --- 1. Render 270° Damped Teal Dial ---
      const bpmVal = targetBpmRef.current;
      const targetVal = bpmVal ? clamp((bpmVal - 40) / 150, 0, 1) : 0;
      dialCurVal = lerp(dialCurVal, targetVal, dampFactor(11.5, dt));
      beatImpulseRef.current = Math.max(0, beatImpulseRef.current - dt * 3.8);

      dialCtx.fillStyle = "#071113";
      dialCtx.fillRect(0, 0, dialW, dialH);

      const sc = Math.min(dialW / 540, dialH / 268);
      const cx = dialW * 0.5;
      const cy = dialH * 0.51;

      const glowAlpha = (0.07 + dialCurVal * 0.08 + beatImpulseRef.current * 0.14).toFixed(3);
      const ambient = dialCtx.createRadialGradient(cx, cy, 18 * sc, cx, cy, 152 * sc);
      ambient.addColorStop(0, `rgba(20, 184, 166, ${glowAlpha})`);
      ambient.addColorStop(0.55, "rgba(15, 140, 140, 0.04)");
      ambient.addColorStop(1, "rgba(7, 17, 19, 0)");
      dialCtx.fillStyle = ambient;
      dialCtx.beginPath();
      dialCtx.arc(cx, cy, 152 * sc, 0, TWO_PI);
      dialCtx.fill();

      const startRad = (135 * Math.PI) / 180;
      const sweepRad = (270 * Math.PI) / 180;
      const activeRad = startRad + sweepRad * dialCurVal;

      const numTicks = 60;
      const rInner = 88 * sc;
      const rOuterBase = 100 * sc;
      const rOuterMajor = 108 * sc;

      dialCtx.lineCap = "round";
      for (let i = 0; i < numTicks; i++) {
        const frac = i / (numTicks - 1);
        const ang = startRad + frac * sweepRad;
        const isMajor = i % 5 === 0;
        const rOut = isMajor ? rOuterMajor : rOuterBase;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const x0 = cx + ca * rInner;
        const y0 = cy + sa * rInner;
        const x1 = cx + ca * rOut;
        const y1 = cy + sa * rOut;

        const lit = bpmVal ? clamp((dialCurVal - frac) * 28 + 1, 0, 1) : 0;
        dialCtx.beginPath();
        dialCtx.moveTo(x0, y0);
        dialCtx.lineTo(x1, y1);

        if (lit > 0.02) {
          const hot = clamp(1 - Math.abs(frac - dialCurVal) * 7, 0, 1);
          const rC = Math.round(lerp(20, 204, hot));
          const gC = Math.round(lerp(184, 251, hot));
          const bC = Math.round(lerp(166, 241, hot));
          const alpha = lerp(0.16, 0.6 + 0.4 * frac + hot * 0.25, lit);
          dialCtx.lineWidth = (isMajor ? 1.9 : 1.25) * sc;
          dialCtx.strokeStyle = `rgba(${rC},${gC},${bC},${Math.min(1, alpha).toFixed(3)})`;
        } else {
          dialCtx.lineWidth = (isMajor ? 1.5 : 1.05) * sc;
          dialCtx.strokeStyle = isMajor ? "rgba(204,251,241,0.22)" : "rgba(204,251,241,0.12)";
        }
        dialCtx.stroke();
      }

      const dialR = 75 * sc;
      const bodyGrad = dialCtx.createRadialGradient(
        cx - dialR * 0.25, cy - dialR * 0.35, dialR * 0.05,
        cx, cy, dialR
      );
      bodyGrad.addColorStop(0, "#102124");
      bodyGrad.addColorStop(0.62, "#0A1417");
      bodyGrad.addColorStop(1, "#060D0E");
      dialCtx.fillStyle = bodyGrad;
      dialCtx.beginPath();
      dialCtx.arc(cx, cy, dialR, 0, TWO_PI);
      dialCtx.fill();

      const bevelGrad = dialCtx.createLinearGradient(cx - dialR, cy - dialR, cx + dialR, cy + dialR);
      bevelGrad.addColorStop(0, "rgba(204,251,241,0.18)");
      bevelGrad.addColorStop(0.5, "rgba(204,251,241,0.05)");
      bevelGrad.addColorStop(1, "rgba(45,212,191,0.16)");
      dialCtx.strokeStyle = bevelGrad;
      dialCtx.lineWidth = 1.15 * sc;
      dialCtx.beginPath();
      dialCtx.arc(cx, cy, dialR - 0.8 * sc, 0, TWO_PI);
      dialCtx.stroke();

      const arcR = dialR + 4.5 * sc;
      dialCtx.beginPath();
      dialCtx.arc(cx, cy, arcR, startRad, startRad + sweepRad);
      dialCtx.strokeStyle = "rgba(204,251,241,0.07)";
      dialCtx.lineWidth = 2.4 * sc;
      dialCtx.stroke();

      if (dialCurVal > 0.005) {
        const arcGrad = dialCtx.createLinearGradient(
          cx + Math.cos(startRad) * arcR, cy + Math.sin(startRad) * arcR,
          cx + Math.cos(activeRad) * arcR, cy + Math.sin(activeRad) * arcR
        );
        arcGrad.addColorStop(0, "#0F8C8C");
        arcGrad.addColorStop(0.55, "#14B8A6");
        arcGrad.addColorStop(1, "#99F6E4");
        dialCtx.save();
        dialCtx.shadowColor = "rgba(20,184,166,0.62)";
        dialCtx.shadowBlur = 10 * sc;
        dialCtx.beginPath();
        dialCtx.arc(cx, cy, arcR, startRad, activeRad);
        dialCtx.strokeStyle = arcGrad;
        dialCtx.lineWidth = 2.8 * sc;
        dialCtx.stroke();
        dialCtx.restore();

        const dotR = dialR - 10 * sc;
        const dotX = cx + Math.cos(activeRad) * dotR;
        const dotY = cy + Math.sin(activeRad) * dotR;
        const dotGlow = dialCtx.createRadialGradient(dotX, dotY, 0, dotX, dotY, 14 * sc);
        dotGlow.addColorStop(0, "rgba(204,251,241,0.95)");
        dotGlow.addColorStop(0.35, "rgba(20,184,166,0.48)");
        dotGlow.addColorStop(1, "rgba(20,184,166,0)");
        dialCtx.fillStyle = dotGlow;
        dialCtx.beginPath();
        dialCtx.arc(dotX, dotY, 14 * sc, 0, TWO_PI);
        dialCtx.fill();

        dialCtx.fillStyle = "#CCFBF1";
        dialCtx.beginPath();
        dialCtx.arc(dotX, dotY, 3.2 * sc, 0, TWO_PI);
        dialCtx.fill();
      }

      // --- 2. Render Live Beat-Impulse Waveform ---
      waveCtx.clearRect(0, 0, waveW, waveH);
      const spanMs = 4200;
      const spikes = waveSpikesRef.current;
      while (spikes.length && now - spikes[0] > spanMs) {
        spikes.shift();
      }

      const midY = waveH * 0.5;
      const amp = waveH * 0.34;
      const isDark = document.documentElement.dataset.theme === "dark";

      waveCtx.beginPath();
      waveCtx.moveTo(0, midY);
      waveCtx.lineTo(waveW, midY);
      waveCtx.strokeStyle = isDark ? "rgba(204,251,241,0.08)" : "rgba(15,43,51,0.07)";
      waveCtx.lineWidth = 1 * MAX_DPR;
      waveCtx.stroke();

      if (spikes.length) {
        waveCtx.beginPath();
        const samples = 140;
        for (let s = 0; s <= samples; s++) {
          const frac = s / samples;
          const x = frac * waveW;
          const sampleAge = (1 - frac) * spanMs;
          let yOff = 0;

          for (let k = 0; k < spikes.length; k++) {
            const age = now - spikes[k];
            const d = (sampleAge - age) / 55;
            if (Math.abs(d) < 5) {
              yOff += Math.exp(-d * d) * 1.0 - Math.exp(-(d - 1.35) * (d - 1.35)) * 0.35;
            }
          }
          const y = midY - yOff * amp;
          if (s === 0) waveCtx.moveTo(x, y);
          else waveCtx.lineTo(x, y);
        }

        const grad = waveCtx.createLinearGradient(0, 0, waveW, 0);
        grad.addColorStop(0, "rgba(20,184,166,0)");
        grad.addColorStop(0.25, isDark ? "rgba(45,212,191,0.32)" : "rgba(15,140,140,0.26)");
        grad.addColorStop(1, isDark ? "rgba(94,234,212,0.88)" : "rgba(15,140,140,0.82)");
        waveCtx.strokeStyle = grad;
        waveCtx.lineWidth = 1.9 * MAX_DPR;
        waveCtx.lineJoin = "round";
        waveCtx.stroke();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      obsDial.disconnect();
      obsWave.disconnect();
    };
  }, []);

  // Global Spacebar rhythm handler (prevents page scroll unless inside another control)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      const active = document.activeElement;
      const tag = active?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "A") return;
      if (tag === "BUTTON" && active !== tapSurfaceRef.current) return;
      e.preventDefault();
      if (e.repeat) return;
      setSpacePressed(true);
      onBeat();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.key === " ") {
        setSpacePressed(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [onBeat]);

  // Unified touch-slop + pointer + synthetic click support
  const touchStartRef = useRef<{ x: number; y: number; time: number; scrollY: number } | null>(null);
  const lastPointerHandledAtRef = useRef(0);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      scrollY: window.scrollY
    };
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.touches[0];
    const deltaX = Math.abs(touch.clientX - touchStartRef.current.x);
    const deltaY = Math.abs(touch.clientY - touchStartRef.current.y);
    if (deltaX > 8 || deltaY > 8) {
      touchStartRef.current = null;
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    if (!touchStartRef.current) return;
    const deltaTime = Date.now() - touchStartRef.current.time;
    const deltaScroll = Math.abs(window.scrollY - touchStartRef.current.scrollY);
    touchStartRef.current = null;
    if (deltaTime < 300 && deltaScroll < 4) {
      lastPointerHandledAtRef.current = performance.now();
      onBeat();
    }
  }, [onBeat]);

  const handleViewModeChange = useCallback((mode: ViewMode) => {
    onSetViewMode(mode);
  }, [onSetViewMode]);

  const statusState = isFrozen ? "frozen" : beatCount > 0 ? "measuring" : "idle";
  const stabilityPct = isFrozen ? 100 : Math.min(100, (beatCount / 10) * 100);

  return (
    <section className="panel instrument-card">
      <div className="instrument-top">
        <div className={`status-island${tapPulse ? " beat-flash" : ""}`} data-state={statusState}>
          <span className="status-dot" aria-hidden="true" />
          <span className="tnum">
            {statusLabel}
            {beatCount > 0 ? ` · ${beatCount} ${t.tapsUnit}` : ""}
          </span>
          <span className="stability-track" aria-hidden="true">
            <span className="stability-fill" style={{ width: `${stabilityPct}%` }} />
          </span>
        </div>
      </div>

      {/* 270° Precision Damped Dial */}
      <div className="dial-well" ref={dialWellRef}>
        <canvas ref={dialCanvasRef} aria-hidden="true" />
        <div className="dial-overlay">
          <div className={`dial-bpm tnum${tapPulse ? " pulse" : ""}`} aria-live="polite" aria-atomic="true">
            {displayBpm ?? "--"}
          </div>
          <div className="dial-unit">{t.bpmUnit}</div>
        </div>
        <div className="dial-telemetry tnum">
          <span>10s: <strong>{bpm10s ?? "--"}</strong></span>
          <span>5s: <strong>{bpm5s ?? "--"}</strong></span>
          <span>avg: <strong>{avgMs !== null ? `${avgMs} ms` : "-- ms"}</strong></span>
        </div>
      </div>

      {/* Integrated 40-190 BPM Scale */}
      <div className="scale-inline">
        <div className="scale-track" aria-label="40 to 190 BPM">
          <div className="scale-rest-band" />
          <div
            className={`scale-marker${displayBpm ? " visible" : ""}`}
            style={{ left: displayBpm ? `${clampIndicator(displayBpm)}%` : "0%" }}
          />
        </div>
        <div className="scale-ticks tnum">
          <span>40</span>
          <span>60</span>
          <span>100</span>
          <span>145</span>
          <span>190</span>
        </div>
      </div>

      {/* Tactile Tap Surface + Live Impulse Waveform */}
      <button
        ref={tapSurfaceRef}
        type="button"
        className={`tap-surface${tapPulse ? " tap-surface-active" : ""}`}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button === 0) {
            lastPointerHandledAtRef.current = performance.now();
            onBeat();
          }
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={() => {
          if (performance.now() - lastPointerHandledAtRef.current < 180) return;
          onBeat();
        }}
        tabIndex={0}
        aria-label={t.tapHint}
      >
        <canvas ref={waveCanvasRef} className="wave-canvas" aria-hidden="true" />
        <div className="tap-inner">
          <span className="tap-badge" aria-hidden="true">
            <span className="tap-heart">💓</span>
          </span>
          <p className="tap-prompt">{t.tapHint}</p>
          <span className="tap-sub">
            <kbd className={`kbd${spacePressed ? " pressed" : ""}`}>SPACE</kbd>
          </span>
        </div>
      </button>

      {/* Controls Footer */}
      <div className="instrument-footer">
        <div className="seg-capsule" data-index={viewMode === "sport" ? "1" : "0"} role="group" aria-label="Context">
          <span className="seg-thumb" aria-hidden="true" />
          <button
            type="button"
            className="seg-btn"
            aria-pressed={viewMode === "rest"}
            onClick={() => handleViewModeChange("rest")}
          >
            {t.restLabel}
          </button>
          <button
            type="button"
            className="seg-btn"
            aria-pressed={viewMode === "sport"}
            onClick={() => handleViewModeChange("sport")}
          >
            {t.sportLabel}
          </button>
        </div>

        <div className="btn-row">
          {onReset && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={beatCount === 0}
              onClick={onReset}
            >
              {t.resume}
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={isFrozen || currentBpm === null}
            onClick={onFreeze}
          >
            {t.stop}
          </button>
        </div>
      </div>

      {/* Contextual Guidance (visible when locked) */}
      {analysisText && (
        <div className="advice-banner">
          <svg className="advice-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
          <span>{analysisText}</span>
        </div>
      )}
    </section>
  );
}
