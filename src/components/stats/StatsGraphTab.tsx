"use client";

import { useMemo, useState } from "react";
import { radarValues, rankByPoints, type MonthlyBreakdown } from "@/lib/statsGraph";
import { summarizeOpponents } from "@/lib/headToHead";
import { HUD, MonthColumns } from "./HudCharts";
import OpponentPanel from "./OpponentPanel";
import PlayerHudModal, { type HudPlayer } from "./PlayerHudModal";

const TOP_N = 8;
const ZERO12 = new Array<number>(12).fill(0);

/** 통계의 "그래프" 탭: 팀 요약 → 공격 포인트 순위(누르면 선수 HUD) → 월별 팀 득점 */
export default function StatsGraphTab({
  players,
  monthly,
  year,
  results,
  resultsLoading,
}: {
  players: HudPlayer[];
  monthly: MonthlyBreakdown;
  year: string;
  results: { match_date: string; title: string | null; score_us: number | null; score_them: number | null }[];
  resultsLoading: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const opponents = useMemo(() => summarizeOpponents(results, year), [results, year]);
  const [openId, setOpenId] = useState<string | null>(null);

  const ranked = useMemo(() => rankByPoints(players), [players]);
  const totalGoals = players.reduce((s, p) => s + p.goals, 0);
  const totalAssists = players.reduce((s, p) => s + p.assists, 0);
  const totalMatches = players[0]?.total_matches ?? 0;
  const maxPoints = Math.max(1, ...ranked.map(p => p.goals + p.assists));

  const topGoals = Math.max(0, ...players.map(p => p.goals));
  const topScorers = topGoals > 0 ? players.filter(p => p.goals === topGoals) : [];

  // 월별 합계는 경기관리에 기록된 경기만 센다 — 통계 화면에서 직접 입력한 추가 골은 월을 몰라서 빠진다
  const monthlyGoalSum = monthly.team.goals.reduce((a, b) => a + b, 0);
  const extraGoals = Math.max(0, totalGoals - monthlyGoalSum);

  const radarTeam = useMemo(() => ({
    maxGoals: Math.max(0, ...players.map(p => p.goals)),
    maxAssists: Math.max(0, ...players.map(p => p.assists)),
    maxGk: Math.max(0, ...players.map(p => p.gk_quarters ?? 0)),
    matchMonths: monthly.team.matches.map(n => n > 0),
  }), [players, monthly]);

  const open = players.find(p => p.id === openId) ?? null;
  const visible = showAll ? ranked : ranked.slice(0, TOP_N);

  if (players.length === 0) {
    return <p className="text-center text-sm text-gray-600 py-16">팀원 데이터가 없어요</p>;
  }

  return (
    <div className="space-y-4">
      {/* ── 팀 요약 ── */}
      <div className={`${HUD.panel} p-3`}>
        <p className="font-mono text-[11px] tracking-widest text-cyan-300/80 mb-2">SEASON {year} · {totalMatches} MATCHES</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: "팀 득점", value: String(totalGoals), unit: "골" },
            { label: "팀 도움", value: String(totalAssists), unit: "어시" },
            { label: "경기", value: String(totalMatches), unit: "경기" },
            {
              label: "득점왕",
              value: topScorers.length === 0 ? "-" : topScorers.length === 1 ? topScorers[0].name : `${topScorers[0].name} 외 ${topScorers.length - 1}`,
              unit: topScorers.length > 0 ? `${topGoals}골` : "",
            },
          ].map(k => (
            <div key={k.label} className="rounded-lg bg-white/[0.03] border border-cyan-400/10 px-3 py-2">
              <p className="text-[11px] text-[#7fb3cc]">{k.label}</p>
              <p className="font-mono text-xl text-white leading-tight truncate">
                {k.value}
                {k.unit && <span className="ml-1 text-xs text-cyan-300/80">{k.unit}</span>}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* ── 공격 포인트 순위 ── */}
      <div className={`${HUD.panel} p-3`}>
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold text-gray-200">공격 포인트 순위</p>
          <div className="flex items-center gap-3 text-[11px] text-gray-400">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: HUD.goal }} />골</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: HUD.assist }} />어시</span>
          </div>
        </div>
        {ranked.length === 0 ? (
          <p className="text-center text-xs text-gray-600 py-8 break-keep">아직 기록된 골·어시가 없어요. 경기관리에서 경기 결과를 입력하면 여기에 그래프로 쌓여요.</p>
        ) : (
          <>
            <ul className="space-y-1">
              {visible.map((p, i) => {
                const pts = p.goals + p.assists;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(p.id)}
                      className={`w-full flex items-center gap-2 min-h-[44px] px-1.5 rounded-lg text-left hover:bg-white/5 ${p.is_me ? "bg-amber-400/[0.06]" : ""}`}
                      aria-label={`${p.name} 상세 보기. 골 ${p.goals}, 어시 ${p.assists}`}
                    >
                      <span
                        className={`w-6 h-6 shrink-0 flex items-center justify-center rounded-md font-mono text-xs ${
                          i === 0 ? "bg-amber-400/20 text-amber-300 border border-amber-400/40"
                          : i < 3 ? "bg-white/[0.06] text-amber-200/90 border border-white/10"
                          : "text-gray-500"
                        }`}
                      >{i + 1}</span>
                      <span className="w-[3.75rem] shrink-0 truncate text-sm">
                        <span className={p.is_me ? "text-amber-300 font-semibold" : "text-gray-100"}>{p.name}</span>
                      </span>
                      <span className="flex-1 flex gap-0.5 h-3 rounded-full bg-white/[0.04] overflow-hidden">
                        {p.goals > 0 && <span className="h-full rounded-l-full rounded-r-[3px]" style={{ width: `${(p.goals / maxPoints) * 100}%`, background: HUD.goal }} />}
                        {p.assists > 0 && <span className="h-full rounded-[3px]" style={{ width: `${(p.assists / maxPoints) * 100}%`, background: HUD.assist }} />}
                      </span>
                      <span className="w-[4.75rem] shrink-0 whitespace-nowrap text-right font-mono text-xs text-gray-300">
                        <span className="text-white text-sm">{pts}</span>
                        <span className="text-gray-500"> ({p.goals}+{p.assists})</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {ranked.length > TOP_N && (
              <button
                type="button"
                onClick={() => setShowAll(v => !v)}
                className="mt-2 w-full text-xs text-cyan-300/80 hover:text-cyan-200 py-2"
              >
                {showAll ? "접기" : `전체 ${ranked.length}명 보기`}
              </button>
            )}
            <p className="mt-1 text-[10px] text-gray-600">이름을 누르면 그 선수의 상세 기록이 열려요</p>
          </>
        )}
      </div>

      {/* ── 월별 팀 득점 ── */}
      <div className={`${HUD.panel} p-3`}>
        <p className="text-sm font-semibold text-gray-200 mb-1">월별 팀 득점</p>
        <MonthColumns
          label="월별 팀 득점"
          highlightPeak
          series={[{ name: "골", color: HUD.goal, values: monthly.team.goals }]}
        />
        {extraGoals > 0 && (
          <p className="mt-1 text-[10px] text-gray-600 break-keep">
            월별 그래프에는 경기관리에 기록된 {monthlyGoalSum}골만 담겨 있어요. 전체 {totalGoals}골 중 나머지 {extraGoals}골은 통계 화면에서 직접 입력한 기록이라 어느 달인지 알 수 없어요.
          </p>
        )}
      </div>

      {/* ── 상대팀별 전적 + 골득실 ── */}
      <OpponentPanel opponents={opponents} year={year} loading={resultsLoading} />

      {open && (
        <PlayerHudModal
          player={open}
          year={year}
          radar={radarValues(
            {
              goals: open.goals,
              assists: open.assists,
              attendance_rate: open.attendance_rate,
              gk_quarters: open.gk_quarters ?? 0,
              monthlyGames: monthly.players[open.id]?.games ?? ZERO12,
            },
            radarTeam,
          )}
          rank={ranked.findIndex(p => p.id === open.id) + 1 || null}
          rankedCount={ranked.length}
          monthlyGoals={monthly.players[open.id]?.goals ?? ZERO12}
          monthlyAssists={monthly.players[open.id]?.assists ?? ZERO12}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}
