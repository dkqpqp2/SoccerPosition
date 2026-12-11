"use client";

import { useState } from "react";
import { X, Zap } from "lucide-react";
import { planQuarters, quarterPlayers, quarterProblems, togglePlay, MAX_PLAN_QUARTERS, type PlanOptions, type QuarterPlan } from "@/lib/quarterPlan";

export interface PlanMember {
  id: string;
  name: string;
  jersey_number?: number | null;
  is_mercenary?: boolean;
}

/** 배정 화면이 들고 있는 계획 전체 (모달을 다시 열어도 이어서 고칠 수 있게) */
export interface PlanState {
  plan: QuarterPlan;
  options: PlanOptions;
  until: Record<string, number | null>;
}

const WEIGHT_CHOICES = [
  { value: 1, label: "같게 (정규 1 : 용병 1)" },
  { value: 1.5, label: "조금 우선 (정규 1.5 : 용병 1)" },
  { value: 2, label: "많이 우선 (정규 2 : 용병 1)" },
  { value: 3, label: "아주 많이 우선 (정규 3 : 용병 1)" },
];

const selectCls = "bg-gray-800 border border-white/10 text-white text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500";

export default function QuarterPlanModal({
  members,
  fieldSize,
  initial,
  onApply,
  onClose,
}: {
  members: PlanMember[]; // 오늘 참가하는 전체 인원
  fieldSize: number; // 한 쿼터에 뛰는 인원(포메이션 자리 수)
  initial: PlanState | null;
  onApply: (state: PlanState) => void;
  onClose: () => void;
}) {
  const [quarters, setQuarters] = useState(initial?.options.quarters ?? 4);
  const [regularWeight, setRegularWeight] = useState(initial?.options.regularWeight ?? 1.5);
  const [mercenaryMin, setMercenaryMin] = useState(initial?.options.mercenaryMin ?? 2);
  const [until, setUntil] = useState<Record<string, number | null>>(initial?.until ?? {});
  const [plan, setPlan] = useState<QuarterPlan | null>(initial?.plan ?? null);
  const [error, setError] = useState("");

  const options: PlanOptions = { quarters, fieldSize, regularWeight, mercenaryWeight: 1, mercenaryMin };
  const regulars = members.filter(m => !m.is_mercenary);
  const mercenaries = members.filter(m => m.is_mercenary);
  const ordered = [...regulars, ...mercenaries];

  // 조건을 바꾸면 이전 계산은 낡은 것이므로 지운다
  function touch() { setPlan(null); setError(""); }

  function compute() {
    const r = planQuarters(ordered.map(m => ({ id: m.id, isMercenary: !!m.is_mercenary, until: until[m.id] ?? null })), options);
    if (r.ok) { setPlan(r.plan); setError(""); } else { setPlan(null); setError(r.error); }
  }

  const cw = quarters > 4 ? "w-5" : "w-6"; // 쿼터가 많으면 칸을 좁힌다
  const problems = plan ? quarterProblems(plan) : [];
  const avg = (list: PlanMember[]) => (plan && list.length > 0 ? (list.reduce((s, m) => s + plan.counts[m.id], 0) / list.length).toFixed(1) : null);

  function row(m: PlanMember) {
    const merc = !!m.is_mercenary;
    return (
      <div key={m.id} className={`flex items-center gap-2 px-2 py-1.5 rounded-lg ${merc ? "bg-amber-500/5" : "bg-white/3"}`}>
        <span className={`text-sm font-medium flex-1 min-w-0 truncate ${merc ? "text-amber-300" : "text-white"}`}>
          {m.jersey_number != null && <span className="text-gray-500 font-normal mr-1">{m.jersey_number}</span>}{m.name}
        </span>
        <select
          value={until[m.id] ?? ""}
          onChange={e => { setUntil(prev => ({ ...prev, [m.id]: e.target.value ? Number(e.target.value) : null })); touch(); }}
          className={`${selectCls} w-[88px] shrink-0`}
          aria-label={`${m.name} 참가 가능 쿼터`}
        >
          <option value="">끝까지</option>
          {Array.from({ length: quarters - 1 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}쿼터까지</option>)}
        </select>
        {plan && (
          <>
            <div className="flex gap-1 shrink-0">
              {Array.from({ length: quarters }, (_, q) => {
                const avail = plan.available[m.id]?.[q];
                const plays = plan.plays[m.id]?.[q];
                return avail ? (
                  <button
                    key={q}
                    onClick={() => setPlan(togglePlay(plan, m.id, q))}
                    className={`${cw} h-6 rounded-md text-[11px] font-bold transition-colors ${plays ? "bg-emerald-500 text-black" : "bg-gray-800 border border-white/10 text-gray-500"}`}
                    aria-label={`${m.name} ${q + 1}쿼터 ${plays ? "출전" : "휴식"}`}
                  >
                    {plays ? "●" : "쉼"}
                  </button>
                ) : (
                  <span key={q} className={`${cw} h-6 rounded-md text-[11px] text-gray-700 flex items-center justify-center`}>×</span>
                );
              })}
            </div>
            <span className="w-4 text-right text-xs font-bold text-gray-400 shrink-0">{plan.counts[m.id]}</span>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/70 z-50 overflow-y-auto" onClick={onClose}>
      <div className="flex min-h-full items-center justify-center px-3 py-6">
        <div className="bg-gray-900 border border-white/10 rounded-lg shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="px-5 py-4 border-b border-white/5 flex items-start justify-between gap-3">
            <div>
              <h3 className="font-bold text-white text-base">쿼터 배분</h3>
              <p className="text-xs text-gray-500 mt-0.5">{members.length}명이 {quarters}쿼터 동안 · 한 쿼터에 {fieldSize}명이 뛰어요</p>
            </div>
            <button onClick={onClose} className="text-gray-500 hover:text-white" aria-label="닫기"><X size={18} /></button>
          </div>

          <div className="overflow-y-auto themed-scroll px-4 py-4 flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-gray-500">쿼터 수</span>
                <select
                  value={quarters}
                  onChange={e => {
                    const n = Number(e.target.value);
                    setQuarters(n);
                    setMercenaryMin(m => Math.min(m, n));
                    setUntil(prev => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, v != null && v >= n ? null : v])));
                    touch();
                  }}
                  className={selectCls}
                >
                  {Array.from({ length: MAX_PLAN_QUARTERS - 1 }, (_, i) => i + 2).map(n => <option key={n} value={n}>{n}쿼터</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-gray-500">용병 최소 출전</span>
                <select value={mercenaryMin} onChange={e => { setMercenaryMin(Number(e.target.value)); touch(); }} className={selectCls}>
                  {Array.from({ length: quarters + 1 }, (_, i) => i).map(n => <option key={n} value={n}>{n === 0 ? "보장 안 함" : `${n}쿼터`}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 col-span-2">
                <span className="text-[11px] text-gray-500">정규 팀원 우선도 (가중치)</span>
                <select value={regularWeight} onChange={e => { setRegularWeight(Number(e.target.value)); touch(); }} className={selectCls}>
                  {WEIGHT_CHOICES.map(w => <option key={w.value} value={w.value}>{w.label}</option>)}
                </select>
              </label>
            </div>

            <div className="flex flex-col gap-1.5">
              <p className="text-[11px] text-gray-500">일찍 가는 사람은 &quot;N쿼터까지&quot;로 바꿔 주세요.{plan && " 칸을 누르면 직접 고칠 수 있어요."}</p>
              {plan && (
                <div className="flex items-center gap-2 px-2 text-[10px] text-gray-600">
                  <span className="flex-1" />
                  <span className="w-[88px] shrink-0" />
                  <div className="flex gap-1 shrink-0">{Array.from({ length: quarters }, (_, q) => <span key={q} className={`${cw} text-center`}>{q + 1}Q</span>)}</div>
                  <span className="w-4 shrink-0" />
                </div>
              )}
              {regulars.length > 0 && <p className="text-xs font-semibold text-gray-600 mt-1">정규 팀원 ({regulars.length}명){avg(regulars) && <span className="font-normal text-gray-500"> · 평균 {avg(regulars)}쿼터</span>}</p>}
              {regulars.map(row)}
              {mercenaries.length > 0 && (
                <p className="flex items-center gap-1 text-xs font-semibold text-amber-400 mt-2"><Zap size={12} /> 용병 ({mercenaries.length}명){avg(mercenaries) && <span className="font-normal text-gray-500"> · 평균 {avg(mercenaries)}쿼터</span>}</p>
              )}
              {mercenaries.map(row)}
              {plan && (
                <div className="flex items-center gap-2 px-2 pt-2 mt-1 border-t border-white/5 text-[11px]">
                  <span className="flex-1 text-gray-500">뛰는 인원</span>
                  <span className="w-[88px] shrink-0" />
                  <div className="flex gap-1 shrink-0">
                    {Array.from({ length: quarters }, (_, q) => {
                      const n = quarterPlayers(plan, q).length;
                      return <span key={q} className={`${cw} text-center font-bold ${n === fieldSize ? "text-emerald-400" : "text-red-400"}`}>{n}</span>;
                    })}
                  </div>
                  <span className="w-4 shrink-0" />
                </div>
              )}
            </div>

            {error && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}
            {problems.length > 0 && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                {problems.map(q => `${q + 1}쿼터`).join(", ")}의 인원이 {fieldSize}명이 아니에요. 칸을 눌러 맞춰 주세요.
              </p>
            )}
          </div>

          <div className="px-4 py-3 border-t border-white/5 flex gap-2">
            <button onClick={compute} className="flex-1 bg-gray-800 hover:bg-gray-700 border border-white/10 text-white font-bold py-3 rounded-lg text-sm transition-colors">
              {plan ? "다시 계산" : "계산"}
            </button>
            <button
              onClick={() => plan && onApply({ plan, options, until })}
              disabled={!plan || problems.length > 0}
              className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:bg-gray-800 disabled:text-gray-600 text-black font-bold py-3 rounded-lg text-sm transition-colors"
            >
              이 계획으로 시작
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
