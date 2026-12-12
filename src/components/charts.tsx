/**
 * AFSHAR CHART KIT — hand-crafted, dependency-free SVG charts.
 * Theme-aware (uses --lux-* CSS variables) and safe in RTL layouts.
 */
import { useId, useMemo } from 'react';
import { ArrowDownLeft, ArrowUpLeft } from 'lucide-react';

export type SeriesPoint = { label: string; value: number; hint?: string };

const smoothPath = (points: Array<[number, number]>): string => {
  if (points.length < 2) return '';
  let d = `M ${points[0][0]},${points[0][1]}`;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const cx = (x0 + x1) / 2;
    d += ` C ${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
};

/* ------------------------------------------------------------------ AreaChart */
export function AreaChart({ points, height = 190, formatValue, tone = 'accent' }: {
  points: SeriesPoint[];
  height?: number;
  formatValue: (value: number) => string;
  tone?: 'accent' | 'gold' | 'danger';
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const W = 600;
  const H = height;
  const pad = { top: 12, right: 8, bottom: 22, left: 8 };
  const max = Math.max(1, ...points.map((p) => p.value));
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const step = points.length > 1 ? innerW / (points.length - 1) : innerW;
  const coords = points.map((p, i) => {
    const x = pad.left + i * step;
    const y = pad.top + innerH - (p.value / max) * innerH;
    return [x, y] as [number, number];
  });
  const line = smoothPath(coords);
  const area = `${line} L ${pad.left + (points.length - 1) * step},${pad.top + innerH} L ${pad.left},${pad.top + innerH} Z`;
  const gridLines = [0.25, 0.5, 0.75].map((f) => pad.top + innerH - innerH * f);
  const strokeVar = tone === 'accent' ? 'var(--lux-accent)' : tone === 'gold' ? 'var(--lux-gold)' : 'var(--lux-danger)';
  return <svg className="af-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="نمودار روند" preserveAspectRatio="none" style={{ width: '100%', height }}>
    <defs>
      <linearGradient id={`af-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={strokeVar} stopOpacity=".32" />
        <stop offset="100%" stopColor={strokeVar} stopOpacity=".02" />
      </linearGradient>
    </defs>
    {gridLines.map((y) => <line key={y} x1={pad.left} x2={W - pad.right} y1={y} y2={y} className="af-chart__grid" />)}
    <line x1={pad.left} x2={W - pad.right} y1={pad.top + innerH} y2={pad.top + innerH} className="af-chart__axis" />
    <path d={area} fill={`url(#af-area-${uid})`} />
    <path d={line} fill="none" stroke={strokeVar} strokeWidth="2.6" strokeLinecap="round" />
    {coords.map(([x, y], i) => (
      <g key={i}>
        <circle cx={x} cy={y} r="7" fill="transparent">
          <title>{`${points[i].label}: ${points[i].hint ?? formatValue(points[i].value)}`}</title>
        </circle>
        {points.length <= 16 && <circle cx={x} cy={y} r="3" fill="var(--lux-surface)" stroke={strokeVar} strokeWidth="2" />}
      </g>
    ))}
    {points.map((p, i) => (points.length <= 16 && (i % Math.ceil(points.length / 8) === 0 || i === points.length - 1)
      ? <text key={`l${i}`} x={coords[i][0]} y={H - 6} textAnchor="middle" className="af-chart__tick">{p.label}</text>
      : null))}
  </svg>;
}

