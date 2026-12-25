// 회비 화면의 "한눈에 보기"용 계산: 월별 수입·지출 흐름, 지출 카테고리 비중, 잔액 구성.
// 날짜는 Date로 바꾸지 않고 글자("YYYY-MM-DD…")로 잘라 읽는다 — 시간대 때문에 하루가 밀리는 오류를 피하기 위해.

export interface DatedAmount { amount: number; category?: string | null }

const ymOf = (date: string) => date.slice(0, 7);

/** 해당 연도의 월별 기타 수입·지출 (12칸, 1월부터). */
export function monthlyFlow(
  income: { received_at: string; amount: number }[],
  expenses: { used_at: string; amount: number }[],
  year: string,
): { income: number[]; expense: number[] } {
  const inc = new Array<number>(12).fill(0);
  const exp = new Array<number>(12).fill(0);
  const add = (arr: number[], date: string, amount: number) => {
    if (date.slice(0, 4) !== year) return;
    const m = Number(date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) arr[m] += amount;
  };
  income.forEach(r => add(inc, r.received_at, r.amount));
  expenses.forEach(r => add(exp, r.used_at, r.amount));
  return { income: inc, expense: exp };
}

/** 지출을 카테고리별로 묶어 금액 큰 순. 카테고리가 비어 있으면 "기타". share는 전체 대비 0~1. */
export function expenseByCategory(
  expenses: DatedAmount[],
): { category: string; amount: number; count: number; share: number }[] {
  const by = new Map<string, { category: string; amount: number; count: number }>();
  expenses.forEach(e => {
    const category = e.category?.trim() || "기타";
    const cur = by.get(category) ?? { category, amount: 0, count: 0 };
    cur.amount += e.amount;
    cur.count++;
    by.set(category, cur);
  });
  const total = [...by.values()].reduce((s, x) => s + x.amount, 0);
  return [...by.values()]
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category, "ko"))
    .map(x => ({ ...x, share: total > 0 ? x.amount / total : 0 }));
}

/** 날짜 필드가 해당 월("YYYY-MM")인 것만. */
export function inMonth<T extends object>(items: T[], key: keyof T, ym: string): T[] {
  return items.filter(it => ymOf(String(it[key])) === ym);
}

/** 날짜 필드가 해당 기간("YYYY" 연도 또는 "YYYY-MM" 월)으로 시작하는 것만. */
export function inPeriod<T extends object>(items: T[], key: keyof T, period: string): T[] {
  return items.filter(it => String(it[key]).startsWith(period));
}

/** 잔액 구성: 들어온 돈(초기 보유 + 회비 + 기타 수입), 나간 돈(지출), 남은 돈. outRatio = 나간 돈 / 들어온 돈 (적자면 1 초과). */
export function balanceFlow(s: {
  initial_balance: number; total_collected: number; total_income: number; total_expenses: number; balance: number;
}): { totalIn: number; out: number; left: number; outRatio: number } {
  const totalIn = s.initial_balance + s.total_collected + s.total_income;
  const out = s.total_expenses;
  return { totalIn, out, left: totalIn - out, outRatio: totalIn > 0 ? out / totalIn : 0 };
}

/** 좁은 곳에 쓰는 짧은 금액: 9,500 / 1.5만 / 120만 / 1.5억 (소수 첫째 자리까지, 0은 생략). */
export function compactWon(n: number): string {
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(n);
  const trim = (v: number) => String(Math.round(v * 10) / 10);
  if (a >= 100_000_000) return `${sign}${trim(a / 100_000_000)}억`;
  if (a >= 10_000) return `${sign}${trim(a / 10_000)}만`;
  return `${sign}${a.toLocaleString("ko-KR")}`;
}
