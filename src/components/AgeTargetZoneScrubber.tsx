"use client";

import { useCallback, useEffect, useRef } from "react";

interface AgeTargetZoneScrubberProps {
  lang: "en" | "es";
  age: number;
  onAgeChange: (age: number) => void;
}

const MIN_AGE = 20;
const MAX_AGE = 70;
const TOTAL_TICKS = MAX_AGE - MIN_AGE + 1;
const TWO_PI = Math.PI * 2;
const MONO_FONT = "'JetBrains Mono', 'SF Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

const SCRUBBER_COPY = {
  en: {
    title: "Age Target Zone Scrubber",
    subtitle: "Select your age to estimate AHA maximum heart rate and exercise training zones.",
    unit: "yrs",
    bpmUnit: "bpm",
    maxHrLabel: "Est. Max HR (220 − age)",
    modZoneLabel: "Moderate Intensity (50–70%)",
    vigZoneLabel: "Vigorous Intensity (70–85%)",
    sliderAria: "Age selector from 20 to 70 years",
    decAria: "Decrease age",
    incAria: "Increase age"
  },
  es: {
    title: "Selector de zona por edad",
    subtitle: "Elige tu edad para estimar la frecuencia máxima AHA y tus zonas de entrenamiento.",
    unit: "años",
    bpmUnit: "lpm",
    maxHrLabel: "FC máx. est. (220 − edad)",
    modZoneLabel: "Intensidad moderada (50–70%)",
    vigZoneLabel: "Intensidad vigorosa (70–85%)",
    sliderAria: "Selector de edad de 20 a 70 años",
    decAria: "Reducir edad",
    incAria: "Aumentar edad"
  }
} as const;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function dampFactor(k: number, dt: number): number {
  return 1 - Math.exp(-k * Math.min(dt, 0.05));
}

