"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, X } from "lucide-react";
import { JERSEY_RANGES, collectUsedJerseys, firstFreeJersey, rangeOf, type JerseyMember } from "@/lib/jerseyBoard";

/**
 * 등번호 현황판: 우리 팀에서 쓰고 있는 번호를 1~999까지 한눈에 본다.
 * - 위: 쓰는 번호 목록(누르면 그 번호로 이동), 가운데: 100단위 구간 탭 + 10칸 격자, 아래: 선택한 번호의 주인
 * - `onPick`을 주면 빈 번호를 눌러 "이 번호로 정하기"를 할 수 있다(입력칸 옆 "현황 보기"에서 열 때).
 * - 하단 탭바(z-40)와 팀원 추가 창(z-50)보다 위에 뜨도록 z-[80].
 */
export default function JerseyBoardModal({
  onClose,
  onPick,
  members: given,
  selfMemberId = null,
  initialNumber = null,
}: {
  onClose: () => void;
  onPick?: (n: number) => void;
  members?: JerseyMember[];       // 이미 불러온 팀원이 있으면 넘기고, 없으면 여기서 불러온다
  selfMemberId?: string | null;   // 지금 번호를 고르는 사람(자기 번호는 "나"로 표시)
  initialNumber?: number | null;
}) {
  const [fetched, setFetched] = useState<JerseyMember[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [range, setRange] = useState(initialNumber != null ? rangeOf(initialNumber) : 0);
  const [picked, setPicked] = useState<number | null>(initialNumber);

  useEffect(() => {
    if (given) return;
    let alive = true;
    fetch("/api/members")
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then((d: JerseyMember[]) => { if (alive) setFetched(Array.isArray(d) ? d : []); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [given]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const members = given ?? fetched;
  const used = useMemo(() => collectUsedJerseys(members ?? []), [members]);
  const byNumber = useMemo(() => new Map(used.map(u => [u.number, u])), [used]);
  const free = useMemo(() => firstFreeJersey(used), [used]);
  const countByRange = useMemo(
    () => JERSEY_RANGES.map((_, i) => used.filter(u => rangeOf(u.number) === i && u.number >= (i === 0 ? 0 : JERSEY_RANGES[i].from)).length),
    [used],
  );

  const r = JERSEY_RANGES[range];
  // 첫 구간은 0번 자리를 비워 둬서 십의 자리가 세로로 맞는다 (0번은 누가 쓸 때만 칸이 생긴다)
  const cells: (number | null)[] = [];
  if (range === 0) cells.push(byNumber.has(0) ? 0 : null);
  for (let n = r.from; n <= r.to; n++) cells.push(n);

  const pickedUse = picked != null ? byNumber.get(picked) : undefined;
  const pickedIsSelf = !!selfMemberId && !!pickedUse?.members.some(m => m.id === selfMemberId);
  const pickedTakenByOther = !!pickedUse && !pickedIsSelf;

  const jumpTo = (n: number) => { setRange(rangeOf(n)); setPicked(n); };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 px-3"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="등번호 현황"
    >
      <div
        className="w-full max-w-md max-h-[calc(100dvh-3rem)] flex flex-col rounded-2xl border border-white/10 bg-gray-900 p-4"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between shrink-0">
          <div>
            <p className="text-base font-bold text-white">등번호 현황</p>
            <p className="text-xs text-gray-500 mt-0.5">1번부터 999번까지, 우리 팀에서 쓰는 번호예요</p>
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

        {members === null ? (
          <div className="flex items-center justify-center py-16 text-gray-500 text-sm">
            {failed ? "불러오지 못했어요. 잠시 뒤 다시 열어 주세요" : <Loader2 size={20} className="animate-spin" />}
          </div>
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain pr-1">
            {/* 요약 */}
            <div className="grid grid-cols-2 gap-2 mt-3">
              <div className="rounded-xl bg-white/[0.04] border border-white/5 px-3 py-2">
                <p className="text-[11px] text-gray-500">사용 중</p>
                <p className="text-lg font-bold text-amber-300 leading-tight">{used.length}<span className="text-xs text-gray-500 font-normal"> 개 / 999</span></p>
              </div>
              <button
                type="button"
                disabled={free === null}
                onClick={() => free !== null && jumpTo(free)}
                className="rounded-xl bg-white/[0.04] border border-white/5 px-3 py-2 text-left enabled:hover:bg-white/[0.07]"
              >
                <p className="text-[11px] text-gray-500">비어 있는 가장 작은 번호</p>
                <p className="text-lg font-bold text-emerald-400 leading-tight">{free ?? "없음"}</p>
              </button>
            </div>

            {/* 쓰는 번호 목록 */}
            <p className="text-xs font-semibold text-gray-300 mt-4 mb-1.5">쓰고 있는 번호</p>
            {used.length === 0 ? (
              <p className="text-xs text-gray-600 py-2">아직 등번호를 쓰는 팀원이 없어요</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {used.map(u => (
                  <li key={u.number}>
                    <button
                      type="button"
                      onClick={() => jumpTo(u.number)}
                      className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs ${
                        picked === u.number ? "border-cyan-300/70 bg-cyan-400/10" : "border-amber-400/25 bg-amber-400/10"
                      } ${u.members.length > 1 ? "ring-1 ring-red-400/60" : ""}`}
                      aria-label={`${u.number}번 ${u.members.map(m => m.name).join(", ")}${u.members.length > 1 ? " (중복)" : ""}`}
                    >
                      <span className="font-mono font-bold text-amber-300">{u.number}</span>
                      <span className="text-gray-300 max-w-[5.5rem] truncate">{u.members.map(m => m.name).join("·")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* 구간 탭 */}
            <div className="flex gap-1.5 overflow-x-auto mt-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="번호 구간">
              {JERSEY_RANGES.map((g, i) => (
                <button
                  key={g.label}
                  type="button"
                  role="tab"
                  ref={el => { if (range === i) el?.scrollIntoView({ inline: "nearest", block: "nearest" }); }}
                  aria-selected={range === i}
                  onClick={() => setRange(i)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-mono border ${
                    range === i ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-300" : "border-white/10 text-gray-400 hover:bg-white/5"
                  }`}
                >
                  {g.label}
                  {countByRange[i] > 0 && <span className="ml-1 text-amber-300">{countByRange[i]}</span>}
                </button>
              ))}
            </div>

            {/* 격자 */}
            <div className="grid grid-cols-10 gap-[3px] mt-2" role="grid" aria-label={`${r.label}번`}>
              {cells.map((n, i) => {
                if (n === null) return <span key={`blank-${i}`} />;
                const u = byNumber.get(n);
                const isSelf = !!selfMemberId && !!u?.members.some(m => m.id === selfMemberId);
                const dup = (u?.members.length ?? 0) > 1;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPicked(n)}
                    aria-label={u ? `${n}번 ${u.members.map(m => m.name).join(", ")}` : `${n}번 비어 있음`}
                    className={`h-8 rounded-md font-mono text-[11px] leading-none border ${
                      u
                        ? isSelf
                          ? "bg-emerald-500/25 border-emerald-400/60 text-emerald-200"
                          : "bg-amber-400/20 border-amber-400/40 text-amber-200"
                        : "bg-white/[0.03] border-transparent text-gray-600 hover:bg-white/[0.08]"
                    } ${dup ? "ring-1 ring-red-400/70" : ""} ${picked === n ? "outline outline-2 outline-cyan-300" : ""}`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3 mt-2 text-[11px] text-gray-500">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-400/40" />사용 중</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-white/10" />비어 있음</span>
              {selfMemberId && <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-400/60" />내 번호</span>}
            </div>

            </div>

            {/* 선택한 번호 — 스크롤과 상관없이 항상 보이게 아래에 고정 */}
            <div className="shrink-0 mt-3 min-h-[3.25rem] rounded-xl bg-white/[0.04] border border-white/5 px-3 py-2.5 flex items-center justify-between gap-2">
              {picked === null ? (
                <p className="text-xs text-gray-500">번호를 누르면 누가 쓰는지 보여줘요</p>
              ) : (
                <>
                  <p className="text-sm text-white min-w-0">
                    <span className="font-mono font-bold">{picked}번</span>
                    <span className="text-gray-400"> · </span>
                    {pickedUse ? (
                      <span className={pickedTakenByOther ? "text-amber-300" : "text-emerald-300"}>
                        {pickedUse.members.map(m => `${m.name}${m.is_mercenary ? "(용병)" : ""}`).join(", ")}
                        {pickedIsSelf && " (나)"}
                      </span>
                    ) : (
                      <span className="text-emerald-400">비어 있어요</span>
                    )}
                    {pickedUse && pickedUse.members.length > 1 && <span className="block text-[11px] text-red-300">같은 번호를 쓰는 사람이 여럿이에요</span>}
                  </p>
                  {onPick && !pickedTakenByOther && (
                    <button
                      type="button"
                      onClick={() => { onPick(picked); onClose(); }}
                      className="shrink-0 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-3 py-2"
                    >
                      이 번호로 정하기
                    </button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
