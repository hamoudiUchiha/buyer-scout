import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, ScatterChart, TreemapChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, MarkAreaComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
echarts.use([BarChart, LineChart, ScatterChart, TreemapChart, GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, MarkAreaComponent, VisualMapComponent, CanvasRenderer]);

export function tokens() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n) => cs.getPropertyValue(n).trim();
  return {
    ink: v('--ink'), ink2: v('--ink-2'), ink3: v('--ink-3'), line: v('--line'), grid: v('--chart-grid'), axis: v('--chart-axis'), panel: v('--panel'), panel2: v('--panel-2'),
    accent: v('--accent'), bought: v('--bought'), good: v('--good'), warn: v('--warn'), bad: v('--bad'),
    tier: { A: v('--tier-a'), B: v('--tier-b'), C: v('--tier-c'), D: v('--tier-d') },
    s: [v('--s1'), v('--s2'), v('--s3'), v('--s4'), v('--s5'), v('--s6'), v('--s7'), v('--s8')],
    font: v('--f-body') || 'system-ui', mono: v('--f-mono') || 'monospace',
  };
}

// theme changes (OS setting or the viewer's toggle) re-render charts with the new tokens
function useThemeKey() {
  const [k, setK] = useState(0);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const bump = () => setK((x) => x + 1);
    mq.addEventListener?.('change', bump);
    const mo = new MutationObserver(bump); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { mq.removeEventListener?.('change', bump); mo.disconnect(); };
  }, []);
  return k;
}

export function axisStyle(t) {
  return {
    axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false },
    axisLabel: { color: t.ink3, fontSize: 11, fontFamily: t.font }, splitLine: { lineStyle: { color: t.grid } },
    nameTextStyle: { color: t.ink3, fontSize: 11, fontFamily: t.font },
  };
}
export function tooltipStyle(t) {
  return { backgroundColor: t.panel, borderColor: t.line, borderWidth: 1, textStyle: { color: t.ink, fontSize: 12, fontFamily: t.font }, extraCssText: 'box-shadow: 0 4px 16px rgba(0,0,0,.12); border-radius: 8px;' };
}

export function Chart({ option, height = 260, onClick, ariaLabel }) {
  const ref = useRef(null); const inst = useRef(null);
  const themeKey = useThemeKey();
  useEffect(() => {
    if (!ref.current) return;
    inst.current = echarts.init(ref.current, null, { renderer: 'canvas' });
    const ro = new ResizeObserver(() => inst.current && inst.current.resize());
    ro.observe(ref.current);
    return () => { ro.disconnect(); inst.current && inst.current.dispose(); inst.current = null; };
  }, []);
  useEffect(() => {
    if (!inst.current) return;
    const t = tokens();
    const opt = typeof option === 'function' ? option(t) : option;
    inst.current.setOption({ animationDuration: 500, textStyle: { fontFamily: t.font }, ...opt }, true);
    inst.current.off('click');
    if (onClick) inst.current.on('click', onClick);
  }, [option, themeKey, onClick]);
  return <div ref={ref} className="chart" style={{ height }} role="img" aria-label={ariaLabel} />;
}

// small inline sparkline (SVG) for stat tiles
export function Spark({ values, width = 110, height = 30, color = 'var(--accent)' }) {
  const v = values.filter((x) => Number.isFinite(x));
  if (v.length < 2) return null;
  const min = Math.min(...v), max = Math.max(...v); const rng = max - min || 1;
  const pts = v.map((x, i) => [(i / (v.length - 1)) * (width - 4) + 2, height - 3 - ((x - min) / rng) * (height - 6)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={`${d} L${last[0]},${height} L2,${height} Z`} fill={color} opacity="0.12" />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="3" fill={color} />
    </svg>
  );
}