export default function AgeTargetZoneScrubber({
  lang,
  age,
  onAgeChange
}: AgeTargetZoneScrubberProps) {
  const t = SCRUBBER_COPY[lang];
  const wellRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const verValRef = useRef((age - MIN_AGE) / (MAX_AGE - MIN_AGE));
  const curValRef = useRef((age - MIN_AGE) / (MAX_AGE - MIN_AGE));
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const startValRef = useRef(verValRef.current);

  useEffect(() => {
    if (!draggingRef.current) {
      verValRef.current = (clamp(age, MIN_AGE, MAX_AGE) - MIN_AGE) / (MAX_AGE - MIN_AGE);
    }
  }, [age]);

  const setAgeFromNorm = useCallback((norm: number) => {
    const clamped = clamp(norm, 0, 1);
    verValRef.current = clamped;
    const nextAge = Math.round(MIN_AGE + clamped * (MAX_AGE - MIN_AGE));
    if (nextAge !== age) {
      onAgeChange(nextAge);
    }
  }, [age, onAgeChange]);

  useEffect(() => {
    const well = wellRef.current;
    const canvas = canvasRef.current;
    if (!well || !canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const MAX_DPR = Math.min(window.devicePixelRatio || 1, 2);
    let width = 2;
    let height = 2;

    const resize = () => {
      const rect = well.getBoundingClientRect();
      width = Math.max(2, Math.round(rect.width * MAX_DPR));
      height = Math.max(2, Math.round(rect.height * MAX_DPR));
      canvas.width = width;
      canvas.height = height;
    };

    const observer = new ResizeObserver(resize);
    observer.observe(well);
    resize();

    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      curValRef.current = lerp(curValRef.current, verValRef.current, dampFactor(15, dt));
      ctx.fillStyle = "#071113";
      ctx.fillRect(0, 0, width, height);

      const cssW = width / MAX_DPR;
      const cssH = height / MAX_DPR;
      const cx = width * 0.5;
      const rulerY = height * 0.68;

      const glow = ctx.createRadialGradient(cx, rulerY - 8 * MAX_DPR, 0, cx, rulerY - 8 * MAX_DPR, 120 * MAX_DPR);
      glow.addColorStop(0, "rgba(20, 184, 166, 0.22)");
      glow.addColorStop(1, "rgba(7, 17, 19, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, rulerY - 8 * MAX_DPR, 120 * MAX_DPR, 0, TWO_PI);
      ctx.fill();

      const tickSpacingCss = cssW < 540 ? 15 : 19;
      const tickSpacing = tickSpacingCss * MAX_DPR;
      const centerIdx = curValRef.current * (TOTAL_TICKS - 1);
      const sigma = 54 * MAX_DPR;

      ctx.lineCap = "round";
      for (let i = 0; i < TOTAL_TICKS; i++) {
        const rawDx = (i - centerIdx) * tickSpacing;
        if (Math.abs(rawDx) > width * 0.48) continue;

        const gauss = Math.exp(-(rawDx * rawDx) / (2 * sigma * sigma));
        const repel = Math.sign(rawDx) * gauss * (1 - gauss) * 6 * MAX_DPR;
        const x = cx + rawDx + repel;

        const ageVal = MIN_AGE + i;
        const isMajor = i % 5 === 0;
        const baseH = (isMajor ? 22 : 11) * MAX_DPR;
        const h = baseH + gauss * (isMajor ? 10 : 7) * MAX_DPR;
        const edgeFade = clamp(1 - Math.abs(rawDx) / (width * 0.46), 0, 1);

        ctx.beginPath();
        ctx.moveTo(x, rulerY - h * 0.5);
        ctx.lineTo(x, rulerY + h * 0.5);
        ctx.lineWidth = ((isMajor ? 2.0 : 1.25) + gauss * 0.5) * MAX_DPR;

        if (gauss > 0.35) {
          const tb = clamp((gauss - 0.35) / 0.65, 0, 1);
          const rC = Math.round(lerp(204, 45, tb * 0.7));
          const gC = Math.round(lerp(251, 212, tb * 0.7));
          const bC = Math.round(lerp(241, 191, tb * 0.7));
          ctx.strokeStyle = `rgba(${rC},${gC},${bC},${((0.4 + 0.6 * gauss) * edgeFade).toFixed(3)})`;
        } else {
          ctx.strokeStyle = `rgba(204,251,241,${((isMajor ? 0.42 : 0.2) * edgeFade).toFixed(3)})`;
        }
        ctx.stroke();

        if (isMajor && edgeFade > 0.12) {
          const fontPx = Math.round((13 + gauss * 1.5) * MAX_DPR);
          ctx.font = `600 ${fontPx}px ${MONO_FONT}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const labelAlpha = clamp((0.55 + gauss * 0.45) * edgeFade, 0, 1);
          ctx.fillStyle = gauss > 0.45
            ? `rgba(153, 246, 228, ${labelAlpha.toFixed(3)})`
            : `rgba(226, 244, 242, ${labelAlpha.toFixed(3)})`;
          ctx.fillText(String(ageVal), x, Math.max(22 * MAX_DPR, cssH * 0.26 * MAX_DPR));
        }
      }

      const nh = 44 * MAX_DPR;
      ctx.beginPath();
      ctx.moveTo(cx, rulerY - nh * 0.5);
      ctx.lineTo(cx, rulerY + nh * 0.5);
      ctx.strokeStyle = "#2DD4BF";
      ctx.lineWidth = 2.6 * MAX_DPR;
      ctx.stroke();

      const triY = rulerY - nh * 0.5 - 3 * MAX_DPR;
      const triS = 4.5 * MAX_DPR;
      ctx.fillStyle = "#CCFBF1";
      ctx.beginPath();
      ctx.moveTo(cx, triY);
      ctx.lineTo(cx - triS, triY - triS * 1.35);
      ctx.lineTo(cx + triS, triY - triS * 1.35);
      ctx.closePath();
      ctx.fill();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  const maxHr = 220 - age;
  const modLo = Math.round(maxHr * 0.5);
  const modHi = Math.round(maxHr * 0.7);
  const vigHi = Math.round(maxHr * 0.85);

  return (
    <section className="panel vernier-card" id="target-zones" aria-label={t.title}>
      <div className="vernier-head">
        <div className="vernier-title-group">
          <h2 className="card-title" style={{ fontSize: "1.08rem" }}>{t.title}</h2>
          <p className="vernier-subtitle">{t.subtitle}</p>
        </div>

        <div className="age-stepper-group">
          <button
            type="button"
            className="stepper-btn"
            aria-label={t.decAria}
            disabled={age <= MIN_AGE}
            onClick={() => onAgeChange(clamp(age - 1, MIN_AGE, MAX_AGE))}
          >
            −
          </button>
          <div className="age-readout tnum">
            <span className="age-readout-num">{age}</span>
            <span className="age-readout-unit">{t.unit}</span>
          </div>
          <button
            type="button"
            className="stepper-btn"
            aria-label={t.incAria}
            disabled={age >= MAX_AGE}
            onClick={() => onAgeChange(clamp(age + 1, MIN_AGE, MAX_AGE))}
          >
            +
          </button>
        </div>
      </div>

      <div
        ref={wellRef}
        className="vernier-well"
        tabIndex={0}
        role="slider"
        aria-label={t.sliderAria}
        aria-valuemin={MIN_AGE}
        aria-valuemax={MAX_AGE}
        aria-valuenow={age}
        onPointerDown={(e) => {
          draggingRef.current = true;
          startXRef.current = e.clientX;
          startValRef.current = verValRef.current;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current || !wellRef.current) return;
          const rect = wellRef.current.getBoundingClientRect();
          const dx = (e.clientX - startXRef.current) / Math.max(260, rect.width * 0.65);
          setAgeFromNorm(startValRef.current - dx);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
          verValRef.current = (age - MIN_AGE) / (MAX_AGE - MIN_AGE);
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
          verValRef.current = (age - MIN_AGE) / (MAX_AGE - MIN_AGE);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            onAgeChange(clamp(age + 1, MIN_AGE, MAX_AGE));
          } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            onAgeChange(clamp(age - 1, MIN_AGE, MAX_AGE));
          }
        }}
      >
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>

      <div className="vernier-metrics tnum">
        <div className="mini-stat">
          <span className="mini-stat-label">{t.maxHrLabel}</span>
          <span className="mini-stat-val">{maxHr} {t.bpmUnit}</span>
        </div>
        <div className="mini-stat">
          <span className="mini-stat-label">{t.modZoneLabel}</span>
          <span className="mini-stat-val">{modLo}–{modHi} {t.bpmUnit}</span>
        </div>
        <div className="mini-stat">
          <span className="mini-stat-label">{t.vigZoneLabel}</span>
          <span className="mini-stat-val">{modHi}–{vigHi} {t.bpmUnit}</span>
        </div>
      </div>
    </section>
  );
}
