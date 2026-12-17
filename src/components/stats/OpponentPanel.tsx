"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { OpponentSummary } from "@/lib/headToHead";
import { HUD } from "./HudCharts";

const TOP_N = 8;

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");
const netColor = (n: number) => (n > 0 ? HUD.win : n < 0 ? HUD.loss : HUD.draw);
/** "2026-12-20" → "12.20" (Date로 바꾸지 않고 글자만 자른다: 시간대 오류 방지) */
const mmdd = (d: string) => `${d.slice(5, 7)}.${d.slice(8, 10)}`;

/** 가운데(0)를 기준으로 득점이 많으면 오른쪽(초록), 실점이 많으면 왼쪽(빨강)으로 뻗는 막대 */
function DiffBar({ net, max, thick = false }: { net: number; max: number; thick?: boolean }) {
  const w = Math.min(50, (Math.abs(net) / max) * 50);
  return (
    <span className={`relative flex-1 ${thick ? "h-2.5" : "h-1.5"} rounded-full bg-white/[0.04]`} aria-hidden="true">
      <span className="absolute inset-y-[-2px] left-1/2 w-px bg-cyan-200/25" />
      {net !== 0 && (
        <span
          className={`absolute inset-y-0 ${net > 0 ? "left-1/2 rounded-r-full" : "right-1/2 rounded-l-full"}`}
          style={{ width: `${Math.max(w, 2)}%`, background: netColor(net) }}
        />
      )}
    </span>
  );
}

