"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { HUD, MonthColumns, RadarChart } from "./HudCharts";

export interface HudPlayer {
  id: string;
  name: string;
  jersey_number?: number | null;
  is_me?: boolean;
  goals: number;
  assists: number;
  games_played: number;
  total_matches: number;
  attendance_rate: number;
  gk_quarters?: number;
}

/** 선수 한 명의 HUD 카드: 레이더 + 기록 + 월별 공격 포인트. 하단 탭바(z-40)보다 위(z-50)에 뜬다. */
export default function PlayerHudModal({
  player,
  year,
  radar,
  rank,
  rankedCount,
  monthlyGoals,
  monthlyAssists,
  onClose,
}: {
  player: HudPlayer;
  year: string;
  radar: number[];
  rank: number | null;
  rankedCount: number;
  monthlyGoals: number[];
  monthlyAssists: number[];
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rows: { label: string; value: string }[] = [
    { label: "골", value: String(player.goals) },
    { label: "어시", value: String(player.assists) },
    { label: "참석", value: `${player.games_played}/${player.total_matches}경기 · ${player.attendance_rate}%` },
    { label: "GK 쿼터", value: String(player.gk_quarters ?? 0) },
    { label: "공격 포인트 순위", value: rank ? `${rank}위 / ${rankedCount}명` : "기록 없음" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${player.name} 선수 기록`}
    >
      <div
        className={`w-full max-w-md max-h-[calc(100dvh-3rem)] overflow-y-auto p-4 ${HUD.panel}`}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-1">
          <div>
            <p className="font-mono text-[11px] tracking-widest text-cyan-300/80">PLAYER ANALYSIS · {year}</p>
            <p className="text-lg font-bold text-white mt-0.5">
              {player.name}
              {player.jersey_number != null && <span className="ml-2 font-mono text-sm text-cyan-300/80">#{player.jersey_number}</span>}
              {player.is_me && <span className="ml-2 text-[11px] font-semibold text-amber-400">나</span>}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-9 h-9 -mr-1.5 -mt-1 flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/5"
          >
            <X size={18} />
          </button>
        </div>

        <div className="max-w-[300px] mx-auto">
          <RadarChart values={radar} name={player.name} />
        </div>
        <p className="text-[10px] text-cyan-200/50 text-center -mt-1 mb-3 break-keep">
          골·도움·GK는 팀 최고 기록 대비, 참석은 참석률, 꾸준함은 경기가 있던 달에 나온 비율이에요
        </p>

        <div className="font-mono text-[13px] text-cyan-50/90 mb-4">
          {rows.map((r, i) => (
            <div key={r.label} className={`flex items-center justify-between py-1.5 ${i < rows.length - 1 ? "border-b border-cyan-400/10" : ""}`}>
              <span className="text-[#7fb3cc]">{r.label}</span>
              <span>{r.value}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between mb-1">
          <p className="text-xs font-semibold text-gray-300">월별 공격 포인트</p>
          <div className="flex items-center gap-3 text-[11px] text-gray-400">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: HUD.goal }} />골</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: HUD.assist }} />어시</span>
          </div>
        </div>
        <MonthColumns
          label={`${player.name} 월별 골과 어시`}
          series={[
            { name: "골", color: HUD.goal, values: monthlyGoals },
            { name: "어시", color: HUD.assist, values: monthlyAssists },
          ]}
        />
      </div>
    </div>
  );
}
