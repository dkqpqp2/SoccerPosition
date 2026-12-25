"use client";

import { compactWon, balanceFlow } from "@/lib/duesStats";
import { HUD } from "@/components/stats/HudCharts";

// 회비 화면의 "한눈에 보기" 조각들. 통계 그래프 탭과 같은 HUD 톤(어두운 청록 패널 + 모노 숫자)에
// 수입=초록, 지출=빨강, 회비·강조=시안을 고정해서 쓴다. 색만으로 구분하지 않도록 +/- 부호와 글자를 같이 둔다.

export const won = (n: number) => n.toLocaleString("ko-KR") + "원";

export const HUD_CARD = "rounded-lg bg-white/[0.03] border border-cyan-400/10";

/** 작은 라벨 + 큰 숫자 타일 */
export function StatTile({
  label, value, sub, color, title,
}: { label: string; value: string; sub?: string; color?: string; title?: string }) {
  return (
    <div className={`${HUD_CARD} px-3 py-2 min-w-0`} title={title} aria-label={title}>
      <p className="text-[11px] text-[#7fb3cc]">{label}</p>
      <p className="font-mono text-base leading-tight truncate" style={{ color: color ?? "#fff" }}>{value}</p>
      {sub && <p className="text-[10px] text-gray-500 mt-0.5 truncate">{sub}</p>}
    </div>
  );
}

/** 잔액 현황 맨 위: 현재 잔액 + "들어온 돈 vs 나간 돈" 막대 + 항목별 금액 */
export function BalanceHero({
  summary,
}: {
  summary: { initial_balance: number; total_collected: number; total_income: number; total_expenses: number; balance: number };
}) {
  const f = balanceFlow(summary);
  const max = Math.max(1, f.totalIn, f.out);
  const negative = summary.balance < 0;
  const usedPct = Math.round(f.outRatio * 100);

  const inParts = [
    { key: "initial", label: "초기 보유 금액", value: summary.initial_balance, color: HUD.draw },
    { key: "dues", label: "회비 납부 합계", value: summary.total_collected, color: HUD.line },
    { key: "income", label: "기타 수입 (벌금·찬조금 등)", value: summary.total_income, color: HUD.win },
  ];

  return (
    <div className={`${HUD.panel} p-4`}>
      <p className="font-mono text-[11px] tracking-widest text-cyan-300/80">BALANCE · 현재 잔액</p>
      <p className="font-mono text-4xl leading-tight mt-1" style={{ color: negative ? HUD.loss : "#e6f6ff" }}>
        {won(summary.balance)}
      </p>
      <p className="text-[11px] text-[#7fb3cc] mt-0.5 break-keep">
        {f.totalIn <= 0
          ? "아직 들어온 돈이 없어요"
          : negative
            ? `들어온 돈보다 ${won(-summary.balance)} 더 썼어요`
            : `들어온 돈의 ${usedPct}%를 썼고 ${100 - usedPct}%가 남아 있어요`}
      </p>

      <div className="mt-4 space-y-3" role="img" aria-label={`들어온 돈 ${won(f.totalIn)}, 나간 돈 ${won(f.out)}, 잔액 ${won(summary.balance)}`}>
        <div>
          <div className="flex items-baseline justify-between text-xs mb-1">
            <span className="text-gray-400">들어온 돈</span>
            <span className="font-mono" style={{ color: HUD.win }}>+{won(f.totalIn)}</span>
          </div>
          <div className="flex gap-0.5 h-3 rounded-full bg-white/[0.04] overflow-hidden" style={{ width: "100%" }}>
            {inParts.filter(p => p.value > 0).map(p => (
              <span key={p.key} className="h-full rounded-[3px] first:rounded-l-full last:rounded-r-full" style={{ width: `${(p.value / max) * 100}%`, background: p.color }} />
            ))}
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between text-xs mb-1">
            <span className="text-gray-400">나간 돈</span>
            <span className="font-mono" style={{ color: HUD.loss }}>−{won(f.out)}</span>
          </div>
          <div className="flex h-3 rounded-full bg-white/[0.04] overflow-hidden">
            {f.out > 0 && <span className="h-full rounded-full" style={{ width: `${(f.out / max) * 100}%`, background: HUD.loss }} />}
          </div>
        </div>
      </div>

      <ul className="mt-4 divide-y divide-cyan-400/10">
        {inParts.map(p => (
          <li key={p.key} className="flex items-center justify-between py-2.5">
            <span className="flex items-center gap-2 text-sm text-gray-300">
              <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: p.color }} />{p.label}
            </span>
            <span className="font-mono text-sm text-gray-100">+{won(p.value)}</span>
          </li>
        ))}
        <li className="flex items-center justify-between py-2.5">
          <span className="flex items-center gap-2 text-sm text-gray-300">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: HUD.loss }} />총 지출
          </span>
          <span className="font-mono text-sm" style={{ color: HUD.loss }}>−{won(summary.total_expenses)}</span>
        </li>
        <li className="flex items-center justify-between pt-3">
          <span className="text-sm font-semibold text-white">잔액</span>
          <span className="font-mono text-sm font-bold" style={{ color: negative ? HUD.loss : "#e6f6ff" }}>{won(summary.balance)}</span>
        </li>
      </ul>
    </div>
  );
}