/** 통계 그래프 탭의 "상대팀별 전적": 어느 팀과 몇 번 했는지, 전적, 그리고 득점−실점 골득실 그래프. 팀을 누르면 경기별 골득실이 펼쳐진다. */
export default function OpponentPanel({
  opponents,
  year,
  loading,
}: {
  opponents: OpponentSummary[];
  year: string;
  loading: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const [openName, setOpenName] = useState<string | null>(null);

  const total = useMemo(() => {
    const t = { games: 0, win: 0, draw: 0, loss: 0, gf: 0, ga: 0 };
    opponents.forEach(o => {
      t.games += o.games; t.win += o.win; t.draw += o.draw; t.loss += o.loss; t.gf += o.gf; t.ga += o.ga;
    });
    return t;
  }, [opponents]);
  const netMax = Math.max(1, ...opponents.map(o => Math.abs(o.gf - o.ga)));
  const matchMax = Math.max(1, ...opponents.flatMap(o => o.meetings.map(m => Math.abs(m.us - m.them))));
  const totalNet = total.gf - total.ga;
  const visible = showAll ? opponents : opponents.slice(0, TOP_N);

  return (
    <div className={`${HUD.panel} p-3`}>
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-gray-200">상대팀별 전적</p>
        <p className="font-mono text-[11px] tracking-widest text-cyan-300/80">VS · {year}</p>
      </div>

      {loading ? (
        <p className="text-center text-xs text-gray-600 py-6">불러오는 중</p>
      ) : opponents.length === 0 ? (
        <p className="text-center text-xs text-gray-600 py-6 break-keep">{year}년에 스코어가 입력된 경기가 없어요. 경기 결과를 입력하면 어느 팀과 어떻게 싸웠는지 여기에 쌓여요.</p>
      ) : (
        <>
          {/* 한 해 전체 요약 */}
          <div className="grid grid-cols-3 gap-2 mt-2">
            <div className="rounded-lg bg-white/[0.03] border border-cyan-400/10 px-2.5 py-2">
              <p className="text-[11px] text-[#7fb3cc]">전적</p>
              <p className="font-mono text-base text-white leading-tight whitespace-nowrap">
                <span style={{ color: HUD.win }}>{total.win}</span>
                <span className="text-gray-500">·</span>
                <span style={{ color: HUD.draw }}>{total.draw}</span>
                <span className="text-gray-500">·</span>
                <span style={{ color: HUD.loss }}>{total.loss}</span>
              </p>
              <p className="text-[10px] text-gray-500 mt-0.5">승·무·패</p>
            </div>
            <div className="rounded-lg bg-white/[0.03] border border-cyan-400/10 px-2.5 py-2">
              <p className="text-[11px] text-[#7fb3cc]">득점:실점</p>
              <p className="font-mono text-base text-white leading-tight whitespace-nowrap">{total.gf}:{total.ga}</p>
              <p className="text-[10px] text-gray-500 mt-0.5">{opponents.length}팀 · {total.games}경기</p>
            </div>
            <div className="rounded-lg bg-white/[0.03] border border-cyan-400/10 px-2.5 py-2">
              <p className="text-[11px] text-[#7fb3cc]">골득실</p>
              <p className="font-mono text-base leading-tight" style={{ color: netColor(totalNet) }}>{signed(totalNet)}</p>
              <p className="text-[10px] text-gray-500 mt-0.5">득점−실점</p>
            </div>
          </div>

          <div className="flex items-center gap-3 mt-3 mb-1 text-[11px] text-gray-400">
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: HUD.win }} />득점이 많음</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: HUD.loss }} />실점이 많음</span>
            <span className="ml-auto text-gray-600">가운데가 0</span>
          </div>

          <ul className="divide-y divide-cyan-400/10">
            {visible.map(o => {
              const net = o.gf - o.ga;
              const scored = o.win + o.draw + o.loss > 0;
              const isOpen = openName === o.name;
              const record = [o.win > 0 ? `${o.win}승` : "", o.draw > 0 ? `${o.draw}무` : "", o.loss > 0 ? `${o.loss}패` : ""].filter(Boolean).join(" ");
              return (
                <li key={o.name}>
                  <button
                    type="button"
                    onClick={() => setOpenName(isOpen ? null : o.name)}
                    aria-expanded={isOpen}
                    aria-label={`${o.name} ${o.games}경기${record ? `, ${record}` : ""}${scored ? `, 득점 ${o.gf} 실점 ${o.ga}, 골득실 ${signed(net)}` : ""}. ${isOpen ? "경기별 기록 접기" : "경기별 기록 보기"}`}
                    className="w-full text-left py-2.5 px-1 rounded-lg hover:bg-white/5 min-h-[44px]"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-sm text-gray-100">{o.name}</span>
                      <span className="shrink-0 flex items-center gap-1 font-mono text-xs text-gray-400">
                        {o.games}경기
                        <ChevronDown size={14} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} />
                      </span>
                    </span>
                    {scored ? (
                      <>
                        <span className="mt-0.5 flex items-center gap-2 font-mono text-[11px]">
                          <span className="flex gap-1.5">
                            {o.win > 0 && <span style={{ color: HUD.win }}>{o.win}승</span>}
                            {o.draw > 0 && <span style={{ color: HUD.draw }}>{o.draw}무</span>}
                            {o.loss > 0 && <span style={{ color: HUD.loss }}>{o.loss}패</span>}
                          </span>
                          <span className="ml-auto text-gray-500">득 {o.gf} · 실 {o.ga}</span>
                        </span>
                        <span className="mt-1.5 flex items-center gap-2">
                          <DiffBar net={net} max={netMax} thick />
                          <span className="w-9 shrink-0 text-right font-mono text-xs" style={{ color: netColor(net) }}>{signed(net)}</span>
                        </span>
                      </>
                    ) : (
                      <span className="mt-0.5 block text-[11px] text-gray-600">스코어가 입력되지 않았어요</span>
                    )}
                  </button>

                  {isOpen && o.meetings.length > 0 && (
                    <ul className="mb-2 ml-1 mr-1 rounded-lg bg-white/[0.03] border border-cyan-400/10 px-2.5 py-1">
                      {[...o.meetings].reverse().map(m => {
                        const d = m.us - m.them;
                        return (
                          <li key={m.date + m.us + m.them} className="flex items-center gap-2 py-1.5 font-mono text-xs">
                            <span className="w-11 shrink-0 text-gray-500">{mmdd(m.date)}</span>
                            <span className="w-12 shrink-0 text-white">{m.us} : {m.them}</span>
                            <DiffBar net={d} max={matchMax} />
                            <span className="w-8 shrink-0 text-right" style={{ color: netColor(d) }}>{signed(d)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>

          {opponents.length > TOP_N && (
            <button type="button" onClick={() => setShowAll(v => !v)} className="mt-1 w-full text-xs text-cyan-300/80 hover:text-cyan-200 py-2">
              {showAll ? "접기" : `전체 ${opponents.length}팀 보기`}
            </button>
          )}
          <p className="mt-1 text-[10px] text-gray-600 break-keep">팀을 누르면 경기별 골득실이 펼쳐져요. 스코어가 입력된 경기만 세고, 팀 이름은 공백·대소문자·FC 표기가 달라도 같은 팀으로 묶어요.</p>
        </>
      )}
    </div>
  );
}
