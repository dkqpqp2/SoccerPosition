"use client";

import { useMemo, useState } from "react";
import { radarValues, rankByPoints, type MonthlyBreakdown } from "@/lib/statsGraph";
import { summarizeOpponents } from "@/lib/headToHead";
import { HUD, MonthColumns } from "./HudCharts";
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
  const [showAllOpp, setShowAllOpp] = useState(false);
  const opponents = useMemo(() => summarizeOpponents(results, year), [results, year]);
  const oppGames = opponents.reduce((s, o) => s + o.games, 0);
  const oppMax = Math.max(1, ...opponents.map(o => o.games));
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
              {visible.map((p, i) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(p.id)}
                    className="w-full flex items-center gap-2 min-h-[40px] px-1 rounded-lg hover:bg-white/5 text-left"
                    aria-label={`${p.name} 상세 보기. 골 ${p.goals}, 어시 ${p.assists}`}
                  >
                    <span className={`w-5 shrink-0 text-center font-mono text-xs ${i < 3 ? "text-amber-400" : "text-gray-500"}`}>{i + 1}</span>
                    <span className={`w-[3.75rem] shrink-0 truncate text-sm ${p.is_me ? "text-amber-300 font-semibold" : "text-gray-200"}`}>{p.name}</span>
                    <span className="flex-1 flex gap-0.5 h-3">
                      {p.goals > 0 && <span className="h-full rounded-l-sm rounded-r-[3px]" style={{ width: `${(p.goals / maxPoints) * 100}%`, background: HUD.goal }} />}
                      {p.assists > 0 && <span className="h-full rounded-sm" style={{ width: `${(p.assists / maxPoints) * 100}%`, background: HUD.assist }} />}
                    </span>
                    <span className="w-[4.75rem] shrink-0 whitespace-nowrap text-right font-mono text-xs text-gray-300">
                      <span className="text-white">{p.goals + p.assists}</span>
                      <span className="text-gray-500"> ({p.goals}+{p.assists})</span>
                    </span>
                  </button>
                </li>
              ))}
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

      {/* ── 상대팀별 경기 ── */}
      <div className={`${HUD.panel} p-3`}>
        <p className="text-sm font-semibold text-gray-200">상대팀별 경기</p>
        {resultsLoading ? (
          <p className="text-center text-xs text-gray-600 py-6">불러오는 중</p>
        ) : opponents.length === 0 ? (
          <p className="text-center text-xs text-gray-600 py-6 break-keep">{year}년에 스코어가 입력된 경기가 없어요. 경기 결과를 입력하면 어느 팀과 많이 했는지 여기에 쌓여요.</p>
        ) : (
          <>
            <p className="text-[11px] text-[#7fb3cc] mt-0.5 mb-2 break-keep">
              {year}년 {oppGames}경기 · {opponents.length}팀
              {opponents[0].games > 1 && ` · 가장 많이 만난 팀은 ${opponents[0].name} (${opponents[0].games}번)`}
            </p>
            <ul className="space-y-2.5">
              {(showAllOpp ? opponents : opponents.slice(0, TOP_N)).map(o => {
                const record = [o.win > 0 ? `${o.win}승` : "", o.draw > 0 ? `${o.draw}무` : "", o.loss > 0 ? `${o.loss}패` : ""].filter(Boolean).join(" ");
                return (
                  <li key={o.name} aria-label={`${o.name} ${o.games}경기${record ? `, ${record}` : ""}`}>
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="min-w-0 truncate text-sm text-gray-200">{o.name}</span>
                      <span className="shrink-0 font-mono text-xs text-gray-300">
                        <span className="text-white">{o.games}경기</span>
                        {record && <span className="text-gray-500"> · {record}</span>}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/5">
                      <div className="h-full rounded-full" style={{ width: `${(o.games / oppMax) * 100}%`, background: HUD.line }} />
                    </div>
                  </li>
                );
              })}
            </ul>
            {opponents.length > TOP_N && (
              <button type="button" onClick={() => setShowAllOpp(v => !v)} className="mt-2 w-full text-xs text-cyan-300/80 hover:text-cyan-200 py-2">
                {showAllOpp ? "접기" : `전체 ${opponents.length}팀 보기`}
              </button>
            )}
            <p className="mt-1 text-[10px] text-gray-600">스코어가 입력된 경기만 세요. 팀 이름은 공백·대소문자·FC 표기가 달라도 같은 팀으로 묶어요.</p>
          </>
        )}
      </div>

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