/** 월별 기타 수입(초록)·지출(빨강) 막대. 달을 누르면 그 달만 골라진다(다시 누르면 해제). */
export function FlowChart({
  year, flow, picked, onPick,
}: {
  year: string;
  flow: { income: number[]; expense: number[] };
  picked: number | null;       // 0~11
  onPick: (monthIndex: number | null) => void;
}) {
  const W = 336, BASE = 112, MAXH = 84, STEP = 28, BW = 10;
  const max = Math.max(1, ...flow.income, ...flow.expense);
  const hasAny = flow.income.some(v => v > 0) || flow.expense.some(v => v > 0);

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <p className="h-5 text-xs font-mono text-cyan-100/90 truncate">
          {picked !== null
            ? `${picked + 1}월 · 수입 +${compactWon(flow.income[picked])} / 지출 −${compactWon(flow.expense[picked])}`
            : hasAny ? "달을 누르면 그 달 내역만 봐요" : `${year}년에는 아직 내역이 없어요`}
        </p>
        <div className="flex items-center gap-3 text-[11px] text-gray-400 shrink-0">
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: HUD.win }} />수입</span>
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: HUD.loss }} />지출</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} 136`} width="100%" role="img"
        aria-label={`${year}년 월별 기타 수입과 지출: ${flow.income.map((v, i) => `${i + 1}월 수입 ${v}원 지출 ${flow.expense[i]}원`).join(", ")}`}>
        <title>{`${year}년 월별 기타 수입·지출`}</title>
        {[0.5, 1].map(f => (
          <line key={f} x1="0" x2={W} y1={BASE - MAXH * f} y2={BASE - MAXH * f} stroke={HUD.grid} strokeWidth="1" strokeDasharray="2 4" />
        ))}
        {flow.income.map((inc, i) => {
          const exp = flow.expense[i];
          const x = i * STEP + (STEP - (BW * 2 + 2)) / 2;
          const dim = picked !== null && picked !== i ? 0.4 : 1;
          const hi = Math.max(inc > 0 ? 3 : 0, (inc / max) * MAXH);
          const he = Math.max(exp > 0 ? 3 : 0, (exp / max) * MAXH);
          return (
            <g key={i} onClick={() => onPick(picked === i ? null : i)} style={{ cursor: "pointer" }}>
              <rect x={i * STEP} y={BASE - MAXH - 6} width={STEP} height={MAXH + 6 + 18} fill="transparent" />
              {inc > 0 && <rect x={x} y={BASE - hi} width={BW} height={hi} rx="3" fill={HUD.win} opacity={dim} />}
              {exp > 0 && <rect x={x + BW + 2} y={BASE - he} width={BW} height={he} rx="3" fill={HUD.loss} opacity={dim} />}
              {inc === 0 && exp === 0 && <rect x={x} y={BASE - 2} width={BW * 2 + 2} height="2" rx="1" fill={HUD.grid} />}
              <text x={i * STEP + STEP / 2} y={BASE + 15} textAnchor="middle" fontSize="11" fill={picked === i ? "#cfeaf7" : "#7fb3cc"}>{i + 1}</text>
            </g>
          );
        })}
        <line x1="0" x2={W} y1={BASE} y2={BASE} stroke={HUD.grid} strokeWidth="1" />
      </svg>
    </div>
  );
}

/** 지출을 어디에 썼는지: 카테고리별 막대 */
export function CategoryBars({
  items,
}: { items: { category: string; amount: number; count: number; share: number }[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-2.5">
      {items.map(c => (
        <li key={c.category} aria-label={`${c.category} ${c.count}건 ${won(c.amount)} ${Math.round(c.share * 100)}%`}>
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <span className="text-sm text-gray-200 truncate">{c.category} <span className="text-[11px] text-gray-500">{c.count}건</span></span>
            <span className="shrink-0 font-mono text-xs text-gray-300">
              <span className="text-white">{won(c.amount)}</span>
              <span className="text-gray-500"> · {Math.round(c.share * 100)}%</span>
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-white/[0.05]">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, c.share * 100)}%`, background: HUD.loss }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