/* ------------------------------------------------------------------ DonutChart */
export function DonutChart({ segments, centerValue, centerLabel, size = 168, thickness = 21 }: {
  segments: Array<{ label: string; value: number; color: string }>;
  centerValue: string;
  centerLabel: string;
  size?: number;
  thickness?: number;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const r = (size - thickness) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  return <div className="af-donut">
    <div className="af-donut__ring" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="سهم وضعیت‌ها">
        <circle cx={c} cy={c} r={r} fill="none" stroke="var(--lux-surface-3)" strokeWidth={thickness} />
        {total > 0 && segments.map((s) => {
          const frac = s.value / total;
          const dash = `${frac * circ} ${circ}`;
          const el = <circle key={s.label} cx={c} cy={c} r={r} fill="none" stroke={s.color} strokeWidth={thickness}
            strokeDasharray={dash} strokeDashoffset={-offset * circ} transform={`rotate(-90 ${c} ${c})`} strokeLinecap="butt">
            <title>{`${s.label}: ${s.value.toLocaleString('fa-IR')}`}</title>
          </circle>;
          offset += frac;
          return el;
        })}
      </svg>
      <div className="af-donut__center"><b>{centerValue}</b><small>{centerLabel}</small></div>
    </div>
    <ul className="af-donut__legend">
      {segments.map((s) => <li key={s.label}><i style={{ background: s.color }} /><span>{s.label}</span><b>{s.value.toLocaleString('fa-IR')}</b></li>)}
    </ul>
  </div>;
}

/* ------------------------------------------------------------------ MiniBars */
export function MiniBars({ values, labels, tone = 'accent' }: { values: number[]; labels: string[]; tone?: 'accent' | 'gold' }) {
  const max = Math.max(1, ...values);
  const color = tone === 'accent' ? 'var(--lux-accent)' : 'var(--lux-gold)';
  return <div className="af-minibars" role="img" aria-label="نمودار روزانه">
    {values.map((v, i) => <div key={i} className="af-minibars__col" title={`${labels[i]}: ${v.toLocaleString('fa-IR')}`}>
      <i style={{ height: `${Math.max(6, (v / max) * 100)}%`, background: color, opacity: v ? 1 : .28 }} />
    </div>)}
  </div>;
}

/* ------------------------------------------------------------------ DualBars */
export function DualBars({ a, b, labels, labelA, labelB }: {
  a: number[]; b: number[]; labels: string[]; labelA: string; labelB: string;
}) {
  const max = Math.max(1, ...a, ...b);
  return <div className="af-dualbars">
    <div className="af-dualbars__chart" role="img" aria-label="مقایسه درآمد و هزینه">
      {labels.map((label, i) => <div key={i} className="af-dualbars__group" title={`${label} — ${labelA}: ${a[i].toLocaleString('fa-IR')} · ${labelB}: ${b[i].toLocaleString('fa-IR')}`}>
        <div className="af-dualbars__pair">
          <i style={{ height: `${Math.max(4, (a[i] / max) * 100)}%` }} className="is-a" />
          <i style={{ height: `${Math.max(4, (b[i] / max) * 100)}%` }} className="is-b" />
        </div>
        <small>{label}</small>
      </div>)}
    </div>
    <div className="af-dualbars__legend"><span><i className="is-a" />{labelA}</span><span><i className="is-b" />{labelB}</span></div>
  </div>;
}

/* ------------------------------------------------------------------ BarList */
export function BarList({ rows, formatValue }: {
  rows: Array<{ label: string; value: number; hint?: string }>;
  formatValue: (value: number) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return <ul className="af-barlist">
    {rows.map((row, i) => <li key={row.label}>
      <span className="af-barlist__rank">{(i + 1).toLocaleString('fa-IR')}</span>
      <div className="af-barlist__body">
        <div className="af-barlist__meta"><b>{row.label}</b><small>{formatValue(row.value)}</small></div>
        <div className="af-barlist__track"><i style={{ width: `${Math.max(5, (row.value / max) * 100)}%` }} /></div>
      </div>
    </li>)}
  </ul>;
}

/* ------------------------------------------------------------------ DeltaChip */
export function DeltaChip({ current, previous, invert = false }: { current: number; previous: number; invert?: boolean }) {
  const delta = useMemo(() => {
    if (previous <= 0) return current > 0 ? 100 : 0;
    return Math.round(((current - previous) / previous) * 100);
  }, [current, previous]);
  const up = delta >= 0;
  const good = invert ? !up : up;
  return <span className={`af-delta ${good ? 'af-delta--good' : 'af-delta--bad'}`}>
    {up ? <ArrowUpLeft size={13} /> : <ArrowDownLeft size={13} />}
    {`${Math.abs(delta).toLocaleString('fa-IR')}٪`}
    <small>نسبت به ماه گذشته</small>
  </span>;
}

/* ------------------------------------------------------------------ RadialGauge */
export function RadialGauge({ value, max, label, size = 120, tone = 'accent' }: {
  value: number; max: number; label: string; size?: number; tone?: 'accent' | 'gold';
}) {
  const frac = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const thickness = 13;
  const r = (size - thickness) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const color = tone === 'accent' ? 'var(--lux-accent)' : 'var(--lux-gold)';
  return <div className="af-gauge" style={{ width: size, height: size }}>
    <svg viewBox={`0 0 ${size} ${size}`}>
      <circle cx={c} cy={c} r={r} fill="none" stroke="var(--lux-surface-3)" strokeWidth={thickness} />
      <circle cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={thickness} strokeLinecap="round"
        strokeDasharray={`${frac * circ} ${circ}`} transform={`rotate(-90 ${c} ${c})`} />
    </svg>
    <div className="af-gauge__center"><b>{value.toLocaleString('fa-IR')}</b><small>{label}</small></div>
  </div>;
}
