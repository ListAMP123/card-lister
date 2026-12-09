"use client";

import { useEffect, useRef, useState } from "react";

// Small single-series charts with hover tooltips. One series each, so no legend.

// Draw at the container's real width so labels stay a readable size on phones.
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(260, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const PAD = { top: 16, right: 16, bottom: 28, left: 56 };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

const fmtMoney = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n >= 100 ? 0 : 2 });

type Tip = { x: number; y: number; label: string; value: string } | null;

function Tooltip({ tip, w }: { tip: Tip; w: number }) {
  if (!tip) return null;
  const left = Math.min(Math.max(tip.x, 50), w - 50);
  return (
    <div className="chart-tip" style={{ left, top: tip.y }}>
      <div className="muted">{tip.label}</div>
      <b>{tip.value}</b>
    </div>
  );
}

export function LineChart({
  points,
  height = 220,
  label,
}: {
  points: { t: number; v: number }[];
  height?: number;
  label: string;
}) {
  const [tip, setTip] = useState<Tip>(null);
  const ref = useRef<SVGSVGElement>(null);
  const [box, W] = useWidth();
  if (points.length === 0) return <p className="muted">No price checks yet.</p>;

  const H = height;
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const max = niceMax(Math.max(...points.map((p) => p.v)) * 1.1);
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const span = Math.max(1, t1 - t0);
  const x = (t: number) => PAD.left + (points.length === 1 ? iw / 2 : ((t - t0) / span) * iw);
  const y = (v: number) => PAD.top + ih - (v / max) * ih;
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const area = `${d} L${x(t1).toFixed(1)},${PAD.top + ih} L${x(t0).toFixed(1)},${PAD.top + ih} Z`;
  const ticks = [0, 0.5, 1].map((f) => f * max);
  const dateFmt = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  function move(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = points[0];
    for (const p of points) if (Math.abs(x(p.t) - px) < Math.abs(x(best.t) - px)) best = p;
    setTip({ x: x(best.t), y: (y(best.v) / H) * r.height, label: dateFmt(best.t), value: fmtMoney(best.v) });
  }

  return (
    <div className="chart" role="img" aria-label={label} ref={box}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerLeave={() => setTip(null)}>
        <defs>
          <linearGradient id="lc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="grid" />
            <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" className="axis">
              {fmtMoney(v)}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 8} className="axis">
          {dateFmt(t0)}
        </text>
        {points.length > 1 && (
          <text x={W - PAD.right} y={H - 8} textAnchor="end" className="axis">
            {dateFmt(t1)}
          </text>
        )}
        <path d={area} fill="url(#lc-fill)" />
        <path d={d} fill="none" stroke="#a78bfa" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {tip && <line x1={tip.x} x2={tip.x} y1={PAD.top} y2={PAD.top + ih} className="crosshair" />}
        {points.map((p) => (
          <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r={4} fill="#a78bfa" stroke="#12121e" strokeWidth={2} />
        ))}
      </svg>
      <Tooltip tip={tip} w={W} />
    </div>
  );
}

export function BarChart({
  bars,
  height = 220,
  label,
}: {
  bars: { label: string; value: number }[];
  height?: number;
  label: string;
}) {
  const [tip, setTip] = useState<Tip>(null);
  const ref = useRef<SVGSVGElement>(null);
  const [box, W] = useWidth();
  const H = height;
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const hi = niceMax(Math.max(0, ...bars.map((b) => b.value)) * 1.1);
  const lo = Math.min(0, ...bars.map((b) => b.value));
  const loN = lo < 0 ? -niceMax(-lo * 1.1) : 0;
  const y = (v: number) => PAD.top + ((hi - v) / (hi - loN)) * ih;
  const slot = iw / Math.max(1, bars.length);
  const bw = Math.min(44, slot * 0.6);
  // Skip a tick that would sit too close to zero and overlap its label.
  const ticks = [loN, 0, hi / 2, hi].filter((v, i, a) => a.indexOf(v) === i && (v === 0 || Math.abs(y(v) - y(0)) >= 22));

  return (
    <div className="chart" role="img" aria-label={label} ref={box}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} onPointerLeave={() => setTip(null)}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className={v === 0 ? "baseline" : "grid"} />
            <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" className="axis">
              {fmtMoney(v)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const cx = PAD.left + slot * i + slot / 2;
          const top = y(Math.max(0, b.value));
          const h = Math.max(b.value === 0 ? 0 : 2, Math.abs(y(b.value) - y(0)));
          const neg = b.value < 0;
          return (
            <g
              key={b.label}
              onPointerEnter={() => {
                const r = ref.current!.getBoundingClientRect();
                setTip({ x: cx, y: (top / H) * r.height, label: b.label, value: fmtMoney(b.value) });
              }}
            >
              <rect x={cx - slot / 2} y={PAD.top} width={slot} height={ih} fill="transparent" />
              <rect
                x={cx - bw / 2}
                y={neg ? y(0) : top}
                width={bw}
                height={h}
                rx={4}
                fill={neg ? "#f87171" : "#8b5cf6"}
                opacity={tip && tip.label !== b.label ? 0.55 : 1}
              />
              <text x={cx} y={H - 8} textAnchor="middle" className="axis">
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
      <Tooltip tip={tip} w={W} />
    </div>
  );
}
