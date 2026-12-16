"use client";

import { useState } from "react";
import { RADAR_LABELS } from "@/lib/statsGraph";

// 통계 그래프 탭 공통 색 (다크 배경 기준). 골=파랑, 어시=주황은 순위·월별·선수 화면 모두 같은 색으로 고정한다.
export const HUD = {
  goal: "#338ced",
  assist: "#e76624",
  line: "#38d0ff",       // HUD 포인트(레이더, 선택 강조)
  grid: "#14405a",       // 가는 보조선
  panel: "rounded-xl border border-cyan-400/15 bg-[#07121c]",
} as const;

/** 월별 막대 (12칸). series가 2개면 아래부터 쌓는다. 막대를 누르면 그 달 값이 위에 표시된다. */
export function MonthColumns({
  series,
  label,
  highlightPeak = false,
}: {
  series: { name: string; color: string; values: number[] }[];
  label: string;
  highlightPeak?: boolean;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const totals = Array.from({ length: 12 }, (_, i) => series.reduce((s, x) => s + (x.values[i] ?? 0), 0));
  const max = Math.max(1, ...totals);
  const peak = Math.max(...totals) > 0 ? totals.indexOf(Math.max(...totals)) : -1;
  const shown = picked ?? (highlightPeak ? peak : -1);

  const W = 336, BASE = 112, MAXH = 84, STEP = 28, BW = 18;
  return (
    <div>
      <p className="h-5 text-xs font-mono text-cyan-100/90">
        {shown >= 0
          ? `${shown + 1}월 · ${series.map(s => `${s.name} ${s.values[shown] ?? 0}`).join(" / ")}`
          : "막대를 눌러 보세요"}
      </p>
      <svg viewBox={`0 0 ${W} 136`} width="100%" role="img" aria-label={`${label}: ${totals.map((t, i) => `${i + 1}월 ${t}`).join(", ")}`}>
        <title>{label}</title>
        {[0.5, 1].map(f => (
          <line key={f} x1="0" x2={W} y1={BASE - MAXH * f} y2={BASE - MAXH * f} stroke={HUD.grid} strokeWidth="1" strokeDasharray="2 4" />
        ))}
        {totals.map((t, i) => {
          const x = i * STEP + (STEP - BW) / 2;
          let y = BASE;
          return (
            <g key={i} onClick={() => setPicked(p => (p === i ? null : i))} style={{ cursor: "pointer" }}>
              <rect x={i * STEP} y={BASE - MAXH - 6} width={STEP} height={MAXH + 6 + 18} fill="transparent" />
              {series.map(s => {
                const v = s.values[i] ?? 0;
                if (v <= 0) return null;
                const h = Math.max(3, (v / max) * MAXH);
                y -= h;
                return <rect key={s.name} x={x} y={y} width={BW} height={h - 1} rx="3" fill={s.color} opacity={shown >= 0 && shown !== i ? 0.45 : 1} />;
              })}
              {t === 0 && <rect x={x} y={BASE - 2} width={BW} height="2" rx="1" fill={HUD.grid} />}
              <text x={i * STEP + STEP / 2} y={BASE + 15} textAnchor="middle" fontSize="11" fill={shown === i ? "#cfeaf7" : "#7fb3cc"}>{i + 1}</text>
            </g>
          );
        })}
        <line x1="0" x2={W} y1={BASE} y2={BASE} stroke={HUD.grid} strokeWidth="1" />
      </svg>
    </div>
  );
}

/** 선수 레이더 (골·도움·참석·키퍼·꾸준함, 값은 0~1) */
export function RadarChart({ values, name }: { values: number[]; name: string }) {
  const cx = 130, cy = 120, R = 85;
  const pt = (i: number, f: number): [number, number] => {
    const a = ((-90 + 72 * i) * Math.PI) / 180;
    return [cx + R * f * Math.cos(a), cy + R * f * Math.sin(a)];
  };
  const poly = (f: number[]) => f.map((v, i) => pt(i, v).map(n => n.toFixed(1)).join(",")).join(" ");
  return (
    <svg viewBox="0 0 260 240" width="100%" role="img" aria-label={`${name} 레이더: ${RADAR_LABELS.map((l, i) => `${l} ${Math.round(values[i] * 100)}`).join(", ")}`}>
      <title>{`${name} 레이더`}</title>
      {[0.25, 0.5, 0.75, 1].map(f => (
        <polygon key={f} points={poly([f, f, f, f, f])} fill="none" stroke={HUD.grid} strokeWidth="1" />
      ))}
      {RADAR_LABELS.map((l, i) => {
        const [x, y] = pt(i, 1);
        const [lx, ly] = pt(i, 1.2);
        return (
          <g key={l}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke={HUD.grid} strokeWidth="1" />
            <text x={lx} y={ly + 4} textAnchor="middle" fontSize="12" fill="#7fb3cc">{l}</text>
          </g>
        );
      })}
      <polygon points={poly(values)} fill={HUD.line} fillOpacity="0.18" stroke={HUD.line} strokeWidth="2" strokeLinejoin="round" />
      {values.map((v, i) => {
        const [x, y] = pt(i, v);
        return <circle key={i} cx={x} cy={y} r="4" fill={HUD.line} stroke="#07121c" strokeWidth="2" />;
      })}
    </svg>
  );
}
